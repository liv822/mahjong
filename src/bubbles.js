// Kept outside the redrawable seats and friends grid, so a move cannot interrupt a tap.
const Bubbles=(()=>{
  const layer=document.createElement('div'),items=new Map();
  layer.id='seatBubbles';layer.setAttribute('aria-live','polite');
  document.body.append(layer);
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const overlap=(a,b,p=0)=>Math.max(0,Math.min(a.right,b.right+p)-Math.max(a.left,b.left-p))*
    Math.max(0,Math.min(a.bottom,b.bottom+p)-Math.max(a.top,b.top-p));
  const bounds=()=>root.getBoundingClientRect();
  const rects=s=>Array.from(document.querySelectorAll(s),n=>n.getBoundingClientRect()).filter(r=>r.width&&r.height);
  let active=0;
  function anchor(m){
    if(!room||!Number.isInteger(m.seat)||m.seat===room.me||!room.seats[m.seat]||Chat.visible())return;
    if(room.seats[m.seat].nick!==m.nick)return;
    // The lobby is in server seat order. In play, the local player is always at the bottom.
    const seat=(m.seat-room.me+4)%4;
    const el=modal?$('#modal .friends-grid')?.children[m.seat]?.querySelector('.avatar')
      :room.game&&$('.seat-'+seat+' .avatar');
    if(!el)return;
    const r=el.getBoundingClientRect(), clip=el.closest('.content')?.getBoundingClientRect()||bounds();
    if(!r.width||overlap(r,clip)<r.width*r.height*.55)return;
    return {r,seat};
  }
  function remove(o){
    clearTimeout(o.timer);o.el.remove();
    if(items.get(o.m.seat)===o)items.delete(o.m.seat);
    if(!items.size)$('#modal .room-top')?.classList.remove('under-note');
    if(o.cover)o.cover.classList.remove('under-note');
  }
  function clear(){
    for(const o of items.values())remove(o);
    active=0;
  }
  function expire(o){
    clearTimeout(o.timer);
    o.el.classList.remove('closing');
    if(o.m.id===active)return;
    o.timer=setTimeout(()=>{
      o.el.classList.add('closing');
      o.timer=setTimeout(()=>remove(o),210);
    },Math.max(1250,o.until-Date.now()));
  }
  function playing(id){
    active=id||0;
    for(const o of items.values()){
      if(!o.m.duration)continue;
      const on=active===o.m.id;
      if(o.el.classList.contains('speaking')===on)continue;
      o.el.classList.toggle('speaking',on);
      o.el.setAttribute('aria-pressed',String(on));
      o.el.setAttribute('aria-label',(on?'停止播放':'播放')+o.m.nick+'的语音，'+Math.ceil(o.m.duration)+' 秒');
      expire(o);
    }
  }
  function refresh(){
    if(!items.size)return;
    if(!room||Chat.visible()){clear();return}
    const heading=$('#modal .room-top');
    const area=bounds(),lobby=!!modal,occupied=[];
    const buttons=rects(lobby?'#modal button,.qrbox':'header button,#actions,#hand,#self,#status');
    const others=rects(lobby?'.friends-grid .avatar':'#opponents .avatar');
    const soft=lobby?[]:rects('.seat.side .who,.rack,.river,#compass');
    const cell=lobby?$('#modal .mate')?.getBoundingClientRect().width:0;
    const pad=7,gap=10;
    for(const o of items.values()){
      o.cover?.classList.remove('under-note');o.cover=null;
      const {el,m}=o,a=anchor(m);
      el.hidden=!a;
      if(!a)continue;
      const {r,seat}=a,x=r.left+r.width/2,y=r.top+r.height/2;
      let limit=Math.min(176,area.width*.44);
      if(lobby&&items.size>1&&cell)limit=Math.min(limit,Math.max(69,cell-2));
      else if(!lobby&&seat!==2&&items.size>1)limit=Math.min(limit,Math.max(78,area.width/2-Math.min(r.right-area.left,area.right-r.left)-gap-4));
      el.style.maxWidth=Math.floor(limit)+'px';
      el.classList.toggle('narrow',limit<103);
      const w=el.offsetWidth,h=el.offsetHeight;
      // For each possible tail direction, slide along the edge while keeping the tip on its speaker.
      const order=lobby?'btlr':seat===2?(portrait?'lrbt':'rlbt'):seat===3?'lbrt':'rblt';
      let best;
      for(const edge of order){
        const side=edge==='l'||edge==='r';
        for(const align of [.5,.18,.82]){
          const left=side?(edge==='l'?r.right+gap:r.left-gap-w):clamp(x-align*w,area.left+pad,area.right-pad-w);
          const top=side?clamp(y-align*h,area.top+pad,area.bottom-pad-h):(edge==='b'?r.top-gap-h:r.bottom+gap);
          const box={left,top,right:left+w,bottom:top+h};
          if(box.left<area.left+pad-1||box.right>area.right-pad+1||box.top<area.top+pad-1||box.bottom>area.bottom-pad+1)continue;
          if(buttons.some(b=>overlap(box,b,3)))continue;
          let cost=order.indexOf(edge)*24+Math.abs(align-.5)*18;
          for(const b of occupied)cost+=overlap(box,b,5)*25;
          for(const b of others)cost+=overlap(box,b,4)*10;
          for(const b of soft)cost+=overlap(box,b,2)*.15;
          if(!best||cost<best.cost)best={box,cost,edge,tip:side?clamp(y-top,14,h-14):clamp(x-left,14,w-14)};
        }
      }
      if(!best){el.hidden=true;continue}
      const {box,edge,tip}=best;
      el.style.left=box.left+'px';el.style.top=box.top+'px';
      el.dataset.tail=edge;el.style.setProperty('--tip',tip+'px');
      if(!lobby&&seat===2){
        const label=$('.seat-2 .who');
        if(label&&overlap(box,label.getBoundingClientRect(),3)){
          label.classList.add('under-note');o.cover=label;
        }
      }
      occupied.push(box);
    }
    if(heading){
      const rect=heading.getBoundingClientRect();
      heading.classList.toggle('under-note',occupied.some(b=>overlap(b,rect,2)));
    }
  }
  function push(m){
    if(!anchor(m))return false;
    const old=items.get(m.seat);
    if(old)remove(old);
    const el=document.createElement('button');
    el.type='button';el.className='seat-note';
    if(m.duration){
      el.classList.add('voice-note');
      el.setAttribute('aria-pressed','false');
      el.setAttribute('aria-label','播放'+m.nick+'的语音，'+Math.ceil(m.duration)+' 秒');
      el.innerHTML='<span class="voice-key"></span><span class="voice-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><b></b>';
      el.lastChild.textContent=Math.ceil(m.duration)+'″';
      el.onclick=()=>Chat.listen(m.id);
    }else{
      el.classList.add('text-note');
      const label=document.createElement('span');
      label.dir='auto';label.textContent=m.text.replace(/\s+/g,' ').trim();
      el.setAttribute('aria-label',m.nick+'说，'+label.textContent+'，打开同桌聊天');
      el.append(label);
      el.onclick=()=>{clear();Chat.open()};
    }
    const o={el,m,until:Date.now()+4200};
    layer.append(el);items.set(m.seat,o);
    refresh();
    if(el.hidden){remove(o);return false}
    expire(o);return true;
  }
  // The friends panel can scroll independently on a landscape phone.
  document.addEventListener('scroll',e=>{if(items.size&&e.target?.matches?.('#modal .content'))refresh()},true);
  $('#modal').addEventListener('animationend',e=>{if(e.target.id==='modal')refresh()});
  return {push,refresh,clear,playing};
})();
