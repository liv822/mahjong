// One independent call per device. Only the earlier seat in each pair offers.
// A new session id tears down any old pair before the next player can speak.
function voiceLinks({me,roomId,token,stream,context,level,change,failed}){
  const sid=makeKey(),links=new Map(),inflight=new Set(),outbox=new Map();
  let identity,relay,started=false,ended=false,muted=false,busy=false,dirty=false;
  let timer,backoff=0,lastOK=Date.now(),wasOffline=false,joining=false;
  const live=p=>!ended&&links.get(p.seat)===p;
  const payload=extra=>JSON.stringify({op:'voice',room:roomId,token,sid,...extra});
  const closeNodes=p=>{
    if(p.node){try{p.node.disconnect();p.analyser.disconnect()}catch{}p.node=null}
    if(p.audio){p.audio.pause();p.audio.srcObject=null;p.audio.remove();p.audio=null}
    p.blocked=false;
  };
  async function request(extra){
    if(ended)throw Error('closed');
    const c=new AbortController();inflight.add(c);
    const timeout=setTimeout(()=>c.abort(),extra.op==='relay'?2900:6500);
    try{
      const r=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
        body:payload(extra),signal:c.signal,cache:'no-store'});
      const j=await r.json();
      if(!r.ok)throw Object.assign(Error(j.error||'通话连接异常'),{status:r.status});
      return j;
    }finally{clearTimeout(timeout);inflight.delete(c)}
  }
  function schedule(ms=0){
    if(ended||!identity)return;
    if(busy){dirty=true;return}
    clearTimeout(timer);timer=setTimeout(exchange,ms);
  }
  function state(){
    if(ended)return;
    change({started,wasOffline,peers:[...links.values()].map(p=>({
      seat:p.seat,muted:p.remote.muted,
      mode:p.fallback?'relay':p.connected&&p.audio?'direct':'joining',blocked:!!p.blocked
    }))});
  }
  function dispose(p){
    clearTimeout(p.watch);closeNodes(p);outbox.delete(p.seat);
    if(p.pc){
      p.pc.onicecandidate=p.pc.onconnectionstatechange=p.pc.oniceconnectionstatechange=p.pc.ontrack=null;
      try{p.pc.close()}catch{}p.pc=null;
    }
  }
  let routeKey='';
  function route(){
    if(!relay||ended)return;
    const peers=[...links.values()].filter(p=>p.fallback).map(p=>p.remote);
    const key=muted+':'+peers.map(p=>p.sid+':'+p.muted).join('/');
    if(routeKey===key)return;
    routeKey=key;
    relay.update(peers,muted);
  }
  function fallback(p){
    if(!live(p)||p.fallback)return;
    p.fallback=true;p.connected=false;
    dispose(p);route();state();schedule();
  }
  function arm(p,ms){
    clearTimeout(p.watch);
    p.watch=setTimeout(()=>{if(!p.connected||!p.audio)fallback(p)},ms);
  }
  function publish(p){
    if(!live(p)||p.fallback||!p.description)return;
    outbox.set(p.seat,{to:p.remote.sid,id:p.id,type:p.description.type,sdp:p.description.sdp,ice:[...p.ice]});
    schedule(50);
  }
  async function localDescription(p){
    const pc=p.pc;
    const desc=me<p.seat?await pc.createOffer():await pc.createAnswer();
    if(!live(p)||p.fallback)return;
    await pc.setLocalDescription(desc);
    if(!live(p)||p.fallback)return;
    p.description=desc;publish(p);
  }
  async function remoteDescription(p,s){
    if(!live(p)||p.fallback||!s||s.to!==sid)return;
    const pc=p.pc,offer=me>p.seat;
    if(s.type!==(offer?'offer':'answer')||(!offer&&p.id!==s.id))return;
    if(!p.accepted){
      if(offer)p.id=s.id;
      await pc.setRemoteDescription({type:s.type,sdp:s.sdp});
      if(!live(p)||p.fallback)return;
      p.accepted=true;
      if(offer)await localDescription(p);
    }
    if(p.id!==s.id)return;
    p.remoteIce=s.ice?.length||0;
    for(const c of s.ice||[]){
      if(!live(p)||p.fallback)return;
      if(p.received.has(c.candidate))continue;
      p.received.add(c.candidate);
      try{await pc.addIceCandidate(c)}catch{}
    }
  }
  async function play(p){
    const a=p.audio;if(!a)return;
    try{
      await a.play();
      if(p.audio===a&&p.blocked){p.blocked=false;state()}
    }catch(e){
      if(p.audio!==a||!live(p))return;
      if(e.name==='NotAllowedError'){p.blocked=true;state()}
      else if(e.name!=='AbortError')fallback(p);
    }
  }
  function connect(p){
    if(!window.RTCPeerConnection){fallback(p);return}
    try{
      const pc=p.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}],bundlePolicy:'max-bundle'});
      pc.onicecandidate=e=>{
        const v=e.candidate;
        if(!v?.candidate||!live(p)||p.fallback||p.ice.length>=18||v.candidate.length>750)return;
        if(!p.ice.some(c=>c.candidate===v.candidate)){
          p.ice.push({candidate:v.candidate,sdpMid:v.sdpMid??null,sdpMLineIndex:v.sdpMLineIndex??null});
          publish(p);
        }
      };
      pc.ontrack=e=>{
        if(!live(p)||p.fallback||e.track.kind!=='audio')return;
        closeNodes(p);
        const remote=new MediaStream([e.track]);
        const a=p.audio=document.createElement('audio');
        a.autoplay=true;a.setAttribute('playsinline','');a.hidden=true;
        a.srcObject=remote;document.body.append(a);play(p);
        try{
          p.node=context.createMediaStreamSource(remote);
          p.analyser=context.createAnalyser();p.analyser.fftSize=512;p.node.connect(p.analyser);
          p.samples=new Float32Array(512);
        }catch{
          try{p.node?.disconnect()}catch{}
          p.node=null;
        }
        e.track.onended=()=>{if(p.audio===a)fallback(p)};
        state();
      };
      pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
        if(!live(p)||p.fallback)return;
        const s=pc.connectionState,ice=pc.iceConnectionState;
        if(s==='failed'||ice==='failed')return fallback(p);
        if(s==='disconnected'||ice==='disconnected'){
          if(p.connected){p.connected=false;arm(p,2400);state()}return;
        }
        if(s==='connected'||ice==='connected'||ice==='completed'){
          p.connected=true;state();
        }
      };
      pc.addTrack(stream.getAudioTracks()[0],stream);
      arm(p,6900);
      if(me<p.seat)localDescription(p).catch(()=>fallback(p));
    }catch{fallback(p)}
  }
  function update(peers){
    const incoming=peers.filter(p=>p.seat!==me);
    for(const p of links.values()){
      if(!incoming.some(x=>x.seat===p.seat&&x.sid===p.remote.sid)){
        links.delete(p.seat);dispose(p);
      }
    }
    for(const remote of incoming){
      const seat=remote.seat;
      let p=links.get(seat);
      if(!p){
        p={seat,remote,id:makeKey(),ice:[],received:new Set(),serial:Promise.resolve()};
        links.set(seat,p);
        if(!remote.relay)connect(p);
      }
      p.remote=remote;
      if(remote.relay)fallback(p);
      if(remote.signal&&!p.fallback){
        p.serial=p.serial.then(()=>remoteDescription(p,remote.signal)).catch(()=>fallback(p));
      }
    }
    route();state();
  }
  async function exchange(){
    if(ended||busy)return;
    busy=true;dirty=false;clearTimeout(timer);
    const signals=Object.fromEntries(outbox);
    let delay=1500;
    try{
      joining=!started;
      const body={mode:started?'sync':'join',muted,signals,
        known:Object.fromEntries([...links.values()].filter(p=>p.accepted).map(p=>[p.seat,p.id+'/'+(p.remoteIce||0)])),
        fallback:[...links.values()].filter(p=>p.fallback).map(p=>p.seat)};
      if(!started)body.pub=identity.pub;
      const result=await request(body);
      if(ended){bye();return}
      for(const [seat,signal] of outbox)if(signal===signals[seat])outbox.delete(seat);
      started=true;lastOK=Date.now();backoff=0;wasOffline=false;
      update(result.peers);
      delay=[...links.values()].some(p=>!p.connected&&!p.fallback)?340:links.size?1900:1550;
    }catch(e){
      if(ended)return;
      if(e.status&&e.status<500&&e.status!==429){
        failed(e.status===409?'语音会话已失效，点开麦重新加入':e.message);
        return;
      }
      if(Date.now()-lastOK>14000){failed('语音连接中断，请重新开麦');return}
      wasOffline=true;state();delay=Math.min(2600,450*2**backoff++);
    }finally{joining=false;busy=false;if(!ended)schedule(dirty?40:delay)}
  }
  function bye(){
    fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
      body:payload({mode:'leave'}),keepalive:true,cache:'no-store'}).catch(()=>{});
  }
  function stop(){
    if(ended)return;
    ended=true;clearTimeout(timer);
    for(const c of inflight)c.abort();
    for(const p of links.values())dispose(p);
    links.clear();relay?.stop();
    if(started||joining)bye();
  }
  function activity(){
    for(const p of links.values())if(p.node&&!p.remote.muted){
      p.analyser.getFloatTimeDomainData(p.samples);
      let sum=0;for(const sample of p.samples)sum+=sample*sample;
      level(p.seat,Math.sqrt(sum/p.samples.length));
    }
  }
  AudioRelay.identity().then(keys=>{
    if(ended)return;
    identity=keys;
    relay=AudioRelay.create({identity,context,stream,sid,me,
      request:extra=>request({...extra,op:'relay'}),onLevel:level,
      onError:()=>{if(!ended){wasOffline=true;state()}}
    });
    schedule();
  }).catch(()=>{if(!ended)failed('浏览器无法建立语音连接，请用系统浏览器打开')});
  return {stop,activity,
    mute(v){muted=v;route();schedule()},
    unlock(){for(const p of links.values())if(p.blocked||p.audio?.paused)play(p)},
    sync(){if(!busy)schedule()}
  };
}
