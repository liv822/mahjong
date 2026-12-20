// Microphone access always starts with a tap. Neither the device nor the
// open-mic choice is saved. Game audio has its own switch and mixer.
const Live=(()=>{
  let call=null,roster=[],noticeTimer,paintPending=false;
  const dock=$('#voiceDock'),alert=$('#voiceAlert');
  const eq='<span class="call-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
  function message(text,ms=3200){
    clearTimeout(noticeTimer);alert.textContent=text;alert.hidden=!text;
    if(text)noticeTimer=setTimeout(()=>alert.hidden=true,ms);
  }
  const has=()=>!!call;
  const names=()=>call?.info?.started?call.info.peers:roster.filter(x=>x.seat!==room?.me);
  function panel(){
    return '<div class="voice-bar"><span class="call-emblem">'+eq+'</span><div class="call-desc"><b>实时语音</b><small></small></div><button class="talk-toggle" type="button" data-call="toggle"></button><button class="hang" type="button" data-call="end" aria-label="退出语音" title="退出语音" hidden>'+icon('hang')+'</button></div>';
  }
  function visualise(){
    paintPending=false;
    if(!room)return;
    const c=call,states=new Map(names().map(p=>[p.seat,p]));
    if(c?.stream)states.set(room.me,{muted:c.muted});
    const now=performance.now();let chatter=false;
    for(const el of document.querySelectorAll('[data-chair]')){
      const seat=+el.dataset.chair,p=states.get(seat);
      const talking=!!c&&p&&!p.muted&&c.talk[seat]>now;
      if(talking)chatter=true;
      el.classList.toggle('has-mic',!!p);
      el.classList.toggle('silent-mic',!!p?.muted);
      el.classList.toggle('speaking-now',!!talking);
      let badge=el.querySelector('.mic-badge');
      if(!p){badge?.remove();continue}
      if(!badge){
        badge=document.createElement('span');badge.className='mic-badge';
        badge.innerHTML=icon('mic')+icon('micoff')+eq;el.append(badge);
      }
      const title=talking?'正在说话':p.muted?'已静音':'已开麦';
      if(badge.title!==title){badge.title=title;badge.setAttribute('aria-label',title)}
    }
    if(c){
      const meTalking=!c.muted&&c.talk[room.me]>now;
      dock.classList.toggle('speaking-now',meTalking);
      if(chatter!==c.chatter){c.chatter=chatter;Sound.mix(chatter?.24:.58)}
    }
  }
  function paint(){
    dock.hidden=!room;
    if(!room)return;
    const c=call,peers=names(),open=!!c,on=c?.info?.started,blocked=peers.some(p=>p.blocked);
    const connecting=peers.some(p=>p.mode==='joining');
    const relay=peers.some(p=>p.mode==='relay');
    const state=!open?'off':!c.stream?'permit':!on?'joining':c.muted?'muted':'on';
    const enter=peers.length?'加入通话':'开麦聊天';
    const action=!open?enter:!on?'取消开麦':c.muted?'取消静音':'静音';
    const label=!open?(peers.length?'加入通话':'开麦'):!c.stream?'授权中':!on?'连接中':c.muted?'已静音':'已开麦';
    const waiting=peers.length===1?maxNick(memberName(peers[0].seat))+(peers[0].muted?'已静音':'已开麦'):
      peers.length?peers.length+' 位好友在通话':'开麦后同桌可听见';
    const detail=!open?waiting:
      !c.stream?'请允许麦克风访问':!on?'正在连接牌桌':c.info.wasOffline?'正在重连语音':
      blocked?'点屏幕恢复声音':!peers.length?'等好友开麦':connecting?'正在接通好友':
      (peers.length+1)+' 人通话中'+(c.muted?' · 已静音':relay?' · 中继':'');
    const full=!open?enter:!on?'取消':c.muted?'取消静音':'静音';
    const route=!on?'off':relay?'relay':!peers.length?'solo':connecting?'joining':'direct';
    for(const area of document.querySelectorAll('#voiceDock,.voice-bar')){
      const mini=area===dock,key=state+detail+action+route;
      if(area.dataset.ui===key)continue;
      area.dataset.ui=key;area.dataset.route=route;area.dataset.state=state;
      const b=area.querySelector('[data-call=toggle]');
      b.innerHTML=icon(c?.muted?'micoff':'mic')+'<span>'+(mini?label:full)+'</span>';
      b.title=action+' · '+detail;b.setAttribute('aria-label',action);
      area.querySelector('[data-call=end]').hidden=!on;
      if(!mini)area.querySelector('small').textContent=detail;
    }
    const across=$('.seat-2 .avatar');
    if(across&&room.game&&!modal){
      // Keep a wide tap target even next to a long name or a speaker badge.
      const end=across.getBoundingClientRect();
      const gap=portrait?end.left-dock.getBoundingClientRect().left:
        $('nav').getBoundingClientRect().left-$('.seat-2').getBoundingClientRect().right;
      const cramped=portrait?gap<(on?130:peers.length?119:95)*u:gap<(dock.classList.contains('tight')?80:12);
      dock.classList.toggle('tight',cramped);
    }
    visualise();
  }
  function seats(list=[]){
    const sig=a=>a.map(p=>p.seat+':'+p.muted).sort().join('/');
    if(sig(roster)===sig(list))return;
    const newcomer=list.find(p=>p.seat!==room?.me&&!roster.some(v=>p.seat===v.seat));
    roster=list;
    if(!call&&newcomer&&room?.game&&!modal&&!Chat.visible()&&!document.hidden){
      message(memberName(newcomer.seat)+(newcomer.muted?' 在通话中':' 已开麦')+'，点麦克风加入',2600);
    }
    if(call?.info.started&&sig(names())!==sig(roster.filter(p=>p.seat!==room?.me)))call.engine?.sync();
    paint();
  }
  function stop(reason=''){
    const c=call;call=null;
    if(c){
      clearInterval(c.meter);clearTimeout(c.limit);clearTimeout(c.background);
      c.engine?.stop();
      for(const tr of c.stream?.getTracks()||[]){tr.onended=null;tr.stop()}
      try{c.source?.disconnect();c.analyser?.disconnect();c.context?.close().catch(()=>{})}catch{}
      Sound.mix(1);dock.classList.remove('speaking-now');
      Chat.callMode(false);
    }
    paint();message(reason,reason.length>18?5500:2600);
  }
  function reset(){roster=[];stop();dock.hidden=true}
  function level(c,seat,rms){
    if(c!==call||!(rms>=.022)||document.hidden)return;
    c.talk[seat]=performance.now()+395;
  }
  function monitor(c){
    const ac=c.context;
    try{
      c.source=ac.createMediaStreamSource(c.stream);
      c.analyser=ac.createAnalyser();c.analyser.fftSize=512;c.source.connect(c.analyser);
    }catch{c.analyser=null}
    const samples=new Float32Array(512);
    let recent=false;
    c.meter=setInterval(()=>{
      if(c!==call||document.hidden)return;
      if(c.analyser&&!c.muted){
        c.analyser.getFloatTimeDomainData(samples);
        let sum=0;for(const v of samples)sum+=v*v;
        level(c,c.me,Math.sqrt(sum/samples.length));
      }
      c.engine?.activity();
      const now=performance.now();
      const active=c.talk.some(t=>t>now);
      if((active||recent)&&!paintPending){
        paintPending=true;requestAnimationFrame(visualise);
      }
      recent=active;
    },105);
  }
  function wake(){
    const c=call;if(!c||!c.context)return;
    if(c.context.state!=='running')c.context.resume().catch(()=>{});
    c.engine?.unlock();
  }
  function mute(value){
    const c=call;
    if(!c?.stream)return;
    c.muted=value;
    for(const tr of c.stream.getAudioTracks())tr.enabled=!value;
    if(!value)wake();
    c.engine?.mute(value);c.talk[c.me]=0;paint();
  }
  async function begin(){
    if(!room||call||document.hidden)return;
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.crypto?.subtle){
      message('这里无法开麦，请在手机的 Safari 或 Chrome 打开邀请链接',5800);return;
    }
    Chat.callMode(true);message('');
    const c=call={me:room.me,roomId:room.room,token:ticket,muted:false,info:{started:false},talk:[0,0,0,0]};
    paint();
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      const ac=c.context=new AC();
      wake();
      // iOS requires the first playback to be initiated inside a user gesture.
      const starter=ac.createBufferSource();starter.buffer=ac.createBuffer(1,1,ac.sampleRate);
      starter.connect(ac.destination);starter.start();
      c.limit=setTimeout(()=>{if(c===call&&!c.stream)stop('等待授权超时，点开麦重试')},40000);
      const stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{
        channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(c!==call||room?.room!==c.roomId||document.hidden){
        stream.getTracks().forEach(t=>t.stop());
        if(c===call)stop();
        return;
      }
      clearTimeout(c.limit);c.stream=stream;
      const track=stream.getAudioTracks()[0];
      if(!track||track.readyState==='ended'){stop('没有可用的麦克风');return}
      track.onended=()=>{if(call===c)stop('麦克风已断开，点开麦重试')};
      Sound.mix(.58);
      paint();monitor(c);
      c.engine=voiceLinks({me:c.me,roomId:c.roomId,token:c.token,context:ac,stream,
        level:(i,v)=>level(c,i,v),
        change:info=>{
          if(c!==call)return;
          const prev=c.info;c.info=info;paint();
          if(info.started&&!prev.started)message(info.peers.length?'已开麦，正在接通好友':'已开麦，等好友也点开麦');
          else if(info.started&&info.peers.length>prev.peers?.length)message('有好友加入语音');
          else if(info.peers.some(p=>p.blocked)&&!prev.peers?.some(p=>p.blocked))message('轻点屏幕，即可听到好友声音');
        },
        failed:reason=>{if(c===call)stop(reason)}
      });
    }catch(e){
      if(c!==call)return;
      const denied=['NotAllowedError','SecurityError','PermissionDeniedError'].includes(e.name);
      stop(denied?'麦克风未获授权。请在浏览器的网页设置中允许麦克风':e.name==='NotFoundError'?'未找到麦克风，请检查设备':'暂时无法开麦，请检查设备或用手机系统浏览器打开');
    }
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-call]');
    if(!btn||!room)return;
    if(btn.dataset.call==='end')stop('已退出语音');
    else if(!call)begin();
    else if(!call.info.started)stop();
    else {mute(!call.muted);message(call.muted?'麦克风已静音':'麦克风已开启',1500)}
  });
  document.addEventListener('pointerdown',wake,{passive:true});
  window.addEventListener('online',()=>call?.engine?.sync());
  window.addEventListener('pagehide',()=>stop());
  document.addEventListener('visibilitychange',()=>{
    const c=call;if(!c?.stream)return;
    clearTimeout(c.background);
    if(document.hidden){
      if(!c.muted){mute(true);c.paused=true}
      c.background=setTimeout(()=>{if(document.hidden&&c===call)stop()},15000);
    }else{
      if(c.paused){c.paused=false;message('已自动静音，点「已静音」恢复说话')}
      wake();c.engine?.sync();
    }
  });
  $('#talkList').insertAdjacentHTML('beforebegin',panel());
  return {panel,paint,seats,stop,reset,has};
})();
