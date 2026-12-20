// 好友桌以服务端为准。房间邀请与座位凭据严格分开，邀请中不含玩家身份。
const publicApp='https://yunjian-hongzhong-m7r5.precioustangerine6.chatgpt.site/';
const regularNames=[...name],pets=['小熊','桃桃','旺仔','团子'];
const localGame=g;
const offline=location.protocol==='file:';
let room=null,door='',ticket='',pending=false,fetchTimer=0,roundTimer=0,stale=false,drift=0,misses=0;
const cacheKey=id=>'reef.seat.'+id;
const cached=id=>{try{return localStorage.getItem(id)||''}catch{return ''}};
const remember=(id,v)=>{try{v?localStorage.setItem(id,v):localStorage.removeItem(id)}catch{}};
const validId=v=>/^[a-f0-9]{32}$/.test(v);
const makeKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const nickname=v=>typeof v==='string'&&/^[\u4e00-\u9fffA-Za-z0-9]{1,6}$/.test(v)?v:'';
const invitation=()=>location.origin+location.pathname+'#room='+room.room;
const roomLink=id=>{if(!offline)window.history.replaceState(null,'',location.pathname+(id?'#room='+id:''))};
const booked=()=>room?.seats.filter(Boolean).length||0;
const lobbyOpen=()=>room&&(!room.game||room.game.phase==='end');
const forHost=()=>room?.host===room?.me;
const atSeat=i=>room?(i+room.me)%4:i;
const avatar=i=>pos[atSeat(i)];
const maxNick=n=>n.length>4?n.slice(0,4)+'…':n;
const memberName=i=>room.seats[i]?.nick||pets[i];
function seatGrid(){
  return '<div class="friends-grid">'+room.seats.map((seat,i)=>'<div class="mate'+(seat?'':' vacant')+'">'+
    (seat?'<span data-chair="'+i+'" class="avatar" style="--pos:'+pos[i]+'"></span>':'<span class="open-seat">'+icon('group')+'</span>')+
    '<b>'+(seat?seat.nick:'空位')+'</b><small>'+(seat?([i===room.host?'房主':'',i===room.me?'你':'',seat.auto?'托管':''].filter(Boolean).join(' · ')||'已入座'):'电脑托管')+'</small></div>').join('')+'</div>';
}
function friendPanel(){
  if(offline)return '<p>好友对战需要联网。线上版支持邀请一到三位好友同桌，空位自动补电脑。</p><a class="btn gold full" href="'+publicApp+'#friends" target="_blank" rel="noopener">打开联机版</a>';
  if(!room){
    const prev=cached('reef.last');
    const old=validId(prev)&&cached(cacheKey(prev))&&!door;
    return '<div class="entrance"><div class="crew">'+[2,0,1,3].map(i=>'<span class="avatar" style="--pos:'+pos[i]+'"></span>').join('')+'</div>'+
      '<h3>'+(door?'好友邀你一起打红中':'喊上好友，开一桌红中')+'</h3><p class="note">2 人即可开局 · 其余空位由电脑托管</p></div>'+
      '<label class="nickname">你的昵称<input id="nick" type="text" enterkeyhint="go" placeholder="选填，最多 6 个字" maxlength="6" autocomplete="off" value="'+nickname(cached('reef.name'))+'"></label>'+
      '<div class="actions">'+btn(door?'join':'create',door?'加入牌桌':'创建房间','gold')+'</div>'+
      (old?'<div class="actions">'+btn('resume','回到上次的房间')+'</div>':'')+
      '<p class="note center">'+(door?'加入后，其他牌友可以看见你的昵称。':'开房后可发邀请链接，也可以让好友扫码入座。')+'</p><p id="roomWarn" role="alert"></p>';
  }
  const canStart=lobbyOpen()&&forHost();
  const desc=!lobbyOpen()?'本局进行中，结算后可加入':booked()<2?'再邀请 1 位好友即可开局':forHost()?(booked()<4?'现在就能开局，另 '+(4-booked())+' 家由电脑托管':'四位牌友已到齐'):'等待房主 '+memberName(room.host)+' 开局';
  let card='';
  if(lobbyOpen()&&booked()<4){
    const code=qrcode(0,'M');code.addData(invitation());code.make();
    card='<div class="qrbox">'+code.createSvgTag({cellSize:4,margin:12,scalable:true})+'</div><p class="scan">扫码入座 · 限持有邀请的好友</p>';
  }
  const start=canStart?'<div class="actions start-now">'+btn('start',room.game?'下一局':booked()===2?'两人开局':'开始对局','green',booked()<2?'disabled':'')+'</div>':'';
  return '<div class="room-top"><b>好友已入座　'+booked()+' / 4</b><span>'+desc+'</span></div>'+seatGrid()+Live.panel()+(booked()>1?start:'')+card+
    (booked()<4?'<div class="actions">'+btn('copy',icon('copy')+'复制链接')+btn('share',icon('share')+'邀请好友','gold')+'</div>':'')+'<p id="roomWarn" role="alert"></p>'+
    (booked()<2?start:'')+
    '<div class="room-foot"><button data-do="leaveAsk">退出房间</button>'+(lobbyOpen()?'<span>6 小时无操作后房间失效</span>':'<button data-do="close">返回牌桌</button>')+'</div>';
}
function leavePanel(){
  return '<p>退出后回到单机牌局。'+(booked()===1?'最后一人退出，房间将解散。':(forHost()?'房主会移交给其他好友。':'')+(lobbyOpen()?'':'本局由电脑接替你的座位。'))+'</p><div class="actions">'+btn('friends','留在房间')+btn('leave','确认退出','gold')+'</div>';
}
function giveMessage(msg){
  const area=$('#roomWarn');
  if(area)area.textContent=msg;
  else if(modal){
    const el=document.createElement('p');el.id='roomWarn';el.textContent=msg;$('#modal .content').prepend(el);
  }else flash(msg);
}
async function shareRoom(share){
  const url=invitation();
  if(share&&navigator.share){
    try{await navigator.share({title:'红中麻将 · 好友局',text:memberName(room.me)+' 邀你来打红中麻将，点链接入座',url});return}
    catch(e){if(e.name==='AbortError')return;}
  }
  try{await navigator.clipboard.writeText(url);giveMessage('邀请链接已复制，可以发给好友了')}
  catch{
    const area=$('#roomWarn');if(!area)return;
    area.innerHTML='<input class="manual-link" readonly aria-label="复制邀请链接"><br>长按链接复制，发给好友';
    const input=area.firstChild;input.value=url;input.select();
  }
}
// 把服务端固定座位转成“自己在下方”的坐标。胡分、杠分、打牌记录一同旋转。
function rotateView(s){
  const rot=i=>i==null||i<0?i:(i-s.me+4)%4;
  const cycle=a=>[0,1,2,3].map(i=>a[(i+s.me)%4]);
  const event=e=>e?{...e,i:rot(e.i),from:rot(e.from)}:null;
  const result=r=>r?{...r,winner:rot(r.winner),delta:cycle(r.delta),kong:cycle(r.kong)}:null;
  const src=s.game;
  const t=Object.assign(new Table(),src);
  t.players=cycle(src.players).map(p=>({...p,melds:p.melds.map(m=>({...m,from:rot(m.from)}))}));
  t.dealer=rot(src.dealer);t.turn=rot(src.turn);t.claimSeat=rot(src.claimSeat);
  if(t.phase==='claim'&&t.claimSeat!==0){t.turn=t.claimSeat;t.phase='respond';}
  t.event=event(src.event);t.last=event(src.last);
  t.result=result(src.result);t.history=src.history.map(result);t.log=src.log.map(event);
  return t;
}
function countdown(){
  let txt='';
  if(room?.game&&room.game.phase!=='end'){
    const z=room.game,i=z.phase==='claim'?z.claimSeat:z.turn;
    if(['act','claim'].includes(z.phase)&&room.seats[i]&&!room.seats[i].auto)
      txt=Math.max(0,Math.ceil((room.due-Date.now()-drift)/1000))+'s';
  }
  Chat.clock(txt);
  const d=$('#deadline');if(d)d.textContent=stale?'重连中':txt||'好友局';
}
function resetRoom(){
  Bubbles.clear();Live.reset();Chat.reset();
  clearTimeout(fetchTimer);clearInterval(roundTimer);
  if(room){remember(cacheKey(room.room),'');if(cached('reef.last')===room.room)remember('reef.last','');}
  room=null;door='';ticket='';stale=false;misses=0;roomLink('');
  name.splice(0,4,...regularNames);
  g=localGame;auto=false;sel=-1;hinted=false;countdown();close(false);draw();
  if(g.phase==='end')show('result');else schedule();
}
function acceptSnapshot(s,origin){
  if(s.unchanged){Live.seats(s.voiceSeats);Chat.poll(s.latest);if(stale){stale=false;countdown()}return;}
  if(room&&s.room===room.room&&s.rev<=room.rev)return;
  const prev=room;
  const began=s.game&&(!prev?.game||prev.game.round!==s.game.round);
  const newMove=prev?.game&&s.game&&!began&&(s.game.log.length!==prev.game.log.length||s.game.phase!==prev.game.phase||s.game.wall.length!==prev.game.wall.length);
  room=s;Live.seats(s.voiceSeats);Chat.poll(s.latest,!prev);drift=s.now-Date.now();stale=false;
  if(!prev){
    clearTimeout(timer);
    remember(cacheKey(s.room),ticket);remember('reef.last',s.room);roomLink(s.room);
    clearInterval(roundTimer);roundTimer=setInterval(countdown,500);
  }
  countdown();
  if(!s.game){if(modal!=='leaveAsk')show('friends');return;}
  const perspective=rotateView(s);
  for(let j=0;j<4;j++)name[j]=j?memberName(atSeat(j)):'我';
  auto=!!s.seats[s.me].auto;
  if(began){
    Chat.hide();
    sel=-1;hinted=false;g=perspective;close(false);draw(false);deal();
    if(g.phase==='end')show('result');
    else if(!prev?.game || prev.game.round!==s.game.round){Sound.play('deal');speak(g.round%2===0?40:35)}
    return;
  }
  if(newMove){
    const lastLog=perspective.log.at(-1);
    if(['giveup','kong','odds'].includes(modal))close(false);
    if(lastLog?.kind==='discard'&&perspective.log.length>g.log.length&&perspective.event.kind!=='discard'){
      Sound.play('drop');speak(lastLog.tile,lastLog.i);
    }
    transition(()=>{g=perspective;return true},origin);
  }else{
    g=perspective;if(auto)sel=-1;draw(false);
    if(['friends','result'].includes(modal))show(modal);
  }
}
function planPoll(delay){
  clearTimeout(fetchTimer);
  if(!room||document.hidden)return;
  const now=Date.now()+drift;
  const t=room.due?Math.max(170,Math.min(room.due-now+25,920)):1500;
  fetchTimer=setTimeout(()=>syncRoom('poll'),delay??t);
}
let pollController;
async function syncRoom(op,extra={},origin=null){
  if(pending)return;
  const poll=op==='poll',opening=op==='join'||op==='create';
  if(!opening&&!room)return;
  clearTimeout(fetchTimer);
  if(!poll){
    pending=true;pollController?.abort();
    if(opening||op==='start')giveMessage(op==='create'?'正在创建房间…':opening?'正在入座…':'正在发牌…');
    document.body.classList.add('sending');
  }
  const c=new AbortController();
  if(poll)pollController=c;
  const timeout=setTimeout(()=>c.abort('timeout'),10000);
  const sent=Date.now();
  let delay;
  try{
    if(opening){
      const n=($('#nick')?.value??cached('reef.name')).trim();
      if(n&&!nickname(n)){giveMessage('昵称可用 1 至 6 个汉字、字母或数字');return}
      remember('reef.name',n);
      if(op==='create')ticket=makeKey();
      else ticket=cached(cacheKey(door))||ticket||makeKey();
      extra.nick=n;
    }
    const body={op,token:ticket,room:room?.room||door,rev:room?.rev,light:true,...extra};
    const resp=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body),signal:c.signal});
    const output=await resp.json();
    if(c.signal.aborted&&c.signal.reason!=='timeout')return;
    if(!resp.ok){
      if(resp.status===404 || (resp.status===403&&poll)){
        if(door)remember(cacheKey(door),'');
        if(cached('reef.last')===door)remember('reef.last','');
        resetRoom();flash(output.error||'房间已失效');return;
      }
      if(resp.status>=500)throw new Error(output.error);
      if(resp.status===409&&room){delay=30;}
      giveMessage(output.error||'未能入座，请重试');return;
    }
    misses=0;stale=false;
    if(output.left){resetRoom();return;}
    if(output.room!==body.room&&op!=='create')return;
    acceptSnapshot(output,origin);
    drift=output.now-(sent+Date.now())/2;
    countdown();
  }catch(e){
    if(c.signal.aborted&&c.signal.reason!=='timeout')return;
    if(!poll)giveMessage('网络不稳定，请重试');
    if(room){stale=true;countdown();delay=Math.min(6000,900*2**Math.min(misses++,3));}
  }finally{
    clearTimeout(timeout);
    if(!poll){
      pending=false;document.body.classList.remove('sending');
      const el=$('#roomWarn');
      if(el&&['正在创建房间…','正在入座…','正在发牌…'].includes(el.textContent))el.textContent='';
    }
    if(!pending&&(!poll||pollController===c))planPoll(delay);
  }
}
function netAction(k){
  if(k==='friends'){show(k);return true}
  if(k==='leaveAsk'){show('leaveAsk');return true}
  if(k==='share'||k==='copy'){shareRoom(k==='share');return true}
  if(k==='resume'){door=cached('reef.last');syncRoom('join');return true}
  if(['create','join','leave','start'].includes(k)){if(k==='leave')Live.stop();syncRoom(k);return true}
  if(room&&k==='next'){if(forHost()&&booked()>1)syncRoom('start');else show('friends');return true}
  if(room&&k==='auto'){close(false);syncRoom('auto',{enabled:!auto});return true}
  return false;
}
// Allow the invitation form to follow the visible part of a phone screen.
function fitEntrance(){
  const veil=$('#veil'),vv=window.visualViewport;
  const use=modal==='friends'&&!room&&vv&&vv.height<innerHeight*.83;
  veil.classList.toggle('typing-name',!!use);
  veil.style.height=use?vv.height+'px':'';
  veil.style.top=use?vv.offsetTop+'px':'';
}
window.visualViewport?.addEventListener('resize',fitEntrance);
window.visualViewport?.addEventListener('scroll',fitEntrance);
function enterLink(){
  if(room||offline)return;
  door=location.hash.match(/^#room=([0-9a-f]{32})$/)?.[1]||'';
  if(!door&&location.hash!=='#friends')return;
  show('friends');
  if(door&&cached(cacheKey(door)))syncRoom('join');
}
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.target.id==='nick'&&!room){
    e.preventDefault();e.target.blur();syncRoom(door?'join':'create');
  }
});
window.addEventListener('hashchange',enterLink);
window.addEventListener('online',()=>{if(room)planPoll(10)});
