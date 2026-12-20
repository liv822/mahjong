(()=>{
'use strict';
const $=s=>document.querySelector(s), root=$('#game');
const icons={
  hang:'<path d="M4 17c-1.3.7-2.3.3-2.7-1.1C.1 11.4 5.6 8 12 8s11.9 3.4 10.7 7.9c-.4 1.4-1.4 1.8-2.7 1.1l-3.6-2q-.9-.4-.7-1.6l.3-1.6a13 13 0 0 0-8 0l.3 1.6q.2 1.2-.7 1.6Z" fill="currentColor" stroke-width="1"/>',
  micoff:'<path d="M3 3l18 18M9 5a3 3 0 0 1 6 0v6M9 10v1a3 3 0 0 0 3 3M5 10a7 7 0 0 0 10.8 6M19 10q0 2-.8 3M12 17v4m-4 0h8"/>',
  bot:'<rect x="2" y="6" width="20" height="15" rx="5"/><path d="M12 2v4M7.5 12v2m9-2v2M9 17h6"/>',
  bubble:'<path d="M20.6 14.8c.9-1.2 1.4-2.6 1.4-4.2C22 6 17.5 2.8 12 2.8S2 6 2 10.6c0 2.5 1.3 4.4 3.5 6L4.3 21l6-2.4c4.1.5 8.3-1.1 10.3-3.8Z"/><path stroke-width="2.9" d="M8 10.7h.01m4 0h.01m4 0h.01"/>',
  mic:'<rect x="8.3" y="2.4" width="7.4" height="12" rx="3.7"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/>',
  keyboard:'<rect x="1.7" y="5" width="20.6" height="14" rx="2.6"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M8 15h8"/>',
  wave:'<path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-10v6"/>',
  group:'<circle cx="9" cy="7" r="3.5"/><path d="M2 20v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M16 4a3.5 3.5 0 0 1 0 6.7m2 3q4 1 4 6"/>',
  share:'<path d="M12 15V2m-5 5 5-5 5 5M7 11H4v10h16V11h-3"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V3H3v12h2"/>',
  chart:'<path d="M4 20h16M6 16v-4m6 4V5m6 11V9" stroke-width="2.4"/>',
  gear:'<path d="M9.7 3 10.5 2h3l.8 2 2.1 1.1 2.2-.3 1.8 2.5-.9 2.2.4 2.1 1.7 1.6-.8 3-2.4.5-1.5 1.7-.2 2.2-3 1.2-1.6-1.6h-2L8 21.5 5.5 20l.1-2.4-1.3-1.7-2.2-.8-.2-3L4 10.6l.6-2.1-.7-2.1 2.2-2.2 2.2.5Z"/><circle cx="11.8" cy="11.7" r="3.65"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  bulb:'<path d="M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8Zm.5 3h5M11 22h2M12 16v-5l2-2m-4 0 2 2"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Z M12 6v14"/>',
  history:'<path d="M3 6v5h5M3 11a9 9 0 1 1 2 7M12 7v5l3 2"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  sparkle:'<path d="M10.5 2Q11 11 20 12q-9 1-9.5 10Q10 13 1 12q9-1 9.5-10ZM19 2v6m-3-3h6"/>'
};
const icon=k=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const faces=Array.from({length:28},(_,i)=>tileFace(i));
$('.logo').innerHTML=faces[27];
const name=['我','桃桃','旺仔','团子'],pos=['0 0','100% 0','0 100%','100% 100%'],nums='一二三四五六七八九';
const tn=t=>t===27?'红中':nums[t%9]+['万','筒','条'][Math.floor(t/9)];
const signed=n=>(n>0?'+':'')+n.toLocaleString('en-US');
const tile=(t,cl='')=>'<span aria-label="'+tn(t)+'" class="tile '+cl+(t===27?' wild':'')+'">'+faces[t]+'</span>';
const back='<span class="back"><svg viewBox="0 0 56 66" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M8 4H48Q48 10 53 10V56Q48 56 48 62H8Q8 56 3 56V10Q8 10 8 4Z"/><circle cx="28" cy="33" r="16"/><path d="M28 12Q34 14 34 26Q47 27 49 33Q47 40 34 40Q34 51 28 54Q22 51 22 40Q9 40 7 33Q9 27 22 26Q22 14 28 12Z"/><path d="M28 18V48M13 33H43M19 24 37 42M37 24 19 42"/><circle cx="28" cy="33" r="7" fill="#138cbe"/><circle cx="28" cy="33" r="3.6"/></svg></span>';
const coin='<i class="coin"></i>';
const key='yunjian.mahjong.v3';
let g=new Table(),pref={voice:true,sound:true,speed:1,level:1,vibrate:true},sel=-1,timer,modal='',hinted=false,auto=false,saved=true;
let u=1,w,h,portrait,cy,dial,sy,rackY,rackSize,sideSize,sideX,statY,tw,oppY,promptY;
const mine=()=>g.phase==='act'&&g.turn===0;
const player=()=>g.players[0];
const input=()=>!modal&&(mine()||g.phase==='claim');
const meWin=()=>mine()&&g.options().win;
const recent=()=>g.phase==='claim'?0:g.phase==='end'?g.result.winner:g.phase==='next'?-1:g.turn;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
function save(){
  try{localStorage.setItem(key,JSON.stringify({pref,game:localGame}));saved=true;}catch{saved=false;}
}
try{
  const s=JSON.parse(localStorage.getItem(key));
  if(s?.game?.players?.length===4 && s.game.round>0 && s.game.wall && s.game.history){
    Object.assign(g,s.game);Object.assign(pref,s.pref);
  }
}catch{}
if(!g.round)g.start();
if(!pref.sound)Sound.enable(false);
Sound.voice(pref.voice);
function speak(n,i=0){if(pref.voice&&pref.sound)Sound.speak(n,atSeat(i),!room&&pref.speed===2)}
/*ROOMS*/
function flash(msg){
  const box=$('#flash');box.textContent=msg;box.className='';void box.offsetWidth;box.className='show';
}
function vibrate(ms=9){if(pref.vibrate)navigator.vibrate?.(ms)}
function css(k,v){root.style.setProperty('--'+k,v+'px')}
function layout(){
  w=root.clientWidth;h=root.clientHeight;
  portrait=(w/h<1.08);
  document.body.classList.toggle('portrait',portrait);
  u=portrait?Math.min(w/390,h/742):Math.min(w/1150,h/736);
  u=Math.max(.34,u);
  document.documentElement.style.fontSize=u+'px';
  const small=!portrait&&h<570;
  const edge=portrait?Math.max(14*u,Math.min((w-360*u)/2,38*u)):Math.max(22*u,Math.min(48*u,w*.036));
  const hb=portrait?21*u:20*u;
  tw=portrait?Math.min((w-22*u)/7.46,55*u):Math.min((w-80*u)/14.8,81*u);
  const gap=tw*.038, rowgap=tw*.26;
  const handH=portrait?2.58*tw+rowgap:1.29*tw;
  const tray=h-hb-handH-(portrait?86:96)*u;
  const act=tray+(portrait?37:44)*u;
  const left=portrait?Math.max(17*u,(w-369*u)/2):Math.max(41*u,(w-14.4*tw)/2);
  statY=portrait?tray-27*u:act;
  promptY=portrait?statY-23*u:tray-8*u;
  oppY=(portrait?95:51)*u;
  const topSize=portrait?Math.min(21.6*u,w/17.2):36*u;
  rackY=oppY+(portrait?48:67)*u;
  const topEnd=rackY+.78*topSize;
  cy=(topEnd+promptY)*.5+(portrait?10:0)*u;
  dial=Math.min((portrait?100:150)*u,(promptY-topEnd)*.345);
  sy=portrait?210*u:cy;
  sideSize=portrait?Math.min(21*u,(promptY-265*u)/14.8):Math.min(31*u,(promptY-119*u)/14.8);
  sideSize=Math.max(sideSize,10*u);
  sideX=portrait?Math.max(22*u,w*.055):Math.max(162*u,Math.min(w*.18,(w-735*u)/2));
  const sx=portrait?Math.max(39*u,w*.095):sideX-94*u;
  const scale=small?1.3:1;
  const dims={ht:(portrait?12:23)*u,hh:(portrait?44:55)*u,edge,tool:(portrait?40:47*scale)*u,
    av:(portrait?49:64)*u,me:(portrait?50:small?70:65)*u,name:(portrait?16:18*scale)*u,myname:(portrait?17:19*scale)*u,
    btn:(portrait?16:18*scale)*u,bh:(portrait?44:50*scale)*u,stat:(portrait?15.5:19*scale)*u,tw,gap,rowgap,hb,tray,actions:act,left,
    status:statY,sy,sx,cy,dial,opp:oppY};
  for(const [k,v] of Object.entries(dims))css(k,v);
  rackSize=topSize;
  draw(false);
}
function aura(){
  let petals='',rays='';
  for(let i=0;i<12;i++)petals+='<g transform="rotate('+i*30+' 200 200)"><path d="M177 68Q196 65 200 35Q204 65 223 68M180 56Q200 44 200 22Q200 44 220 56M200 51 205 63 200 69 195 63Z"/><path d="M180 69Q169 66 174 59T180 65Q176 60 176 64M220 69Q231 66 226 59T220 65Q224 60 224 64"/></g>';
  for(let i=0;i<72;i++)rays+='<path transform="rotate('+i*5+' 200 200)" d="M200 80v'+(i%3?5:10)+'"/>';
  $('#aura').innerHTML='<svg viewBox="0 0 400 400" fill="none" stroke="#67edff" stroke-opacity=".57" stroke-width="1.3">'+petals+'<circle cx="200" cy="200" r="180" stroke-opacity=".25"/><circle cx="200" cy="200" r="134"/><circle cx="200" cy="200" r="130" stroke-width="2"/><circle cx="200" cy="200" r="125"/>'+rays+'<circle cx="200" cy="200" r="111"/><circle cx="200" cy="200" r="106" stroke-width=".8"/><path d="M200 88 279 121 312 200 279 279 200 312 121 279 88 200 121 121Z"/><path d="M200 88 312 200 200 312 88 200ZM121 121h158v158H121Z" stroke-opacity=".3"/></svg>';
}
function compass(){
  const active=recent();
  const ring=[0,1,2,3].map(i=>{
    const angle=-90*i,act=active===i;
    return '<g transform="rotate('+angle+' 100 100)"><path d="M48 172Q100 205 152 172" fill="none" stroke="'+(act?'#7afffa':'#95caff70')+'" stroke-width="'+(act?6:2)+'" stroke-linecap="round"/>'+
    (act?'<path d="M80 188 100 200 120 188" fill="#5ffff8"/><path d="M69 180Q100 197 131 180" fill="none" stroke="#ffffff" stroke-width="3"/>':'')+
    '<text transform="rotate('+(-angle)+' 100 166)" text-anchor="middle" x="100" y="175" font-size="26" fill="'+(act?'#ffffff':'#bce2ff')+'">'+'东南西北'[(i-g.dealer+4)%4]+'</text></g>';
  }).join('');
  $('#compass').setAttribute('aria-label','剩余 '+g.wall.length+' 张牌');
  $('#compass').innerHTML='<svg viewBox="-3 -3 206 206"><defs><linearGradient id="brass" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#1470ae"/><stop offset=".18" stop-color="#ddffff"/><stop offset=".45" stop-color="#4999e7"/><stop offset=".75" stop-color="#a3faff"/><stop offset="1" stop-color="#2865bc"/></linearGradient><linearGradient id="dial" x1=".18" y1="0" x2=".7" y2="1"><stop stop-color="#277ece"/><stop offset=".43" stop-color="#0d408b"/><stop offset="1" stop-color="#0d2663"/></linearGradient></defs><circle cx="100" cy="100" r="97" fill="#0f3574" stroke="url(#brass)" stroke-width="5"/><circle cx="100" cy="100" r="90.5" fill="url(#dial)" stroke="#65caff" stroke-width="1.5"/>'+ring+'<circle cx="100" cy="100" r="52" fill="#073573" stroke="url(#brass)" stroke-width="1.6"/><circle cx="100" cy="100" r="48" fill="#071c51" stroke="#5497d7" stroke-width=".8"/><text x="100" y="102" font-size="56" text-anchor="middle" class="digits" fill="#f7ffff">'+g.wall.length+'</text><text x="100" y="131" text-anchor="middle" font-size="20" letter-spacing="2" fill="#99ddff">余牌</text></svg>';
}
function seat(i){
  const p=g.players[i];
  const num=p.score.toLocaleString('en-US');
  const robot=room&&!room.seats[atSeat(i)];
  return '<span data-chair="'+atSeat(i)+'" class="avatar" style="--pos:'+avatar(i)+'">'+(robot?'<span class="bot-mark" aria-label="电脑托管" title="电脑托管">'+icon('bot')+'</span>':'')+(i===g.dealer?'<span class="dealer">庄</span>':'')+'</span><span class="who"><strong>'+maxNick(name[i])+'</strong><span class="points">'+coin+num+'</span></span>';
}
const meld=m=>'<span class="meld" aria-label="'+({dark:'暗杠',open:'明杠',peng:'碰',add:'补杠'}[m.kind])+tn(m.tile)+'">'+tile(m.tile).repeat(m.kind==='peng'?3:4)+'</span>';
function opponents(){
  const active=recent();
  let html='';
  for(let i=1;i<4;i++){
    const p=g.players[i],top=i===2;
    const x=top?w/2:i===1?w-sideX:sideX;
    const y=top?rackY:portrait?(promptY+265*u)/2:cy;
    const d=g.turn===i&&g.drawn&&g.phase==='act';
    const cnt=p.hand.length-(d?1:0);
    html+='<div class="seat seat-'+i+(top?'':' side')+(active===i?' active':'')+'">'+seat(i)+'</div>';
    html+='<div aria-label="'+name[i]+'手牌 '+p.hand.length+' 张" class="rack rack-'+i+'" style="left:'+x+'px;top:'+y+'px;font-size:'+(top?rackSize:sideSize)+'px;--rot:'+(top?0:i===1?90:-90)+'deg">'+p.melds.map(meld).join('')+back.repeat(cnt)+(d?'<span class="extra">'+back+'</span>':'')+'</div>';
  }
  $('#opponents').innerHTML=html;
  $('#self').innerHTML=seat(0);$('#self').className=active===0?'active':'';
}
function rivers(){
  const maxRows=Math.max(2,...g.players.map(p=>Math.ceil(p.river.length/6)));
  const gutter=portrait?5*u:11*u;
  const avail=Math.min(w/2-sideX-.85*sideSize,(promptY-cy),cy-rackY-.79*rackSize)-gutter;
  const size=Math.min((portrait?23.2:34)*u,avail/(3.21+maxRows*1.445),(avail-dial/2-4*u)/(maxRows*1.445));
  const dist=Math.max(dial/2+4*u,3.21*size);
  $('#rivers').innerHTML=g.players.map((p,i)=>'<div class="river river-'+i+'" style="--dist:'+dist+'px;--rot:'+(-i*90)+'deg;font-size:'+size+'px">'+p.river.map((t,j)=>tile(t,(g.last?.i===i&&j===p.river.length-1?'last ':'')+(sel>=0&&player().hand[sel]===t?'match':''))).join('')+'</div>').join('');
}
function hand(){
  const p=player(),groups=p.melds.map(m=>({len:3,html:meld(m)}));
  p.hand.forEach((t,i)=>{
    const isNew=mine()&&g.drawn&&i===p.hand.length-1;
    groups.push({len:1,html:'<button data-do="pick" data-idx="'+i+'" aria-pressed="'+(i===sel)+'" aria-label="'+tn(t)+(t===27?'，万能牌':'')+(isNew?'，刚摸到':'')+'" class="piece'+(i===sel?' sel':'')+(isNew?' new':'')+'" '+(!mine()||auto?'disabled':'')+'>'+tile(t)+(t===27?'<span class="badge">赖</span>':'')+'</button>'});
  });
  const rows=[[]];let length=0;
  for(const o of groups){
    if(portrait&&rows.length===1&&length+o.len>7){rows.push([]);length=0;}
    rows.at(-1).push(o.html);length+=o.len;
  }
  // 四副露时两排各放两组，并各留一张散牌的位置。
  if(portrait&&p.melds.length>=3&&p.hand.length>=1){
    const m=p.melds.length;
    rows[0]=[groups[0].html,groups[1].html,groups[m].html];
    rows[1]=groups.slice(2,m).concat(groups.slice(m+1)).map(o=>o.html);
  }
  $('#hand').innerHTML=rows.map(row=>'<div class="hrow">'+row.join('')+'</div>').join('');
}
function analysis(){
  const p=player(),left=g.unseen(),idx=mine()?sel:-1;
  let t=-1,hand=p.hand.slice();
  if(mine()){
    if(meWin()&&idx<0)return {win:g.odds(hand,p.melds,g.afterKong)};
    t=idx>=0?hand[idx]:MJ.choose(hand,p.melds.length,left);
    if(t<0)return null;
    hand.splice(hand.indexOf(t),1);
  }
  const a=MJ.analyze(hand,p.melds.length,left);
  if(!a)return null;
  const tiles=a.tiles.filter(t=>left[t]>0);
  const odds=a.shanten===0?tiles.map(v=>g.odds([...hand,v],p.melds)):null;
  return {...a,tiles,t,left,odds};
}
const pc=a=>(a.chance*100).toFixed(1)+'%';
const btn=(act,label,cl='',extra='')=>'<button data-do="'+act+'" class="btn '+cl+'" '+extra+'>'+label+'</button>';
function controls(){
  const opts=g.options(),ask=g.phase==='claim';
  let msg='',html='',compact=false;
  if(g.phase==='end'){msg='本局结束';html=btn('result','查看结算','gold');}
  else if(auto){msg='自动打牌中';html=btn('auto','取消托管','gold');}
  else if(ask){
    msg=name[g.last.i]+' 打出 '+tn(g.last.tile);
    html=btn('pass','过')+(opts.peng?btn('peng','碰','gold'):'')+(opts.kongs.length?btn('kong','杠','gold','data-tile="'+g.last.tile+'"'):'');
    compact=true;
  }else if(mine()){
    if(sel>=0){
      const a=analysis();
      msg=(hinted?'建议打':'打')+tn(a.t)+'　'+(a.shanten===0?'听 '+a.outs+' 张':'进张 '+a.outs+' 张')+' · '+pc(a);
    }else if(opts.win){
      const o=analysis().win;
      msg='可自摸　'+o.factor+' 倍 · 胡牌 +'+o.points*3;
    }else if(opts.kongs.length) msg='可杠 '+tn(opts.kongs[0]);
    else msg='轮到你出牌';
    if(opts.win)html+=btn('win','胡','red');
    else if(!opts.kongs.length)html+=btn('hint',icon('bulb')+'提示');
    if(opts.kongs.length)html+=btn('kong','杠','gold');
    if(!opts.win||sel>=0)html+=btn('play','出牌','gold');
    compact=!!opts.kongs.length||opts.win;
  }else{
    const a=analysis();
    if(a?.shanten===0 && g.wall.length)msg='已听 '+a.outs+' 张 · 下摸 '+pc(a);
    else msg=g.phase==='respond'?'等待 '+name[g.turn]+' 决定':g.phase==='next'?name[g.last.i]+' 打出 '+tn(g.last.tile):name[g.turn]+' 出牌中';
    html=btn('history',icon('history')+' 战绩')+btn('auto','托管');
  }
  $('#actions').className=compact?'compact':'';
  $('#actions').innerHTML=html;
  if(!g.wall.length && mine() && !opts.win) msg='最后一张 · 出牌即流局';
  $('#status').innerHTML=msg;
  $('#status').title='查看赔率和进张';
  $('#status').style.fontSize='';
  const maxWidth=portrait?w-12*u:Math.min(w-2*(leftBound()+$('#actions').offsetWidth+8*u),w*.49);
  if($('#status').offsetWidth>maxWidth)$('#status').style.fontSize=Math.max(10,parseFloat(getComputedStyle($('#status')).fontSize)*maxWidth/$('#status').offsetWidth)+'px';
}
function leftBound(){return parseFloat(getComputedStyle(root).getPropertyValue('--left'))||0;}
function soundIcon(){
  $('#sound').innerHTML=icon(pref.sound?'sound':'mute');
  $('#sound').setAttribute('aria-label',pref.sound?'关闭音效':'开启音效');
}
function draw(saveIt=true){
  soundIcon();
  $('#chatEntry').hidden=!room;$('#sound').hidden=!!room;document.body.classList.toggle('social',!!room);
  $('#friendLabel').textContent=room?'房间':'好友局';
  $('#info').innerHTML='第 '+g.round+' 局　·　'+(room?'<span id="deadline">好友局</span>':'底分 10');
  if(room)countdown();
  opponents();compass();rivers();hand();controls();
  Live.paint();Bubbles.refresh();
  if(saveIt)save();
}
function scoring(){
  return '<h3>胡牌赔率</h3>'+[['自摸','1 倍'],['七对 / 豪华七对','2 倍 / 4 倍'],['无红中','再乘 2'],['清一色','再乘 4'],['杠上开花','再乘 2']].map(a=>'<div class="score"><span>'+a[0]+'</span><span>'+a[1]+'</span></div>').join('')+
  '<p class="note">每家付 10 分 × 总倍数，最多 32 倍。七对与普通自摸择高计分。七对中有四张相同的非红中牌即为豪华七对。清一色只看非红中牌。</p>'+
  '<h3>杠分另计</h3><p>明杠由放杠者付 30 分。暗杠每家付 20 分，补杠每家付 10 分。胡牌后一起结算，流局不计分。</p>';
}
function rules(){
  return '<h3>四人自摸 · 红中万能</h3><p>万、筒、条各 36 张，另有 4 张红中，共 112 张。红中能代替任意牌，不能打出、碰或杠。</p><h3>怎么打</h3><p>首局由单机玩家或房主坐庄。点手牌选中，再点同一张或按「出牌」。也可以上滑直接打出。右下角有短线的是新摸的牌。「提示」会按牌型和剩余张数推荐一张。</p><h3>碰、杠和胡</h3><p>不吃牌，只能自摸胡。可碰其他人的弃牌，碰后直接出牌。可用三张相同的牌明杠，手里四张可暗杠，碰后摸到第四张可补杠。杠牌亮出并补摸一张。</p><p class="note">牌墙摸完后不能碰杠。凑齐四组顺子或刻子和一对将，或门清七对即可胡牌。胡牌者下局坐庄，流局则庄家顺移。</p>'+scoring()+'<p class="note">每家初始 1,000 分。好友局与单机积分独立计算，仅供娱乐。点击你的头像查看战绩。</p>';
}
function factors(o){return o.factors.map(([s,n])=>s+' ×'+n).join('　')+(o.factor===32?'　32 倍封顶':'')}
function oddsPanel(){
  const a=analysis();
  let html='';
  if(g.phase==='end')return results();
  if(a?.win){
    html='<div class="metric"><div>可以自摸<small>'+factors(a.win)+'</small></div><strong>+'+3*a.win.points+'</strong></div>';
  }else if(!g.wall.length)html='<p>牌墙已摸完，本次出牌后流局。</p>';
  else if(a){
    const ready=a.shanten===0;
    html='<div class="metric"><div><small>'+(a.t>=0?(sel<0?'建议打出':'已选打出'):'当前手牌')+'</small><b>'+(a.t>=0?tn(a.t)+' · ':'')+(ready?'听牌':a.shanten+' 向听')+'</b></div><div class="right"><small>下一摸'+(ready?'胡牌':'进张')+'概率</small><strong>'+pc(a)+'</strong></div></div>';
    if(ready&&a.odds.length){
      const totals=a.odds.map(o=>o.points*3);
      const lo=Math.min(...totals),hi=Math.max(...totals);
      html+='<div class="score"><b>自摸可赢</b><span>+'+lo+(hi===lo?'':' 至 +'+hi)+' 分</span></div>';
    }
    html+='<h3>'+(ready?'听牌':'有效进张')+' · '+a.tiles.length+' 种 '+a.outs+' 张</h3><div class="tilegrid">'+a.tiles.map((v,i)=>'<div class="choice">'+tile(v)+'<small>余 '+a.left[v]+' 张</small>'+(ready?'<b>'+a.odds[i].factor+' 倍</b>':'')+'</div>').join('')+'</div>';
    html+='<p class="note">'+(ready?'摸到以上任一张即可自摸。倍数按普通摸牌计算，杠分另计。':'向听数越小，距离听牌越近。有效进张会让向听数减少。')+'概率按 '+a.outs+' 张有效牌 ÷ '+a.total+' 张未见牌估算，未见牌包括对手的暗手牌。</p>';
  }
  const kp=g.kongScore()[0];
  if(kp)html+='<div class="score"><span>本局待结杠分</span><span>'+signed(kp)+'</span></div>';
  return html+scoring();
}
function results(){
  const r=g.result,p=g.players[r.winner];
  let s='<div class="big">'+(r.winner<0?'流局':signed(r.delta[0])+' 分')+'</div>';
  if(p)s+='<div class="factors">'+factors(r)+'</div><div class="wonhand">'+p.melds.map(meld).join('')+p.hand.map(t=>tile(t)).join('')+'</div><p class="note center">底分 10 × '+r.factor+' 倍 × 3 家 = '+r.points*3+' 分</p>';
  else s+='<p class="note center">牌墙已空，杠分一并取消。</p>';
  s+='<table><thead><tr><th>牌友</th><th>胡分</th><th>杠分</th><th>本局</th><th>总分</th></tr></thead><tbody>';
  g.players.forEach((v,i)=>{
    s+='<tr class="'+(i===0?'mine':'')+'"><td>'+name[i]+(r.winner===i?' 胡':'')+'</td><td>'+signed(r.delta[i]-r.kong[i])+'</td><td>'+signed(r.kong[i])+'</td><td class="'+(r.delta[i]>0?'won':'')+'">'+signed(r.delta[i])+'</td><td>'+v.score+'</td></tr>';
  });
  return s+'</tbody></table><div class="actions">'+btn('review','看牌局')+btn('next',room&&(!forHost()||booked()<2)?'返回房间':'再来一局','gold')+'</div>';
}
function historyPanel(){
  const rows=g.history;
  const won=rows.filter(r=>r.winner===0).length;
  return '<div class="metric"><div><small>当前积分</small><strong>'+player().score+'</strong></div><div class="right"><small>最近 '+rows.length+' 局</small><b>自摸 '+won+' 次</b></div></div>'+
    (rows.length?'<table><tr><th>局数</th><th>赢家</th><th>倍数</th><th>我的得分</th></tr>'+rows.map(r=>'<tr><td>'+r.round+'</td><td>'+(r.winner===-1?'流局':name[r.winner])+'</td><td>'+r.factor+'</td><td class="'+(r.delta[0]>0?'won':'')+'">'+signed(r.delta[0])+'</td></tr>').join('')+'</table>':'<p class="note">打完第一局后，这里会显示每局赢家、倍数和你的积分变化。</p>')+
    '<div class="actions">'+btn('review','本局出牌')+btn('rules','规则')+'</div>';
}
function review(){
  const kinds={discard:'出',dark:'暗杠',open:'明杠',peng:'碰',add:'补杠'};
  return '<p class="note">最近一次出牌排在最前面。</p>'+(g.log.length?g.log.slice().reverse().map(e=>'<div class="score"><b>'+name[e.i]+'　'+kinds[e.kind]+'</b><span class="inline">'+tn(e.tile)+'<span style="font-size:1.6em">'+tile(e.tile)+'</span></span></div>').join(''):'还没有人出牌。');
}
function settings(){
  const opts=(k,arr)=>'<div class="selectors">'+arr.map((v,i)=>'<button data-do="'+k+'" data-val="'+i+'" class="'+(pref[k]===i?'on':'')+'">'+v+'</button>').join('')+'</div>';
  const toggle=(k,l)=>'<button class="switch '+(pref[k]?'on':'')+'" data-do="'+k+'" role="switch" aria-checked="'+pref[k]+'">'+l+'<i></i></button>';
  return (room?'<p>好友局每次出牌有 45 秒，超时后自动托管。碰杠选择有 15 秒，超时默认过。</p>':'<h3>电脑难度</h3>'+opts('level',['休闲','标准','高手'])+'<h3>出牌速度</h3>'+opts('speed',['悠闲','正常','快速']))+
    '<div style="margin-top:.7em">'+toggle('sound','游戏声音')+toggle('voice','四川话报牌')+(navigator.vibrate?toggle('vibrate','触感反馈'):'')+'</div>'+
    '<div class="actions">'+btn('listen',icon('sound')+' 试听')+btn('rules','玩法')+btn('history',icon('history')+' 战绩')+(g.phase!=='end'?btn('auto',auto?'取消托管':'托管'):'')+'</div>'+
    '<p class="note center">'+(room?'好友局的积分保存在房间内，单机积分独立记录。':saved?'这台设备会自动保存当前牌局与积分。':'浏览器未允许存储，关闭后进度会丢失。')+'</p>';
}
function show(which){
  if(which==='result')Chat.hide();
  clearTimeout(timer);
  if(which==='odds'&&g.phase==='end')which='result';
  modal=which;
  const win=g.result?.winner;
  const titles={friends:door&&!room?'好友邀请':'好友房间',leaveAsk:'退出好友房间？',odds:'赔率与进张',rules:'红中麻将玩法',settings:'牌桌设置',history:'我的战绩',review:'第 '+g.round+' 局 · 牌局记录',result:'第 '+g.round+' 局 · '+(win<0?'流局':(win===0?'你':name[win])+'自摸'),kong:'选择要杠的牌',giveup:'放弃自摸？'};
  const panels={friends:friendPanel,leaveAsk:leavePanel,odds:oddsPanel,rules,settings,history:historyPanel,review,result:results,
    kong:()=>'<div class="tilegrid">'+g.options().kongs.map(v=>'<button class="choice actionable" data-do="kong" data-tile="'+v+'">'+tile(v)+tn(v)+'</button>').join('')+'</div>',
    giveup:()=>'<p>你已经可以胡牌，确定要打出'+tn(player().hand[sel])+'，继续等下一次机会吗？</p><div class="actions">'+btn('giveupConfirm','继续出牌')+btn('win','现在胡牌','gold')+'</div>'};
  $('#modal').innerHTML='<div class="mhead">'+(room&&['friends','result'].includes(which)?'<button class="chat-entry" data-do="chat" aria-label="同桌聊天">'+icon('bubble')+'聊天</button>':'')+'<h2>'+titles[which]+'</h2><button class="x" aria-label="关闭" data-do="close">'+icon('close')+'</button></div><div class="content">'+panels[which]()+'</div>';
  $('#modal').setAttribute('aria-label',titles[which]);
  $('#veil').hidden=false;
  root.inert=true;
  fitEntrance();Live.paint();Bubbles.refresh();
}
function close(resume=true){
  if(resume&&room&&!room.game){
    if(modal==='friends')show('leaveAsk');else show('friends');
    return;
  }
  if(resume&&!room&&modal==='friends'){door='';ticket='';roomLink('');}
  modal='';$('#veil').hidden=true;root.inert=false;
  fitEntrance();Live.paint();Bubbles.refresh();
  if(resume)schedule();
}
function animate(el,frames,ms,delay=0){
  if(reduced||!el?.animate)return;
  el.animate(frames,{duration:ms,delay,fill:'backwards',easing:'cubic-bezier(.22,.74,.24,1)'});
}
function deal(){
  document.querySelectorAll('.piece').forEach((el,i)=>animate(el,[{transform:'translateY(46%) scale(.85)',opacity:.05},{transform:'none',opacity:1}],280,23*i));
  document.querySelectorAll('.rack .back').forEach((el,i)=>animate(el,[{opacity:0,transform:'translateY(-55%)'},{opacity:1,transform:'none'}],240,8*i));
}
function splash(target){
  if(reduced)return;
  const r=target.getBoundingClientRect(),c=root.getBoundingClientRect();
  const x=r.x-c.x+r.width/2,y=r.y-c.y+r.height/2;
  const el=document.createElement('i');
  el.className='ripple';el.style.cssText='left:'+x+'px;top:'+y+'px';
  root.appendChild(el);setTimeout(()=>el.remove(),600);
}
function celebrate(){
  if(reduced)return;
  const stage=$('#veil');
  for(let i=0;i<40;i++){
    const el=document.createElement('i'),r=Math.random();
    el.className='star';el.style.left=(4+92*Math.random())+'%';
    el.style.background=['#ffd54a','#ff8363','#81fffc','#fff','#ae9cff'][i%5];
    stage.appendChild(el);
    animate(el,[{transform:'translate(0,-30px) rotate(0)',opacity:.95},{transform:'translate('+Math.round(100*r-50)+'px,100vh) rotate('+(520*r+180)+'deg)',opacity:.2}],1100+1300*r,Math.random()*360);
    setTimeout(()=>el.remove(),2900);
  }
}
function transition(change,origin){
  if(!change())return;
  sel=-1;hinted=false;
  const e=g.event;
  if(g.phase==='end')auto=false;
  draw();
  if(e.kind==='discard'){
    const target=$('.river .last');
    if(target){
      splash(target);
      const from=origin||$('.rack-'+e.i)?.getBoundingClientRect()||$('#self').getBoundingClientRect();
      const to=target.getBoundingClientRect(),x=from.x+from.width/2-to.x-to.width/2,y=from.y+from.height/2-to.y-to.height/2;
      const a=e.i*Math.PI/2,X=x*Math.cos(a)-y*Math.sin(a),Y=x*Math.sin(a)+y*Math.cos(a);
      animate(target,[{transform:'translate('+X+'px,'+Y+'px) scale(1.75)',opacity:.8},{transform:'translateY(-6%) scale(1.09)',offset:.83},{transform:'none'}],190);
    }
    setTimeout(()=>Sound.play('drop'),95);speak(e.tile,e.i);
  }else if(e.kind==='draw'){
    Sound.play('draw');
    const el=e.i===0?$('.piece.new'):$('.rack-'+e.i+' .extra');
    animate(el,[{transform:'translateY(-45%) scale(1.08)',opacity:.1},{transform:'none',opacity:1}],250);
    if(e.i===0&&g.options().win)vibrate([20,50,30]);
  }else if(e.kind==='end'){
    speak(g.result.winner<0?33:g.afterKong?31:g.result.winner===0?30:32,Math.max(0,g.result.winner));
    if(g.result.winner===0){Sound.play('win');celebrate();vibrate([18,55,30]);}
    else Sound.play('peng');
    show('result');return;
  }else if(e.kind!=='ask'){
    const tags={dark:'暗杠',open:'明杠',add:'补杠',peng:'碰'};
    speak(e.kind==='peng'?[28,34,41][g.log.length%3]:e.kind==='dark'?37:g.log.length%2?29:42,e.i);flash(name[e.i]+' '+tags[e.kind]+' '+tn(e.tile));Sound.play(e.kind==='peng'?'peng':'kong');
  }else vibrate(16);
  schedule();
}
function schedule(){
  clearTimeout(timer);
  if(room||modal||document.hidden||g.phase==='end'||(!auto&&(mine()||g.phase==='claim')))return;
  let speed=[1.55,1,.53][pref.speed];
  const typed=g.event.kind;
  const delay=(g.phase==='next'?420:['peng','open','add','dark'].includes(typed)?880:525)*speed;
  timer=setTimeout(()=>{
    if(modal||document.hidden)return;
    if(auto&&g.phase==='claim')transition(()=>g.action(g.options().kongs.length?'kong':'pass'));
    else if(auto&&mine()){
      const o=g.options();
      if(o.win)transition(()=>g.action('win'));
      else if(o.kongs.length)transition(()=>g.action('kong',o.kongs[0]));
      else {
        const p=player(),idx=p.hand.lastIndexOf(MJ.choose(p.hand,p.melds.length,g.unseen()));
        transition(()=>g.discard(idx),$('.piece[data-idx="'+idx+'"]')?.getBoundingClientRect());
      }
    }else transition(()=>g.step());
  },delay);
}
function select(i,suggest=false){
  if(!mine()||auto||i<0)return;
  if(player().hand[i]===27){flash('红中是万能牌，不能打出');return;}
  sel=i;hinted=suggest;
  document.querySelectorAll('.piece').forEach(el=>{
    const yes=Number(el.dataset.idx)===sel;el.classList.toggle('sel',yes);el.setAttribute('aria-pressed',String(yes));
  });
  Sound.play('select');vibrate();rivers();controls();
}
function hint(){
  if(!mine()||auto)return;
  const p=player(),t=MJ.choose(p.hand,p.melds.length,g.unseen());
  select(p.hand.lastIndexOf(t),true);
}
function play(force=false){
  if(!mine()||auto)return;
  if(sel<0){hint();flash('已选建议牌，再点一次出牌');return;}
  if(meWin()&&!force){show('giveup');return;}
  const r=$('.piece.sel')?.getBoundingClientRect();
  vibrate(14);if(room){syncRoom('move',{action:'discard',index:sel},r);return;}transition(()=>g.discard(sel),r);
}
let startTouch=null,ignoreClick=0;
root.addEventListener('pointerdown',ev=>{
  const el=ev.target.closest('.piece');
  startTouch=el&&!el.disabled?{id:+el.dataset.idx,x:ev.clientX,y:ev.clientY}:null;
  if(startTouch)el.setPointerCapture?.(ev.pointerId);
});
root.addEventListener('pointerup',ev=>{
  const d=startTouch;startTouch=null;
  if(!d||!mine()||auto)return;
  if(d.y-ev.clientY>Math.max(28,.58*tw)&&Math.abs(ev.clientX-d.x)<tw){
    ignoreClick=performance.now()+300;
    if(player().hand[d.id]===27){flash('红中不能打出');return;}
    sel=d.id;hinted=false;hand();controls();play();
  }
});
root.addEventListener('pointercancel',()=>startTouch=null);
document.addEventListener('pointerdown',()=>Sound.unlock(),{passive:true});
let demo=0;
document.addEventListener('click',event=>{
  if(performance.now()<ignoreClick)return;
  if(event.target===$('#veil')){close();return;}
  const el=event.target.closest('button[data-do]');
  if(!el||el.disabled)return;
  const {do:k,idx,tile:t,val}=el.dataset;
  Sound.unlock();
  if(k==='chat'){Chat.open();return}
  if(k==='listen'){
    const example=[18,28,29,30,13,31,35][demo++%7];
    Sound.silence();Sound.play(example===28?'peng':example===29?'kong':'drop');
    if(pref.sound&&pref.voice)speak(example);
    else if(!pref.sound)giveMessage('开启游戏声音后即可试听');
    return
  }
  if(netAction(k))return;
  if(k==='pick'){
    if(sel===+idx)play();else select(+idx);
    return;
  }
  if(k==='voice'||k==='sound'||k==='vibrate'){
    pref[k]=!pref[k];if(k==='sound')Sound.enable(pref.sound);
    if(k==='voice'){Sound.voice(pref.voice);if(pref.voice){if(!pref.sound){pref.sound=true;Sound.enable(true)}speak(30)}}
    if(k==='vibrate')vibrate(20);
    soundIcon();save();if(modal)show('settings');return;
  }
  if(k==='speed'||k==='level'){
    pref[k]=+val;g.level=pref.level;Sound.play('select');save();show('settings');return;
  }
  if(['settings','rules','history','review','odds','result'].includes(k)){Sound.play('draw');show(k);return;}
  if(k==='close'){close();return;}
  if(k==='auto'){auto=!auto;close(false);draw();schedule();return;}
  if(k==='next'&&g.phase==='end'){
    close(false);g.start();sel=-1;hinted=false;auto=false;
    draw();deal();Sound.play('deal');speak(g.round%2===0?40:35);schedule();return;
  }
  if(k==='giveupConfirm'){close(false);play(true);return;}
  if(modal&&['kong','win'].includes(k))close(false);
  if(!input()||auto)return;
  if(k==='hint'){hint();return;}
  if(k==='play'){play();return;}
  if(k==='kong'&&t==null&&g.options().kongs.length>1){show('kong');return;}
  if(room&&['win','kong','peng','pass'].includes(k)){syncRoom('move',{action:k,tile:t==null?g.options().kongs[0]:+t});return;}
  if(['win','kong','peng','pass'].includes(k))transition(()=>g.action(k,t==null?g.options().kongs[0]:+t));
});
document.addEventListener('keydown',e=>{
  if(Chat.visible()){if(e.key==='Escape')Chat.hide();return}
  if(e.key==='Escape'){
    if(modal)close();else{sel=-1;hinted=false;hand();controls();rivers();}
    return;
  }
  if(modal||!mine()||auto)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();const p=player();let i=sel;
    for(let j=0;j<p.hand.length;j++){
      i=(i+(e.key==='ArrowLeft'?-1:1)+p.hand.length)%p.hand.length;
      if(p.hand[i]!==27){select(i);break;}
    }
  }else if(e.key==='Enter'&&sel!==-1&&!e.target.closest('button')){Sound.unlock();play();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);clearTimeout(fetchTimer);Sound.silence()}else if(room)planPoll(0);else schedule();});
for(let i=1;i<=28;i++){
  const b=document.createElement('i');
  b.style.cssText='left:'+((i*43.25)%100)+'%;--d:'+(i%6+1)+'rem;--s:'+(14+i%9*2)+'s;--delay:-'+(i*19%28)+'s';
  $('#scene').appendChild(b);
}
aura();layout();
new ResizeObserver(()=>{if(root.clientWidth!==w||root.clientHeight!==h)layout()}).observe(root);
save();
if(!offline&&/^#(?:room=[0-9a-f]{32}|friends)$/.test(location.hash))enterLink();
else if(g.phase==='end')show('result');else{deal();schedule();}
Sound.preload();
})();
