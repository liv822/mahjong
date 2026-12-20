// Rooms are isolated by their unlisted random invitation, seats by separate per-device tokens.
// Only the server shuffles, applies legal moves and awards points.
const TTL=21600000, SEATS=[0,1,2,3];
const keyPattern = /^[a-f0-9]{32}$/;
const id32=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
function err(status,message){throw Object.assign(new Error(message),{status});}
function json(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'}});}
function nickname(n,i){
  if(n==null||n==='')return ['小熊','桃桃','旺仔','团子'][i];
  if(typeof n!=='string'||!(/^[\u4e00-\u9fffA-Za-z0-9]{1,6}$/).test(n))err(400,'昵称可用 1 至 6 个汉字、字母或数字');
  return n;
}
class LiveTable extends Table {
  options(){
    return this.phase==='claim'?this.claims(this.claimSeat):super.options();
  }
  afterDiscard(){
    this.claimSeat=-1;
    if(!this.wall.length)return this.finish(-1);
    for(const i of SEATS){
      const opt=this.claims(i);
      if(opt.peng||opt.kongs.length){
        this.phase='claim';this.claimSeat=i;this.event={kind:'ask',i,tile:this.last.tile};return true;
      }
    }
    return this.draw((this.last.i+1)%4);
  }
  play(i,action,tile,index){
    if(i!==actor(this))return false;
    const o=this.options();
    if(this.phase==='claim'){
      if(action==='pass')return this.draw((this.last.i+1)%4);
      if(action==='peng'&&o.peng)return this.take(i,'peng');
      if(action==='kong'&&o.kongs.includes(tile))return this.take(i,'open');
    }else if(this.phase==='act'){
      if(action==='discard')return this.discard(index);
      if(action==='win'||action==='kong')return this.action(action,tile);
    }
    return false;
  }
  bot(){
    if(this.phase==='next')return this.afterDiscard();
    const i=actor(this),o=this.options(),p=this.players[i];
    if(this.phase==='claim'){
      if(o.kongs.length)return this.take(i,'open');
      if(o.peng){
        const h=p.hand.slice(),t=this.last.tile;
        h.splice(h.indexOf(t),1);h.splice(h.indexOf(t),1);
        const n=p.melds.length,d=MJ.choose(h,n+1,this.unseen(i));
        if(d>=0){
          h.splice(h.indexOf(d),1);
          const before=MJ.shanten(p.hand,n),after=MJ.shanten(h,n+1);
          if(after<before||(before>0&&after===before&&Math.random()<.35))return this.take(i,'peng');
        }
      }
      return this.play(i,'pass');
    }
    if(o.win)return this.action('win');
    if(o.kongs.length)return this.action('kong',o.kongs[0]);
    const tile=MJ.choose(p.hand,p.melds.length,this.unseen(i));
    return this.discard(p.hand.lastIndexOf(tile));
  }
}
function actor(g){
  return g?.phase==='act'?g.turn:g?.phase==='claim'?g.claimSeat:-1;
}
function nextDue(s,now){
  const g=s.game;
  if(!g||g.phase==='end')return 0;
  if(g.phase==='next')return now+480;
  const p=s.seats[actor(g)];
  if(!p||p.auto)return now+750;
  return now+(g.phase==='claim'?15000:45000);
}
function snapshot(room,rev,s,me,now,latest=0,voiceSeats=[]){
  const {seats,host,due,game:g}=s;
  const info={room,rev,me,host,seats:seats.map(p=>p?{nick:p.nick,auto:p.auto}:null),now,due,latest,voiceSeats,game:null};
  if(!g)return info;
  const players=g.players.map((p,i)=>i===me||g.result?.winner===i?p:{...p,hand:p.hand.map(()=>-1)});
  info.game={...g,players,wall:g.wall.map(()=>-1)};
  return info;
}
function stamp(s,now){
  s.due=nextDue(s,now);
  s.when=now;
}

// A chat row has its own revision (the last message id). Audio never needs
// to cross the database boundary on a poll or a request for message headers.
const MAX_MESSAGES=60, MAX_VOICES=8, MAX_BODY=82048;
function chatInput(data){
  const {text,audio}=data;
  if((text===undefined)===(audio===undefined))err(400,'请发送文字或语音');
  if(text!==undefined){
    if(typeof text!=='string'||!text.replace(/[\s\p{Cf}]/gu,'')||[...text.trim()].length>80||
       /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text))
      err(400,'请输入 1 至 80 个字符');
    return {text:text.trim()};
  }
  // Headerless IMA ADPCM has two 12 kHz samples per byte. Reject alternate
  // encodings and derive the playback length ourselves.
  if(typeof audio!=='string'||audio.length<4000||audio.length>80000||audio.length%4)
    err(400,'语音需为 0.5 至 10 秒');
  let raw;
  try{raw=atob(audio)}catch{err(400,'语音格式错误')}
  if(raw.length<3000||raw.length>60000||btoa(raw)!==audio)err(400,'语音格式错误');
  return {duration:raw.length/6000};
}
function chatView(messages,latest,joined,since){
  return json({messages:messages.filter(m=>m.id>since&&m.rev>=joined)
    .map(({rev,...m})=>m),latest});
}
async function chatRequest(db,data,row,me,seat,now){
  const {op,room,since=0,id}=data;
  // Admission is based on the committed game revision, not a client clock.
  // Leaving and joining again creates a new admission even in the same seat.
  const joined=seat.joined||1, messages=JSON.parse(row.messages||'[]');
  if(op==='clip'){
    if(!messages.some(m=>m.id===id&&m.rev>=joined&&m.duration)||!row.clip)
      err(404,'语音已过期或不可见');
    return json({audio:row.clip});
  }
  if(!Number.isSafeInteger(since)||since<0)err(400,'消息序号无效');
  if(op==='messages')return chatView(messages,row.latest,joined,since);
  const part=chatInput(data);
  for(const m of messages){
    if(m.seat!==me||m.rev<joined)continue;
    if(now-m.at<700||(part.duration&&m.duration&&now-m.at<1500))err(429,'发送太快，请稍等一下');
  }
  const next=row.latest+1;
  messages.push({id:next,seat:me,nick:seat.nick,at:now,rev:row.rev,...part});
  // json_patch merges the voice map. A null entry removes evicted audio
  // atomically with its header, so old recordings cannot be fetched by id.
  const voice={};
  if(part.duration)voice[next]=data.audio;
  let clips=0;
  for(let i=messages.length-1;i>=0;i--){
    const m=messages[i];
    if(m.duration&&++clips>MAX_VOICES){voice[m.id]=null;messages.splice(i,1);}
  }
  while(messages.length>MAX_MESSAGES){
    const old=messages.shift();
    if(old.duration)voice[old.id]=null;
  }
  // Check membership and chat version in the same SQL statement. A change
  // to either row retries from a fresh read without touching the game clock.
  const put=await db.prepare(`INSERT INTO rooms(id,rev,state,expires)
    SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM rooms WHERE id=? AND rev=? AND expires>?)
    ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,expires=excluded.expires,
      state=json_patch(rooms.state,excluded.state) WHERE rooms.rev=?`)
    .bind('chat:'+room,next,JSON.stringify({messages,voice}),row.expires,room,row.rev,now,row.latest).run();
  return put.meta.changes?chatView(messages,next,joined,since):null;
}
// Voice sessions are ephemeral. No room token is persisted in the voice
// row. A private generation tag prevents delayed packets or signals from
// following a seat to a later session, including a reused client sid.
const MIC_TTL=18000, MIC_REFRESH=4000, FRAME_TTL=2000;
const bid=v=>typeof v==='string'&&keyPattern.test(v);
const box=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const liveMic=(p,s,now)=>!!p&&!!s&&p.joined===(s.joined||1)&&p.seen+MIC_TTL>now;
const voiceKey=room=>'voice:'+room;
const relayKey=(room,i)=>'relay:'+room+':'+i;
const relayKeys=room=>SEATS.map(i=>relayKey(room,i));
async function expireMics(db,room,now){
  await db.prepare(`DELETE FROM rooms WHERE id IN (?,?,?,?,?)
    AND NOT EXISTS (SELECT 1 FROM rooms WHERE id=? AND expires>?)`)
    .bind(voiceKey(room),...relayKeys(room),room,now).run();
}
const pack64=(v,min,max)=>{
  if(typeof v!=='string'||v.length<min||v.length>max||v.length%4)return null;
  try{const raw=atob(v);if(btoa(raw)===v)return raw}catch{}
  return null;
};
async function validatePub(pub){
  const raw=pack64(pub,88,88);
  if(raw?.length!==65||raw.charCodeAt(0)!==4)err(400,'语音公钥格式错误');
  try{
    await crypto.subtle.importKey('raw',Uint8Array.from(raw,c=>c.charCodeAt(0)),
      {name:'ECDH',namedCurve:'P-256'},false,[]);
  }catch{err(400,'语音公钥无效')}
}
function seatMap(v,me){
  if(!box(v)||Object.keys(v).some(k=>!/^[0-3]$/.test(k)||+k===me))err(400,'语音目标无效');
  return Object.entries(v);
}
function cleanSignal(sig){
  if(!box(sig)||!bid(sig.to)||!bid(sig.id)||!['offer','answer'].includes(sig.type)||
    typeof sig.sdp!=='string'||!sig.sdp.length||sig.sdp.length>16000||
    !Array.isArray(sig.ice)||sig.ice.length>32)err(400,'语音协商数据无效');
  const ice=sig.ice.map(c=>{
    if(!box(c)||typeof c.candidate!=='string'||c.candidate.length>1024||
      (c.sdpMid!=null&&(typeof c.sdpMid!=='string'||c.sdpMid.length>64))||
      (c.sdpMLineIndex!=null&&(!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex<0||c.sdpMLineIndex>65535)))
      err(400,'语音候选地址无效');
    return {candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null};
  });
  return {to:sig.to,id:sig.id,type:sig.type,sdp:sig.sdp,ice};
}
function dropMic(v,i){
  v.members[i]=null;
  v.signals[i]={};
  for(const j of SEATS){
    delete v.signals[j][i];
    if(v.members[j])delete v.members[j].fallback[i];
  }
}
function peerList(v,me,known){
  const peers=[];
  for(const seat of SEATS){
    const p=v.members[seat];
    if(!p)continue;
    const event=v.signals[seat][me];
    const relay=p.fallback[me]===v.members[me].epoch;
    const peer={seat,sid:p.sid,pub:p.pub,muted:p.muted,relay};
    if(event?.to===v.members[me].sid&&known?.[seat]!==event.id+'/'+event.ice.length)peer.signal=event;
    peers.push(peer);
  }
  return {peers};
}
async function saveMics(db,room,row,v,old){
  const key=voiceKey(room);
  const active=v.members.filter(Boolean);
  let write;
  if(!active.length){
    write=await db.prepare('DELETE FROM rooms WHERE id=? AND rev=?').bind(key,row.vrev).run();
  }else{
    const expires=Math.min(row.expires,Math.max(...active.map(p=>p.seen))+MIC_TTL);
    // Random initial revision prevents a stale writer resurrecting an old
    // session when the last member leaves and the voice row is recreated.
    const rev=row.vrev?row.vrev+1:parseInt(id32().slice(0,12),16)+1;
    write=await db.prepare(`INSERT INTO rooms(id,rev,state,expires)
      SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM rooms WHERE id=? AND rev=?)
      AND coalesce((SELECT rev FROM rooms WHERE id=?),0)=?
      ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,state=excluded.state,expires=excluded.expires`)
      .bind(key,rev,JSON.stringify(v),expires,room,row.rev,key,row.vrev||0).run();
  }
  if(!write.meta.changes)return false;
  for(const i of SEATS){
    const p=old[i],current=v.members[i];
    if(!p)continue;
    const gone=p.epoch!==current?.epoch;
    if(gone||(!p.muted&&current.muted)){
      await db.prepare("DELETE FROM rooms WHERE id=? AND json_extract(state,'$.epoch')=?")
        .bind(relayKey(room,i),p.epoch).run();
    }
    if(gone){
      const path='$.boxes['+i+']';
      await db.prepare(`UPDATE rooms SET state=json_set(state,?,null)
        WHERE id IN (?,?,?,?) AND json_extract(state,?)=?`)
        .bind(path,...relayKeys(room),path+'.epoch',p.epoch).run();
    }
  }
  return true;
}
async function micRequest(db,room,data,now){
  const mode=data?.mode||(!data?'cleanup':null);
  if(data&&(!['join','sync','leave'].includes(mode)||!bid(data.sid)||data.sid===data.token||
      data.sid===room||(data.muted!==undefined&&typeof data.muted!=='boolean')))err(400,'语音会话参数无效');
  let checked=false;
  for(let tries=0;tries<6;tries++){
    const row=await db.prepare(`SELECT r.rev,r.expires,json_extract(r.state,'$.seats') AS seats,
      v.rev AS vrev,v.state AS voice FROM rooms r LEFT JOIN rooms v ON v.id='voice:'||r.id WHERE r.id=?`)
      .bind(room).first();
    if(!row||row.expires<=now){
      if(row)await expireMics(db,room,now);
      if(!data)return;
      err(404,'房间已解散或过期');
    }
    const seats=JSON.parse(row.seats);
    const me=data?seats.findIndex(p=>p?.token===data.token):-1;
    if(data&&me<0)err(403,'请先通过邀请链接入座');
    const v=row.voice?JSON.parse(row.voice):{members:SEATS.map(()=>null),signals:SEATS.map(()=>({}))};
    const old=v.members.map(p=>p&&{epoch:p.epoch,muted:p.muted});
    for(const i of SEATS)if(v.members[i]&&!liveMic(v.members[i],seats[i],now))dropMic(v,i);
    let p=v.members[me];
    const valid=mode==='join'||mode==='cleanup'||p?.sid===data.sid;
    if(valid&&mode==='leave')dropMic(v,me);
    if(valid&&(mode==='join'||mode==='sync')){
      if(mode==='join'){
        if(!checked){await validatePub(data.pub);checked=true;}
        if(v.members.some((q,i)=>i!==me&&q?.sid===data.sid))err(409,'请重新开启语音');
        if(p?.sid!==data.sid||p.pub!==data.pub){
          dropMic(v,me);
          p=v.members[me]={sid:data.sid,pub:data.pub,joined:seats[me].joined||1,
            epoch:id32(),muted:false,seen:now,fallback:{}};
        }
      }
      const before=JSON.stringify([p.muted,p.fallback,v.signals[me]]);
      if(data.muted!==undefined)p.muted=data.muted;
      if(data.fallback!==undefined){
        if(!Array.isArray(data.fallback)||data.fallback.length>3||
          data.fallback.some(i=>i===me||!SEATS.includes(i)))err(400,'备用通道座位无效');
        p.fallback={};
        for(const i of data.fallback)if(v.members[i])p.fallback[i]=v.members[i].epoch;
      }
      if(data.signals!==undefined){
        for(const [to,input] of seatMap(data.signals,me)){
          const signal=cleanSignal(input);
          if(v.members[to]?.sid===signal.to)v.signals[me][to]=signal;
        }
      }
      if(now-p.seen>=MIC_REFRESH||before!==JSON.stringify([p.muted,p.fallback,v.signals[me]]))
        p.seen=Math.max(now,p.seen);
    }
    if((row.voice||v.members.some(Boolean))&&row.voice!==JSON.stringify(v)){
      if(!await saveMics(db,room,row,v,old))continue;
    }
    if(!data)return;
    if(!valid)err(409,'语音会话已失效，请重新开麦');
    return json(mode==='leave'?{left:true}:peerList(v,me,data.known));
  }
  if(data)err(429,'语音正在同步，请稍后重试');
}

