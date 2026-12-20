// 实体麻将落桌、短促碰撞与四川话人声分轨播放。
const Sound = (() => {
  let ctx,out,hits,hushed=false,active=true,voiced=true;
  let clips=/*CLIPS*/,loading,volume=1;
  const locationOfVoices=/*SPEECH_URL*/;
  function preload(){
    if(clips)return Promise.resolve();
    if(!loading)loading=fetch(locationOfVoices,{cache:'force-cache'}).then(r=>{
      if(!r.ok)throw Error();return r.json();
    }).then(data=>{if(Array.isArray(data))clips=data}).catch(()=>{}).finally(()=>loading=null);
    return loading;
  }
  function mix(value){
    volume=value;
    if(out)out.gain.setTargetAtTime(active?.57*volume:0,ctx.currentTime,.062);
  }
  const bank=new Map();
  let talking=[],nextSpeech=0;
  function readVoice(n){
    if(!bank.has(n)){
      const bytes=Uint8Array.from(atob(clips[n]),c=>c.charCodeAt(0));
      bank.set(n,ctx.decodeAudioData(bytes.buffer).catch(()=>null));
    }
    return bank.get(n);
  }
  function silence(){
    talking.forEach(s=>{try{s.stop()}catch{}});
    talking=[];nextSpeech=0;
  }
  async function speak(n,seat=0,quick=false){
    if(hushed||!active||!voiced||!ctx||document.hidden)return;
    const at=ctx.currentTime;
    if(!clips)await preload();
    if(!clips?.[n]||ctx.currentTime-at>.8)return;
    const buf=await readVoice(n);
    if(hushed||!active||!voiced||!buf||document.hidden||ctx.currentTime-at>.8)return;
    const rate=[1.015,1.075,.94,.995][seat]||1;
    const src=ctx.createBufferSource();src.buffer=buf;
    src.playbackRate.value=rate*(quick?1.20:1);
    const vol=ctx.createGain();vol.gain.value=.74;
    const eq=ctx.createBiquadFilter();eq.type='highpass';eq.frequency.value=110;
    src.connect(eq).connect(vol).connect(out);
    if(nextSpeech-ctx.currentTime>.71)silence();
    const start=Math.max(ctx.currentTime+.04,nextSpeech);
    nextSpeech=start+buf.duration/src.playbackRate.value-.046;
    talking.push(src);src.onended=()=>{talking=talking.filter(a=>a!==src)};
    src.start(start);
  }
  function unlock(){
    if(!active)return;
    try {
      if(!ctx){
        const Ctx=window.AudioContext||window.webkitAudioContext;
        ctx=new Ctx();
        out=ctx.createGain();out.gain.value=.57*volume;
        const limit=ctx.createDynamicsCompressor();
        limit.threshold.value=-11;limit.ratio.value=5;limit.attack.value=.002;limit.release.value=.09;
        out.connect(limit).connect(ctx.destination);
        hits=(/*HITS*/).map(data=>{
          const raw=new Int16Array(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
          const b=ctx.createBuffer(1,raw.length,24000);
          const x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=raw[i]/32768;
          return b;
        });
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
    }catch(e){ctx=null;}
  }
  function play(what){
    if(hushed||!active||!ctx)return;
    const strike=(id,delay=0,loud=1,rate=1)=>{
      const src=ctx.createBufferSource(),gain=ctx.createGain();
      src.buffer=hits[id];src.playbackRate.value=rate*(.97+.06*Math.random());
      gain.gain.value=loud;src.connect(gain).connect(out);
      src.start(ctx.currentTime+delay);
    };
    if(what==='select')strike(3,0,.47);
    else if(what==='draw')strike(4,0,.46);
    else if(what==='drop')strike(Math.floor(Math.random()*3),0,.84);
    else if(what==='peng')strike(5,0,.92);
    else if(what==='kong')strike(6,0,.95);
    else if(what==='deal')for(let i=0;i<6;i++)strike(i%3,.057*i,.26,.93+i*.032);
    else if(what==='win'){strike(5,0,.58);strike(2,.173,.51);}
  }
  return {mix,preload,hush(v){hushed=v;if(v)silence()},unlock,play,speak,silence,voice(v){voiced=v;if(!v)silence()},enable(v){active=v;if(!v)silence();if(v){unlock();play('select');}if(out){out.gain.cancelScheduledValues(ctx.currentTime);out.gain.value=v?.57*volume:0;}}};
})();
