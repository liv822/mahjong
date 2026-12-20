// Each note is independent. Mono IMA ADPCM, 12 kHz, low nibble first,
// initial predictor and step index zero. No file header or container.
const VoicePCM = (() => {
  'use strict';
  const RATE = 12000;
  const steps = [
    7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,
    60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,
    337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,
    1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,
    5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,
    16818,18500,20350,22385,24623,27086,29794,32767
  ];
  const shifts = [-1,-1,-1,-1,2,4,6,8];
  function codec() {
    let predicted = 0, index = 0;
    function read(code) {
      const step = steps[index];
      let d = step >> 3;
      if (code & 4) d += step;
      if (code & 2) d += step >> 1;
      if (code & 1) d += step >> 2;
      predicted = Math.max(-32768, Math.min(32767, predicted + (code & 8 ? -d : d)));
      index = Math.max(0, Math.min(88, index + shifts[code & 7]));
      return predicted;
    }
    function write(sample) {
      const step = steps[index];
      let d = sample - predicted, code = d < 0 ? 8 : 0;
      d = Math.abs(d);
      if (d >= step) { code |= 4; d -= step; }
      if (d >= (step >> 1)) { code |= 2; d -= step >> 1; }
      if (d >= (step >> 2)) code |= 1;
      read(code);
      return code;
    }
    return {read,write};
  }

  function encode(pcm, rate, used = pcm.length) {
    const ratio = rate / RATE;
    const bytes = Math.floor(used * (RATE/2) / rate);
    const out = new Uint8Array(bytes), codecState = codec();
    let peak = 0;
    for (let i=0; i<used; i++) peak = Math.max(peak, Math.abs(pcm[i]));
    const gain = 31000 / Math.max(0.35,peak);
    // The graph low-passes before decimation. Interpolate fractional positions,
    // including 44.1 kHz inputs, and taper both ends to prevent clicks.
    for (let i=0; i<2*bytes; i++) {
      const pos = i*ratio, j = Math.floor(pos), frac = pos-j;
      const sample = pcm[j] + ((pcm[j+1] ?? pcm[j])-pcm[j])*frac;
      const fade = Math.min(1, i/48, (2*bytes-1-i)/48);
      out[i>>1] |= codecState.write(Math.round(sample*gain*fade)) << (4*(i&1));
    }
    return out;
  }
  function decode(ac, raw) {
    const buffer = ac.createBuffer(1, raw.length*2, RATE);
    const x = buffer.getChannelData(0), state = codec();
    for (let i=0; i<raw.length; i++) {
      x[i*2] = state.read(raw[i]&15)/32768;
      x[i*2+1] = state.read(raw[i]>>4)/32768;
    }
    return buffer;
  }
  function base64(bytes) {
    let raw = '';
    for (let i=0; i<bytes.length; i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(raw);
  }
  function bytes(text) {
    return Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  }

  // Only this tap's nodes are owned here. Callers own the stream and context.
  function listen(ac,stream,onInput) {
    const nodes = [];
    let tap;
    function own(node) { nodes.push(node); return node; }
    function detach() {
      if (tap) tap.onaudioprocess = null;
      for (const node of nodes) { try { node.disconnect(); } catch {} }
      nodes.length = 0;
    }
    try {
      let tail = own(ac.createMediaStreamSource(stream));
      for (const [type,hz] of [['highpass',80],['lowpass',5100],['lowpass',5100]]) {
        const filter = own(ac.createBiquadFilter());
        filter.type = type;
        filter.frequency.value = hz;
        filter.Q.value = -3;
        tail.connect(filter);
        tail = filter;
      }
      // A local input tap works without external scripts, blob URLs or worklet CSP.
      // No microphone signal is ever written to the output channel.
      tap = own(ac.createScriptProcessor(1024,1,1));
      const silent = own(ac.createGain());
      silent.gain.value = 0;
      tap.onaudioprocess = e => onInput(e.inputBuffer.getChannelData(0));
      tail.connect(tap);
      tap.connect(silent);
      silent.connect(ac.destination);
      return detach;
    } catch (e) { detach(); throw e; }
  }
  return {encode,decode,base64,bytes,listen};
})();

const VoiceNote = (() => {
  'use strict';
  const MAX_SECONDS = 10;
  function encode(r) {
    const raw = VoicePCM.encode(r.pcm,r.rate,r.used);
    if (raw.length < 3000 || raw.length > 60000) return null;
    return {audio:VoicePCM.base64(raw),duration:Math.round(raw.length/600)/10};
  }
  function decode(ac, audio) {
    if (typeof audio !== 'string' || audio.length < 4000 || audio.length > 80000 ||
        audio.length%4 || /[^A-Za-z0-9+/=]/.test(audio)) throw Error();
    const raw = VoicePCM.bytes(audio);
    if (raw.length < 3000 || raw.length > 60000) throw Error();
    return VoicePCM.decode(ac,raw);
  }

  let context, recording = null, playback = null;
  const offline = '网络已断开，语音未发送';
  function getContext() {
    if (!context || context.state === 'closed') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      context = new Ctx();
    }
    return context;
  }
  function disconnect(node) { try { node?.disconnect(); } catch {} }
  function unlock() {
    // Call directly in the gesture, before fetching a voice note on iOS.
    try {
      const ac = getContext();
      if (ac.state !== 'running') ac.resume()?.catch(()=>{});
      const source = ac.createBufferSource();
      source.buffer = ac.createBuffer(1,1,ac.sampleRate);
      source.connect(ac.destination);
      source.onended = () => disconnect(source);
      source.start(0);
      return true;
    } catch { return false; }
  }
  async function wake(ac) {
    if (ac.state === 'running') return;
    let handle;
    try {
      await Promise.race([ac.resume(),new Promise((_,reject)=>{
        handle = setTimeout(()=>reject(Error()),2500);
      })]);
      if (ac.state !== 'running') throw Error();
    } finally { clearTimeout(handle); }
  }

  function quiet() {
    const p = playback;
    playback = null;
    if (p?.source) {
      p.source.onended = null;
      try { p.source.stop(); } catch {}
      disconnect(p.source);
    }
  }
  async function play(audio,onEnded,onError) {
    quiet();
    if (recording) return onError?.('录音时暂不能播放');
    const p = playback = {};
    try {
      const ac = getContext();
      await wake(ac);
      if (playback !== p) return;
      const buffer = decode(ac,audio);
      const node = p.source = ac.createBufferSource();
      node.buffer = buffer;
      node.connect(ac.destination);
      node.onended = () => {
        disconnect(node);
        if (playback !== p) return;
        playback = null;
        onEnded?.();
      };
      node.start(0);
    } catch {
      if (playback !== p) return;
      quiet();
      onError?.('语音播放失败，请点按重试');
    }
  }

  function release(stream) {
    for (const track of stream?.getTracks() || []) {
      track.onended = null;
      try { track.stop(); } catch {}
    }
  }
  function clear(r) {
    recording = null;
    clearInterval(r.timer);
    clearTimeout(r.limit);
    r.detach?.();
    release(r.stream);
  }
  function cancel() {
    if (recording) clear(recording);
  }
  function fail(r,msg) {
    if (!r || recording !== r) return;
    clear(r);
    r.onError?.(msg);
  }
  function finish(r,automatic) {
    if (!r || recording !== r) return;
    if (navigator.onLine === false) return fail(r,offline);
    if (!r.ready) return fail(r,'请允许麦克风权限后重新按住说话');
    if (!automatic && performance.now()-r.started < 500) return fail(r,'说话时间太短，请按住半秒以上');
    clear(r);
    let note;
    try { note = encode(r); }
    catch { return r.onError?.('录音处理失败，请重试'); }
    if (!note) return r.onError?.(r.used ? '说话时间太短，请再按久一点' : '未录到声音，请检查麦克风');
    if (automatic) r.onTime?.(MAX_SECONDS);
    r.onFinish?.(note.audio,note.duration);
  }
  function stop() { finish(recording,false); }

  async function start(onTime,onFinish,onError) {
    cancel();
    quiet();
    const r = recording = {onTime,onFinish,onError,used:0};
    if (navigator.onLine === false) return fail(r,offline);
    if (window.isSecureContext === false) return fail(r,'请在 HTTPS 页面使用麦克风');
    if (!navigator.mediaDevices?.getUserMedia || !unlock()) {
      return fail(r,'当前浏览器不支持录音，请用系统浏览器打开');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:true
      }, video:false});
      // Permission dialogs may resolve long after release, cancel or another press.
      if (r !== recording) { release(stream); return; }
      r.stream = stream;
      const track = stream.getAudioTracks()[0];
      if (!track || track.readyState === 'ended') return fail(r,'麦克风不可用，请检查设备');
      track.onended = () => fail(r,'录音已中断，请重试');
      const ac = getContext();
      await wake(ac);
      if (r !== recording) return;
      if (navigator.onLine === false) return fail(r,offline);
      r.rate = ac.sampleRate;
      r.pcm = new Float32Array(MAX_SECONDS*r.rate);
      r.detach = VoicePCM.listen(ac,stream,part => {
        if (r !== recording) return;
        const n = Math.min(part.length,r.pcm.length-r.used);
        r.pcm.set(part.subarray(0,n),r.used);
        r.used += n;
        if (r.used === r.pcm.length) finish(r,true);
      });
      r.started = performance.now();
      r.ready = true;
      let tick = 0;
      r.timer = setInterval(()=>{
        if (r !== recording) return;
        const next = Math.min(99,Math.floor((performance.now()-r.started)/100));
        if (next > tick) { tick = next; onTime?.(tick/10); }
      },100);
      r.limit = setTimeout(()=>finish(r,true),MAX_SECONDS*1000);
      onTime?.(0);
    } catch (e) {
      const denied = ['NotAllowedError','PermissionDeniedError','SecurityError'].includes(e.name);
      fail(r,denied ? '请在浏览器设置中允许麦克风权限' : '无法使用麦克风，请检查设备后重试');
    }
  }

  window.addEventListener('offline',()=>fail(recording,offline));
  function interrupt() {
    quiet();
    fail(recording,'录音已中断，请重新按住说话');
  }
  window.addEventListener('pagehide',interrupt);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) interrupt(); });
  return {start,stop,cancel,unlock,play,quiet};
})();