// Each talker owns one bounded, short-lived row. The read projects only
// this recipient's box. The server never decodes the encrypted payload.
async function relayRequest(db,room,data,now){
  const {sid,seq,packets,since={}}=data;
  const sending=packets!==undefined||seq!==undefined;
  if(!bid(sid)||!box(since)||Object.entries(since).some(([k,n])=>
     !/^[0-3]$/.test(k)||!Number.isSafeInteger(n)||n<0))err(400,'语音序号无效');
  if(sending&&(!Number.isSafeInteger(seq)||seq<1||!box(packets)||
    (data.first!==undefined&&(!Number.isSafeInteger(data.first)||data.first<1||data.first>seq))))
    err(400,'语音数据无效');
  const own=sending?`,(SELECT x.state FROM rooms x WHERE x.id='relay:'||r.id||':'||r.me) AS sent`:'';
  const sources=SEATS.map(i=>"(x.id='relay:'||r.id||':"+i+"' AND x.rev>?)").join(' OR ');
  const query=db.prepare(`WITH auth AS (
    SELECT g.id,g.rev,g.expires,json_extract(g.state,'$.seats') AS seats,
      (SELECT key FROM json_each(g.state,'$.seats') WHERE json_extract(value,'$.token')=?) AS me,
      v.rev AS vrev,json_extract(v.state,'$.members') AS members
    FROM rooms g LEFT JOIN rooms v ON v.id='voice:'||g.id WHERE g.id=?
  ) SELECT r.*,(SELECT json_group_array(json_object(
      'seat',cast(substr(x.id,-1) AS INTEGER),'epoch',json_extract(x.state,'$.epoch'),
      'box',json_extract(x.state,'$.boxes['||r.me||']')))
    FROM rooms x WHERE x.expires>? AND x.id!='relay:'||r.id||':'||r.me
      AND (${sources})) AS inbox${own} FROM auth r`);
  for(let tries=0;tries<5;tries++){
    const row=await query.bind(data.token,room,now,...SEATS.map(i=>since[i]||0)).first();
    if(!row||row.expires<=now){
      if(row)await expireMics(db,room,now);
      err(404,'房间已解散或过期');
    }
    const {me}=row;
    if(me==null)err(403,'请先通过邀请链接入座');
    const seats=JSON.parse(row.seats);
    const members=JSON.parse(row.members||'[]');
    if(members.some((p,i)=>p&&!liveMic(p,seats[i],now))){
      await micRequest(db,room,null,now);
      continue;
    }
    const self=members[me];
    if(self?.sid!==sid)err(409,'语音会话已失效，请重新开麦');
    if(sending){
      if(self.muted)err(403,'静音时不可发送语音');
      const prior=row.sent&&JSON.parse(row.sent);
      const reuse=prior?.epoch===self.epoch;
      const boxes=reuse?prior.boxes:SEATS.map(()=>null);
      // Independent uploads can arrive out of order. Keep only unfilled
      // positions in the most recent eight frames, never played duplicates.
      const last=reuse?prior.seq:0, peak=Math.max(last,seq);
      const first=Math.max(reuse?prior.first||1:1,data.first||1);
      const floor=Math.max(peak-7,first);
      const gaps={},accepted=new Set();
      if(reuse)for(const [n,at] of Object.entries(prior.gaps||{})){
        if(+n>=floor&&at+900>now)gaps[n]=at;
      }
      if(last||data.first){
        for(let n=Math.max(floor,last+1);n<seq;n++)gaps[n]=now;
      }
      for(const i of SEATS){
        if(!boxes[i])continue;
        if(boxes[i].epoch!==members[i]?.epoch){boxes[i]=null;continue;}
        boxes[i].frames=boxes[i].frames.filter(f=>f.seq>=first&&f.at+FRAME_TTL>now);
      }
      for(const [to,packet] of seatMap(packets,me)){
        if(!box(packet)||!bid(packet.to)||!pack64(packet.body,40,8000))err(400,'语音数据无效');
        const {previous=[]}=packet;
        if(!Array.isArray(previous)||previous.length>2)err(400,'语音数据无效');
        let cursor=Math.max(0,seq-3);
        for(const f of previous){
          if(!box(f)||!Number.isSafeInteger(f.seq)||f.seq<=cursor||f.seq>=seq||
            !pack64(f.body,40,8000))err(400,'语音数据无效');
          cursor=f.seq;
        }
        if(packet.to!==members[to]?.sid)continue;
        const target=boxes[to]??={epoch:members[to].epoch,frames:[]};
        for(const f of [...previous,{seq,body:packet.body}]){
          if(f.seq<floor||(f.seq<=last&&gaps[f.seq]===undefined))continue;
          target.frames.push({seq:f.seq,at:Math.min(gaps[f.seq]??now,now),body:f.body});
          accepted.add(f.seq);
        }
        target.frames.sort((a,b)=>a.seq-b.seq);
        if(target.frames.length>8)target.frames.splice(0,target.frames.length-8);
      }
      if(accepted.size){
        for(const n of accepted)delete gaps[n];
        // Filling a hole leaves the high-water mark unchanged. A separate
        // write number makes concurrent updates retry without losing a frame.
        const version=(prior?.version||0)+1;
        const state={epoch:self.epoch,seq:peak,first,version,gaps,boxes};
        const put=await db.prepare(`INSERT INTO rooms(id,rev,state,expires)
          SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND rev=?)
          AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND rev=?)
          AND coalesce((SELECT CASE WHEN coalesce(json_extract(state,'$.version'),0)=?
            THEN rev ELSE -1 END FROM rooms WHERE id=?),0)=?
          ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,state=excluded.state,expires=excluded.expires`)
          .bind(relayKey(room,me),peak,JSON.stringify(state),
            Math.min(row.expires,now+FRAME_TTL),room,row.rev,voiceKey(room),row.vrev,
            version-1,relayKey(room,me),prior?.seq||0).run();
        if(!put.meta.changes)continue;
      }
    }
    const frames=[];
    for(const item of JSON.parse(row.inbox)){
      const {seat,epoch,box}=item, sender=members[seat];
      if(!sender||sender.muted||sender.epoch!==epoch||box?.epoch!==self.epoch)continue;
      for(const f of box.frames){
        if(f.at+FRAME_TTL>now&&f.seq>(since[seat]||0))
          frames.push({seat,sid:sender.sid,seq:f.seq,body:f.body});
      }
    }
    frames.sort((a,b)=>a.seq-b.seq||a.seat-b.seat);
    return json({frames});
  }
  err(429,'语音正在同步，请稍后重试');
}

