// Keep the composer, in-flight recording and scroll position separate from the game renderer.
const Chat=(()=>{
  const sheet=$('#talkSheet'),toast=$('#chatToast'),list=$('#talkList'),field=$('#talkText'),
    hold=$('#holdMic'),mode=$('#talkMode'),send=$('#sendText'),status=$('#talkStatus'),tip=$('#turnTip');
  let last=0,notes=[],fetching=false,sending=false,pointer=null,playing=0,track=0,session=0;
  let toastTimer,warningTimer,loading=false;
  const visible=()=>!sheet.hidden;
  const warned=msg=>{
    clearTimeout(warningTimer);
    status.textContent=msg;status.hidden=!msg;
    if(msg)warningTimer=setTimeout(()=>status.hidden=true,3800);
  };
  const label=m=>m.text||('语音 · '+Math.ceil(m.duration)+' 秒');
  function badge(on){document.body.classList.toggle('unread',on)}
  function toastNote(m){
    clearTimeout(toastTimer);
    toast.textContent=m.nick+'　'+label(m);toast.hidden=false;
    toastTimer=setTimeout(()=>toast.hidden=true,3600);
  }
  function speaking(){
    Bubbles.playing(playing);
    for(const el of list.querySelectorAll('[data-audio]')){
      const v=+el.dataset.audio===playing;
      el.classList.toggle('playing',v);
      el.setAttribute('aria-pressed',String(v));
      el.lastChild.textContent=v?(loading?'加载中':'停止'):el.dataset.time;
    }
  }
  function render(force=false){
    const end=list.scrollTop+list.clientHeight>=list.scrollHeight-50;
    const old=list.scrollTop;
    list.replaceChildren();
    if(!notes.length){
      const empty=document.createElement('div');empty.className='no-notes';
      empty.innerHTML='<span>'+icon('bubble')+'</span><b>来摆个龙门阵</b><small>点开麦和好友聊聊，也可以发文字</small>';
      list.append(empty);return;
    }
    for(const m of notes){
      const row=document.createElement('div'),self=m.seat===room.me;
      row.className='talk-row'+(self?' self':'');
      row.innerHTML='<span class="avatar"></span><div><small></small></div>';
      row.firstChild.style.setProperty('--pos',pos[m.seat]);
      const box=row.lastChild;
      const time=new Date(m.at);
      box.firstChild.textContent=(self?'我':m.nick)+'　'+[time.getHours(),time.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
      const bubble=document.createElement(m.duration?'button':'span');
      bubble.className='message';
      if(m.duration){
        bubble.dataset.audio=m.id;
        bubble.dataset.time=Math.ceil(m.duration)+'″';
        bubble.setAttribute('aria-label','播放'+(self?'我':m.nick)+'的语音，'+Math.ceil(m.duration)+' 秒');
        bubble.innerHTML=icon('wave')+'<b></b>';
        bubble.style.minWidth=(6+m.duration*.55)+'em';
      }else bubble.textContent=m.text;
      box.append(bubble);list.append(row);
    }
    speaking();
    list.scrollTop=end||force?list.scrollHeight:old;
  }
  function fit(){
    if(!visible())return;
    const vv=window.visualViewport;
    const height=vv?.height||innerHeight;
    sheet.style.height=height+'px';
    sheet.classList.toggle('compact-keyboard',height<300);
    sheet.style.top=(vv?.offsetTop||0)+'px';
  }
  function clock(txt){
    if(!visible()||!room)return;
    const game=room.game;
    const prompt=game?.phase==='claim'&&game.claimSeat===room.me;
    const turn=game?.phase==='act'&&game.turn===room.me;
    tip.hidden=!(prompt||turn)||room.seats[room.me].auto;
    tip.textContent=(prompt?'碰杠 ':'出牌 ')+(txt||'');
    $('#talkInfo').textContent=booked()+' 人在桌 · 消息仅同桌可见';
  }
  function open(){
    if(!room)return;
    sheet.hidden=false;toast.hidden=true;badge(false);Bubbles.clear();Live.paint();
    root.inert=true;$('#veil').inert=true;
    fit();render(true);countdown();$('#talkBack').focus({preventScroll:true});
  }
  function silence(){
    track++;playing=0;loading=false;VoiceNote.quiet();Sound.hush(!!pointer);speaking();
  }
  function hide(){
    if(!visible()){silence();return}
    document.activeElement?.blur();
    abortMic();silence();warned('');
    sheet.hidden=true;root.inert=!!modal;$('#veil').inert=false;
  }
  function reset(){
    session++;hide();last=0;notes=[];field.value='';toast.hidden=true;badge(false);
    sending=false;fetching=false;list.replaceChildren();toggleMic(false);
  }
  function toggleMic(on){
    if(pointer)return;
    field.hidden=send.hidden=on;hold.hidden=$('#micHint').hidden=!on;
    const key=on?'键盘':'语音留言';
    mode.setAttribute('aria-label','切换为'+key);mode.title='切换为'+key;
    mode.innerHTML=icon(on?'keyboard':'wave');buttons();
  }
  function buttons(){
    send.disabled=sending||!field.value.trim();hold.disabled=sending;
    mode.disabled=!!pointer;
    $('#quickSay').classList.toggle('frozen',sending||!!pointer);
  }
  async function request(op,extra={}){
    const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),11000);
    try{
      const r=await fetch('/api/room',{method:'POST',cache:'no-store',signal:ctrl.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({op,room:room.room,token:ticket,...extra})});
      const resp=await r.json();
      if(!r.ok)throw {user:resp.error};
      return resp;
    }finally{clearTimeout(t)}
  }
  function update(result,initial=false,own=false){
    if(!room||result.latest<=last)return;
    const incoming=result.messages.filter(m=>m.id>last&&m.seat!==room.me);
    last=result.latest;notes=result.messages;
    if(visible())render(own);
    else if(!initial&&incoming.length){
      badge(true);
      const missed=incoming.filter(m=>!Bubbles.push(m));
      if(missed.length)toastNote(missed.at(-1));
    }
  }
  async function poll(latest,initial=false){
    if(!room||fetching||!latest||latest<=last)return;
    const s=session;fetching=true;
    try{const result=await request('messages');if(s===session)update(result,initial)}
    catch{if(s===session&&visible())warned('正在重连聊天…')}
    finally{if(s===session)fetching=false}
  }
  async function post(data,clear=false){
    if(sending||pointer||!room)return;
    if(data.text!==undefined&&!data.text.trim())return;
    const s=session,old=field.value;
    sending=true;buttons();warned('');
    try{
      const result=await request('chat',data);
      if(s!==session)return;
      if(clear&&old===field.value)field.value='';
      update(result,false,true);
      if(visible())list.scrollTop=list.scrollHeight;
    }catch(e){
      if(s===session){
        const msg=e.user||'消息未能发出，请检查网络';
        if(visible())warned(msg);else giveMessage(msg);
      }
    }finally{if(s===session){sending=false;buttons()}}
  }
  async function listen(id){
    if(pointer)return;
    const stop=playing===id;silence();
    if(stop)return;
    VoiceNote.unlock();playing=id;loading=true;speaking();
    const t=track;
    const done=msg=>{if(t!==track)return;silence();if(msg){if(visible())warned(msg);else giveMessage(msg)}};
    try{
      const resp=await request('clip',{id});
      if(t!==track)return;
      loading=false;speaking();Sound.hush(true);
      VoiceNote.play(resp.audio,()=>done(),done);
    }catch(e){done(e.user||'语音加载失败，请重试')}
  }
  function finishMic(){
    pointer=null;Sound.hush(false);hold.className='';hold.textContent='按住说话';
    $('#micHint').textContent='最长 10 秒 · 松开发送，上滑取消';
    buttons();
  }
  function abortMic(){
    if(!pointer)return;
    VoiceNote.cancel();finishMic();
  }
  function begin(id,y){
    if(Live.has())return;
    if(pointer||sending||!room||!visible())return;
    silence();warned('');Sound.hush(true);
    const p=pointer={id,y,drop:false};buttons();
    hold.textContent='正在打开麦克风…';
    VoiceNote.start(t=>{
      if(p!==pointer)return;
      hold.className=p.drop?'discarding':'recording';
      hold.textContent=p.drop?'松开取消':('松开发送　'+t.toFixed(1)+'s');
      $('#micHint').textContent=p.drop?'移回按钮继续录音':'上滑取消 · 录满 10 秒自动发送';
    },audio=>{
      if(p!==pointer)return;finishMic();
      if(!p.drop)post({audio});else warned('已取消发送');
    },msg=>{if(p===pointer){finishMic();warned(msg)}});
  }
  hold.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||pointer)return;
    e.preventDefault();hold.setPointerCapture(e.pointerId);begin(e.pointerId,e.clientY);
  };
  hold.onpointermove=e=>{
    if(pointer&&pointer.id===e.pointerId)pointer.drop=pointer.y-e.clientY>44;
  };
  hold.onpointerup=e=>{
    if(!pointer||pointer.id!==e.pointerId)return;
    if(pointer.drop||pointer.y-e.clientY>44){abortMic();warned('已取消发送')}
    else VoiceNote.stop();
  };
  hold.onpointercancel=hold.onlostpointercapture=e=>{if(pointer&&pointer.id===e.pointerId)abortMic()};
  hold.oncontextmenu=e=>e.preventDefault();
  hold.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)begin('key',0)}};
  hold.onkeyup=e=>{if(pointer?.id==='key'&&[' ','Enter'].includes(e.key)){e.preventDefault();VoiceNote.stop()}};
  hold.onblur=()=>{if(pointer?.id==='key')abortMic()};
  list.onclick=e=>{const el=e.target.closest('[data-audio]');if(el)listen(+el.dataset.audio)};
  mode.onclick=()=>{toggleMic(!field.hidden);if(!field.hidden)field.focus()};
  field.oninput=buttons;
  $('#talkForm').onsubmit=e=>{e.preventDefault();if(!field.hidden)post({text:field.value.trim()},true)};
  $('#quickSay').onclick=e=>{if(e.target.matches('button'))post({text:e.target.textContent})};
  sheet.onclick=e=>{if(e.target===sheet)hide()};
  $('#chatEntry').onclick=toast.onclick=open;
  $('#talkBack').onclick=hide;
  tip.onclick=()=>{hide();if(modal)close()};
  window.visualViewport?.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('scroll',fit);
  window.addEventListener('resize',fit);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){abortMic();silence()}});
  function callMode(on){
    if(on){abortMic();silence();toggleMic(false)}
    mode.hidden=on;
  }
  return {visible,open,hide,poll,clock,reset,listen,callMode};
})();
