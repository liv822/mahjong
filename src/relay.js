// HTTPS fallback for peers that cannot exchange WebRTC media.
// Independent 200 ms frames survive packet loss. The server only sees
// routing metadata, a random 96-bit IV and the authenticated ciphertext.
const AudioRelay = (() => {
  'use strict';
  const text = new TextEncoder();
  const curve = {name:'ECDH',namedCurve:'P-256'};
  const sessions = new WeakMap();
  const clock = () => performance.now();

  async function identity() {
    const keys = await crypto.subtle.generateKey(curve,false,['deriveBits']);
    const pub = await crypto.subtle.exportKey('raw',keys.publicKey);
    return {pub:VoicePCM.base64(new Uint8Array(pub)),privateKey:keys.privateKey};
  }
  async function pairKeys(secret,sid,peer) {
    const pub = await crypto.subtle.importKey('raw',VoicePCM.bytes(peer.pub),curve,false,[]);
    const bits = await crypto.subtle.deriveBits({name:'ECDH',public:pub},secret,256);
    const base = await crypto.subtle.importKey('raw',bits,'HKDF',false,['deriveKey']);
    const salt = text.encode([sid,peer.sid].sort().join('/'));
    const derive = (from,to,usage) => crypto.subtle.deriveKey({
      name:'HKDF',hash:'SHA-256',salt,
      info:text.encode('mahjong/relay/v1/'+from+'/'+to)
    },base,{name:'AES-GCM',length:256},false,[usage]);
    const [tx,rx] = await Promise.all([
      derive(sid,peer.sid,'encrypt'),derive(peer.sid,sid,'decrypt')
    ]);
    return {tx,rx};
  }
  function mode(iv,from,to,seq) {
    return {name:'AES-GCM',iv,tagLength:128,
      additionalData:text.encode(from+'>'+to+'/'+seq)};
  }
  async function seal(key,from,to,seq,raw) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(mode(iv,from,to,seq),key,raw);
    const message = new Uint8Array(12+encrypted.byteLength);
    message.set(iv);
    message.set(new Uint8Array(encrypted),12);
    return VoicePCM.base64(message);
  }
  async function open(key,from,to,seq,body) {
    const bytes = VoicePCM.bytes(body);
    const decrypted = await crypto.subtle.decrypt(
      mode(bytes.subarray(0,12),from,to,seq),key,bytes.subarray(12));
    return new Uint8Array(decrypted);
  }
  function power(samples) {
    let sum = 0;
    for (const value of samples) sum += value*value;
    return Math.sqrt(sum / samples.length);
  }

  function create({identity,context,stream,sid,me,request,onLevel,onError}) {
    // Preserve sequence numbers when switching from and back to a direct call.
    let session = sessions.get(identity.privateKey);
    if (!session || session.sid !== sid) {
      session = {sid,seq:0,cursors:[]};
      sessions.set(identity.privateKey,session);
    }
    const peers = new Map();
    const valid = p => !stopped && peers.get(p.seat) === p;
    const pending = [];
    let stopped = false, muted = true, input = null, timer = null;
    let inflight = 0, preparing = false, lastRequest = -Infinity;
    let errors = 0, lastError = -Infinity;
    // Smooth the observed round-trip time and deviations instead of imposing
    // a long playback delay on local networks. WebRTC is unaffected.
    let rtt = 0, jitter = 0;
    function observe(ms) {
      if (!rtt) rtt = ms;
      jitter += .22 * (Math.abs(ms-rtt)-jitter);
      rtt += .16 * (ms-rtt);
    }
    const cushion = () => Math.max(.095,Math.min(.31,(rtt*.41+jitter*.84)/1000));
    function warn(message) {
      const now = clock();
      if (stopped || now-lastError < 12000) return;
      lastError = now;
      onError?.(message);
    }

    function pauseInput() {
      const old = input;
      input = null;
      pending.length = 0;
      old?.detach?.();
      old?.samples.fill(0);
    }
    function listen() {
      const samples = new Float32Array(Math.round(context.sampleRate/5));
      const tap = input = {samples,used:0,hangover:0,first:session.seq+1};
      try {
        tap.detach = VoicePCM.listen(context,stream,chunk => {
          if (input !== tap || muted || stopped) return;
          let offset = 0;
          while (offset < chunk.length) {
            // A new seat must not get the beginning of an in-progress frame.
            if (!tap.used) tap.targets = [...peers.values()];
            const n = Math.min(chunk.length-offset,samples.length-tap.used);
            samples.set(chunk.subarray(offset,offset+n),tap.used);
            tap.used += n;
            offset += n;
            if (tap.used !== samples.length) continue;
            tap.used = 0;
            // Keep consonants and sentence endings. Silence still polls for others.
            if (power(samples) > 0.002) tap.hangover = 4;
            if (!tap.hangover) continue;
            tap.hangover--;
            // Bound latency under congestion. Never replay a stale microphone backlog.
            if (pending.length === 3) pending.shift();
            pending.push({tap,at:clock(),targets:tap.targets,
              data:VoicePCM.encode(samples,context.sampleRate)});
            pump();
          }
        });
      } catch { pauseInput(); warn('语音采集暂不可用，请重新连麦'); }
    }

    function silence(p) {
      p.generation++;
      for (const entry of p.playing) {
        entry.source.onended = null;
        try { entry.source.stop(); } catch {}
        try { entry.source.disconnect(); } catch {}
      }
      p.playing.clear();
      for (const seq of p.queue.keys()) p.received = Math.max(p.received,seq);
      p.queue.clear();
      p.until = 0;
      p.cursor.seq = Math.max(p.cursor.seq,p.received);
    }
    function playNext(p,now) {
      const time = context.currentTime;
      for (const entry of p.playing) {
        if (!entry.lit && entry.start <= time) {
          entry.lit = true;
          onLevel?.(p.seat,entry.level);
        }
      }
      if (!p.queue.size || p.muted || p.until-time > .32) return;
      const frames = [...p.queue.values()].sort((a,b)=>a.seq-b.seq);
      // Skip stale bursts on reconnection but allow two full batches on slow links.
      const keep = rtt>340 ? 4 : 2;
      if (frames.length > keep+1) {
        for (const f of frames.splice(0,frames.length-keep)) {
          p.queue.delete(f.seq);
          p.cursor.seq = f.seq;
        }
      }
      const f = frames[0], ahead = p.until-time;
      // Give reordered uploads the remaining buffered audio plus one render
      // tick to arrive. A new listener may have joined in mid-sentence.
      if (f.seq > p.cursor.seq+1 && now-f.at < 410 &&
          (p.until ? ahead > -.044 : now-f.at < 80)) return;
      p.cursor.seq = f.seq;
      p.received = Math.max(p.received,f.seq);
      p.queue.delete(f.seq);
      if (now-f.at > 850) return;
      const source = context.createBufferSource();
      source.buffer = f.buffer;
      source.connect(context.destination);
      // One late rendering tick should not incur another full startup buffer.
      const start = p.until && ahead >= -.075 ? Math.max(time+.001,p.until) : time+cushion();
      const entry = {source,start,level:f.level,lit:false};
      source.onended = () => {
        p.playing.delete(entry);
        source.disconnect();
      };
      p.playing.add(entry);
      source.start(start);
      p.until = start+f.buffer.duration;
    }

    async function receive(p,{seq,body}) {
      if (!Number.isSafeInteger(seq) || seq <= p.cursor.seq || p.queue.has(seq) ||
          p.decoding.has(seq) || typeof body !== 'string' || body.length < 40 ||
          body.length > 8000 || body.length%4) return;
      p.decoding.add(seq);
      const generation = p.generation;
      try {
        const data = await open(p.keys.rx,p.seat,me,seq,body);
        if (!valid(p) || seq <= p.cursor.seq || data.length < 1199 || data.length > 1201) return;
        if (p.generation !== generation) return;
        if (p.muted) {
          p.received = p.cursor.seq = Math.max(p.received,seq);
          return;
        }
        const buffer = VoicePCM.decode(context,data);
        const level = Math.min(1,power(buffer.getChannelData(0)));
        p.queue.set(seq,{seq,buffer,level,at:clock()});
        // Acknowledge only a contiguous window. Leave holes fetchable until playback.
        while (p.queue.has(p.received+1)) p.received++;
      } catch {
        if (valid(p)) warn('语音包校验失败，正在重试');
      } finally { p.decoding.delete(seq); }
    }
    async function exchange(extra) {
      const targets = [...peers.values()].filter(p=>p.keys);
      if (stopped || !targets.length) return;
      const since = {};
      for (const p of targets) since[p.seat] = p.received;
      inflight++;
      const sent = lastRequest = clock();
      try {
        const response = await request({since,...extra});
        if (stopped || clock()-sent > 1700) return;
        observe(clock()-sent);
        errors = 0;
        if (!Array.isArray(response?.frames)) return;
        for (const f of response.frames.slice(0,24)) {
          const p = peers.get(f?.seat);
          if (p && p.sid === f.sid && targets.includes(p)) receive(p,f);
        }
      } catch {
        if (++errors >= 3 && peers.size) warn('语音网络不稳定，正在重连');
      } finally { inflight--; }
    }

    async function pump() {
      if (stopped || !peers.size || preparing || inflight >= 3) return;
      const now = clock(), elapsed = now-lastRequest;
      while (pending.length && now-pending[0].at > 640) pending.shift();
      if (!pending.length) {
        if (elapsed >= (muted ? 190 : 245) && inflight<2) exchange({});
        return;
      }
      if (elapsed < 90) return;
      // Slow connections can carry several independent frames per request.
      // Flush a sentence ending even if no further speech is captured.
      if (rtt > 580 && inflight >= 2 &&
          pending.length < 2 && now-pending[0].at < 205) return;
      const last = pending[pending.length-1];
      const targets = last.targets.filter(p=>valid(p) && p.keys);
      if (!targets.length) return;
      const frames = pending.splice(0).map(f=>({...f,seq:++session.seq}));
      preparing = true;
      const seq = session.seq;
      try {
        const packets = {};
        await Promise.all(targets.map(async p=>{
          // A seat can be replaced while there is still speech in the queue.
          // Only a peer present at the start of each frame may receive it.
          const previous = await Promise.all(frames.filter(f=>f.targets.includes(p)).map(
            async f=>({seq:f.seq,body:await seal(p.keys.tx,me,p.seat,f.seq,f.data)})));
          const {body} = previous.pop();
          if (!valid(p)) return;
          packets[p.seat] = {to:p.sid,body};
          if (previous.length) packets[p.seat].previous = previous;
        }));
        if (!stopped && !muted && input === last.tap && Object.keys(packets).length &&
            clock()-last.at < 650) exchange({seq,first:last.tap.first,packets});
      } catch { warn('语音加密失败，请重新连麦'); }
      finally { preparing = false; }
    }
    function tick() {
      if (stopped) return;
      const now = clock();
      for (const p of peers.values()) {
        try { playNext(p,now); }
        catch { silence(p); warn('语音播放失败，请重新连麦'); }
      }
      pump();
    }

    function join(info) {
      const {seat,sid:other,pub} = info;
      let cursor = session.cursors[seat];
      if (cursor?.sid !== other) cursor = session.cursors[seat] = {sid:other,seq:0};
      const p = {seat,sid:other,pub,cursor,received:cursor.seq,muted:!!info.muted,
        generation:0,decoding:new Set(),queue:new Map(),playing:new Set(),until:0};
      peers.set(seat,p);
      pairKeys(identity.privateKey,sid,p).then(keys=>{
        if (!valid(p)) return;
        p.keys = keys;
        pump();
      }).catch(()=>{ if (valid(p)) warn('无法建立加密语音，请重新连麦'); });
    }
    function update(list,localMuted) {
      if (stopped) return;
      const next = new Map();
      for (const p of list) {
        if (Number.isInteger(p.seat) && p.seat>=0 && p.seat<4 && p.seat!==me &&
            p.sid!==sid && /^[a-f0-9]{32}$/.test(p.sid) &&
            typeof p.pub==='string' && p.pub.length===88) next.set(p.seat,p);
      }
      for (const [seat,p] of peers) {
        const info = next.get(seat);
        if (!info || info.sid!==p.sid || info.pub!==p.pub) {
          silence(p);
          peers.delete(seat);
        } else if (p.muted!==!!info.muted) {
          p.muted = !!info.muted;
          if (p.muted) silence(p);
        }
      }
      for (const [seat,info] of next) if (!peers.has(seat)) join(info);
      muted = !!localMuted;
      if (muted || !peers.size) pauseInput();
      else if (!input) listen();
      if (!peers.size) {
        clearInterval(timer);
        timer = null;
      } else if (timer === null) timer = setInterval(tick,30);
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      pauseInput();
      for (const p of peers.values()) silence(p);
      peers.clear();
    }
    return {update,stop};
  }
  return {identity,create};
})();