async function run(request,db){
  if(request.method!=='POST')err(405,'需要 POST 请求');
  if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))err(415,'需要 JSON 请求');
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin)err(403,'请在原网页内打开游戏');
  if(Number(request.headers.get('content-length'))>MAX_BODY)err(413,'请求过长');
  const body=await request.text();
  if(body.length>MAX_BODY||(body.length>MAX_BODY/3&&new TextEncoder().encode(body).length>MAX_BODY))err(413,'请求过长');
  let data;try{data=JSON.parse(body)}catch{err(400,'请求格式错误')}
  const {op,token,room,nick,rev,action,index,tile}=data||{};
  if(body.length>2048&&op!=='voice'&&op!=='relay'&&(op!=='chat'||typeof data.audio!=='string'))err(413,'请求过长');
  const now=Date.now();
  if(typeof token!=='string'||!keyPattern.test(token))err(400,'无效的座位凭据');
  if(op==='create'){
    const id=id32();
    const s={host:0,when:now,due:0,seats:[{token,nick:nickname(nick,0),auto:false},null,null,null],game:null};
    // An active room may have outlived the expiry saved at its last message.
    await db.prepare(`DELETE FROM rooms WHERE expires<=? AND (id NOT LIKE 'chat:%'
      OR NOT EXISTS(SELECT 1 FROM rooms AS parent WHERE parent.id=substr(rooms.id,6) AND parent.expires>?))`)
      .bind(now,now).run();
    await db.prepare('INSERT INTO rooms(id,rev,state,expires) VALUES(?,?,?,?)').bind(id,1,JSON.stringify(s),now+TTL).run();
    return json(snapshot(id,1,s,0,now));
  }
  if(typeof room!=='string'||!keyPattern.test(room))err(400,'邀请链接无效');
  if(op==='voice')return micRequest(db,room,data,now);
  if(op==='relay')return relayRequest(db,room,data,now);
  const chat=op==='messages'||op==='clip'||op==='chat';
  if(op==='clip'&&(!Number.isSafeInteger(data.id)||data.id<1))err(400,'语音序号无效');
  const fields=chat?",json_extract(c.state,'$.messages') AS messages":'';
  const clip=op==='clip'?",json_extract(c.state,?) AS clip":'';
  const query=db.prepare(`SELECT r.rev,r.state,r.expires,coalesce(c.rev,0) AS latest${fields}${clip},
    json_extract(v.state,'$.members') AS members
    FROM rooms AS r LEFT JOIN rooms AS c ON c.id='chat:'||r.id
    LEFT JOIN rooms AS v ON v.id='voice:'||r.id WHERE r.id=?`);
  const params=op==='clip'?['$.voice."'+data.id+'"',room]:[room];
  for(let tries=0;tries<4;tries++){
    const row=await query.bind(...params).first();
    if(!row||row.expires<=now)err(404,'房间已解散或过期');
    const s=JSON.parse(row.state);
    if(s.game)s.game=Object.assign(new LiveTable(),s.game);
    let me=s.seats.findIndex(p=>p&&p.token===token);
    const mics=JSON.parse(row.members||'[]'),voiceSeats=[];
    let prune=false;
    for(const seat of SEATS){
      const p=mics[seat];
      if(!p)continue;
      if(liveMic(p,s.seats[seat],now))voiceSeats.push({seat,muted:p.muted});
      else prune=true;
    }
    if(prune&&me>=0)await micRequest(db,room,null,now);
    const g=s.game,playing=!!g&&g.phase!=='end';
    let changed=false;
    if(op==='join'){
      if(me!==-1)return json(snapshot(room,row.rev,s,me,now,row.latest,voiceSeats));
      if(playing)err(409,'牌局进行中，请在本局结束后加入');
      me=s.seats.indexOf(null);
      if(me<0)err(409,'房间已满，最多四人');
      const label=nickname(nick,me);
      s.seats[me]={token,nick:label,auto:false,joined:row.rev+1};
      changed=true;
    }else if(me<0)err(403,'请先通过邀请链接入座');
    else if(chat){
      const result=await chatRequest(db,data,row,me,s.seats[me],now);
      if(result)return result;
      continue;
    }else if(op==='leave'){
      s.seats[me]=null;
      if(!s.seats.some(Boolean)){
        const d=await db.prepare(`DELETE FROM rooms WHERE id IN (?,?,?,?,?,?,?)
          AND EXISTS (SELECT 1 FROM rooms WHERE id=? AND rev=?)`)
          .bind(room,'chat:'+room,voiceKey(room),...relayKeys(room),room,row.rev).run();
        if(!d.meta.changes)continue;
        return json({left:true});
      }
      if(s.host===me)s.host=s.seats.findIndex(Boolean);
      if(actor(g)===me)s.due=now+600;
      changed=true;
    }else if(op==='start'){
      if(s.host!==me)err(403,'请等待房主开局');
      if(playing||(rev!=null&&row.rev!==rev))err(409,'牌局状态已更新');
      if(s.seats.filter(Boolean).length<2)err(409,'至少需要两人入座');
      if(!g)s.game=new LiveTable();
      s.game.start();s.game.claimSeat=-1;
      s.seats.forEach(p=>{if(p)p.auto=false});
      stamp(s,now);changed=true;
    }else if(op==='auto'){
      if(!playing)err(409,'本局尚未开始或已结束');
      const p=s.seats[me];
      p.auto=typeof data.enabled==='boolean'?data.enabled:!p.auto;
      if(actor(g)===me)s.due=nextDue(s,now);
      changed=true;
    }else if(op==='move'){
      if(!playing||row.rev!==rev||s.seats[me].auto)err(409,'牌局已更新，请重试');
      if(!g.play(me,action,tile,index))err(409,'现在不能这样出牌');
      stamp(s,now);changed=true;
    }else if(op==='poll'){
      if(playing&&now>=s.due){
        const seat=s.seats[actor(g)];
        if(seat&&!seat.auto){
          if(g.phase==='claim')g.play(g.claimSeat,'pass');
          else {seat.auto=true;g.bot();}
        }else g.bot();
        stamp(s,now);changed=true;
      }
    }else err(400,'未知操作');
    if(!changed){
      if(rev===row.rev&&data.light===true)return json({room,rev,now,due:s.due,latest:row.latest,unchanged:true,
        ...(voiceSeats.length?{voiceSeats}:{})});
      return json(snapshot(room,row.rev,s,me,now,row.latest,voiceSeats));
    }
    const write=await db.prepare('UPDATE rooms SET rev=?,state=?,expires=? WHERE id=? AND rev=?').bind(row.rev+1,JSON.stringify(s),now+TTL,room,row.rev).run();
    if(!write.meta.changes)continue;
    if(op==='leave'){
      await micRequest(db,room,null,now);
      return json({left:true});
    }
    return json(snapshot(room,row.rev+1,s,me,now,row.latest,voiceSeats));
  }
  err(409,'牌局已更新，请稍后重试');
}
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/api/room'){
    try{return await run(request,env.DB);}
    catch(e){
      if(e.status)return json({error:e.message},e.status);
      console.error('room database unavailable',e.message);
      return json({error:'房间服务暂不可用，请稍后重试'},503);
    }
  }
  if(!['/','/index.html'].includes(url.pathname))return new Response('Not found',{status:404});
  return new Response(PAGE,{headers:{'Content-Type':'text/html; charset=UTF-8','Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
}};
