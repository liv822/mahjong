// node mic-test.mjs. No external service, deployed artifacts or microphone.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';

const root=new URL('./',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const source=['rules','engine','rooms'].map(f=>read('src/'+f+'.js')).join('\n');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const db=new DatabaseSync(':memory:');
db.exec(read('drizzle/0000_rooms.sql'));
let writes=0,reads=0,requests=0,now=Date.now();
const DB={prepare(sql){
  const q=db.prepare(sql);
  return {bind(...args){return {
    first(){reads++;return q.get(...args)},
    run(){writes++;return {meta:q.run(...args)}}
  }}};
}};
const original=Date.now;
Date.now=()=>now;
const uuid=()=>randomBytes(16).toString('hex');
const encoded=(size=96)=>randomBytes(size).toString('base64');
const all=[0,1,2,3];
const tokens=[...all,4].map(uuid);
const ids=tokens.map(uuid);
const keys=await Promise.all(tokens.map(async()=>{
  const {publicKey}=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  return Buffer.from(await crypto.subtle.exportKey('raw',publicKey)).toString('base64');
}));
const row=key=>db.prepare('SELECT * FROM rooms WHERE id=?').get(key);
const micRow=r=>row('voice:'+r),audioRow=(r,i)=>row('relay:'+r+':'+i);
const snapshot=r=>[row(r),row('chat:'+r)];
async function call(room,c,op,fields={},expected=200){
  requests++;
  const req=new Request('https://example.test/api/room',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({room,op,token:tokens[c],...fields})});
  const res=await worker.fetch(req,{DB});
  assert.match(res.headers.get('cache-control'),/no-store/);
  const text=await res.text();
  for(const t of tokens)assert(!text.includes(t),'credential in response');
  if(!['voice','relay'].includes(op)){
    for(const v of [...ids,...keys,'candidate:','v=0','"sid"','"pub"','"signal"'])
      assert(!text.includes(v),'private data in ordinary room response');
  }
  const data=JSON.parse(text);
  assert.equal(res.status,expected,[op,fields.mode,c,data.error].join(' '));
  return data;
}
async function make(count=4){
  const {room}=await call(undefined,0,'create');
  for(let i=1;i<count;i++)await call(room,i,'join');
  return room;
}
const mic=(r,c,mode,fields={},status)=>call(r,c,'voice',{mode,sid:ids[c],...fields},status);
const open=(r,c,opts,status)=>mic(r,c,'join',{pub:keys[c],muted:false,...opts},status);
const sync=(r,c,opts,status)=>mic(r,c,'sync',opts,status);
const close=(r,c,opts,status)=>mic(r,c,'leave',opts,status);
const relay=(r,c,opts,status)=>call(r,c,'relay',{sid:ids[c],...opts},status);
const packet=(to,body=encoded())=>({to:ids[to],body});
const say=(r,c,to,seq,body,status)=>relay(r,c,{seq,packets:{[to]:packet(to,body)}},status);
const signal=(i,type='offer')=>({id:uuid(),to:ids[i],type,sdp:'v=0\r\na=test '+uuid(),
  ice:[{candidate:'candidate:1 1 UDP 100 192.0.2.1 9000 typ host',sdpMid:'0',sdpMLineIndex:0}]});
const find=(list,i)=>list.peers.find(p=>p.seat===i);

async function signaling(){
  const r=await make();
  await call(r,0,'chat',{text:'语音测试'});
  const game=await call(r,0,'start');
  const before=snapshot(r);
  await open(r,4,{},403);
  await sync(r,1,{},409);
  await Promise.all(all.map(i=>open(r,i)));
  const prior=writes;
  const joined=await sync(r,1);
  assert.deepEqual(joined.peers,all.map(seat=>({seat,sid:ids[seat],pub:keys[seat],muted:false,relay:false})));
  const compact=await call(r,0,'poll',{rev:game.rev,light:true});
  assert.equal(compact.unchanged,true);
  assert.deepEqual(compact.voiceSeats,all.map(seat=>({seat,muted:false})));
  now+=3999;
  await Promise.all(all.map(i=>sync(r,i)));
  assert.equal(writes,prior,'heartbeat wrote too soon');
  now++;
  await sync(r,0);
  assert.equal(writes,prior+1);
  const one=signal(1),two=signal(2);
  await sync(r,0,{signals:{1:one,2:two},fallback:[1,2]});
  const unchanged=writes;
  await sync(r,0,{signals:{1:one,2:two},fallback:[2,1]});
  assert.equal(writes,unchanged);
  for(const to of all){
    const list=await sync(r,to);
    const zero=find(list,0);
    assert.deepEqual(zero.signal,[undefined,one,two,undefined][to]);
    assert.equal(zero.relay,to===1||to===2);
  }
  const answer=signal(0,'answer');
  await sync(r,1,{signals:{0:answer},muted:true});
  assert.deepEqual(find(await sync(r,0),1).signal,answer);
  assert.equal((await call(r,3,'poll')).voiceSeats[1].muted,true);
  const last=signal(1);
  await sync(r,0,{signals:{1:last},fallback:[]});
  assert.deepEqual(find(await sync(r,1),0).signal,last);
  assert(!find(await sync(r,1),0).relay);
  const oldId=ids[1];
  ids[1]=uuid();
  await open(r,1);
  await sync(r,1,{sid:oldId},409);
  await close(r,1,{sid:oldId},409);
  await relay(r,1,{sid:oldId},409);
  assert(!find(await sync(r,1),0).signal);
  assert(!find(await sync(r,0),1).signal);
  await sync(r,0,{signals:{1:last}});
  assert(!find(await sync(r,1),0).signal);
  assert.deepEqual(snapshot(r),before,'voice touched the game clock or revision');
  assert(!tokens.some(t=>micRow(r).state.includes(t)));
  console.log('OK: concurrent joins, offers/answers, fallback, mute, reconnect, 4s refresh, game isolation');
}

async function audio(){
  const r=await make();
  await Promise.all(all.map(i=>open(r,i)));
  const before=snapshot(r);
  const first=packet(1),second=packet(2);
  await relay(r,0,{seq:1,packets:{1:first,2:second}});
  assert.deepEqual((await relay(r,1)).frames,[{seat:0,sid:ids[0],seq:1,body:first.body}]);
  assert.deepEqual((await relay(r,2)).frames,[{seat:0,sid:ids[0],seq:1,body:second.body}]);
  assert.deepEqual((await relay(r,3)).frames,[]);
  assert.deepEqual((await relay(r,1,{since:{0:1}})).frames,[]);
  const prior=writes;
  await say(r,0,1,1);
  assert.equal(writes,prior);
  await relay(r,3,{},200);
  await relay(r,4,{},403);
  const prev=seq=>({seq,body:encoded()});
  const batch=(seq,previous,status=200)=>relay(r,0,{seq,packets:{1:{...packet(1),previous}}},status);
  await batch(4,[prev(2),prev(3)]);
  assert.deepEqual((await relay(r,1,{since:{0:1}})).frames.map(f=>f.seq),[2,3,4]);
  assert.deepEqual((await relay(r,2,{since:{0:1}})).frames,[]);
  assert.deepEqual((await relay(r,3)).frames,[]);
  await batch(5,[prev(3),prev(4)]);
  assert.deepEqual((await relay(r,1)).frames.map(f=>f.seq),[1,2,3,4,5]);
  for(const invalid of [null,{},[null],[prev(5),prev(6),prev(7)],[prev(0)],
      [prev(3)],[prev(6)],[prev(4),prev(4)],[prev(5),prev(4)],[prev(4.5)],[{seq:5,body:'xx'}]]){
    await batch(6,invalid,400);
  }
  assert.deepEqual((await relay(r,1,{since:{0:5}})).frames,[]);
  const bodies=all.map(()=>encoded());
  await Promise.all([0,2,3].map(i=>say(r,i,1,8-i,bodies[i])));
  const interleaved=await relay(r,1,{since:{0:5}});
  assert.deepEqual(interleaved.frames,[3,2,0].map(i=>({seat:i,sid:ids[i],seq:8-i,body:bodies[i]})));
  const stale=packet(1);
  await sync(r,0,{muted:true});
  await say(r,0,1,9,undefined,403);
  assert(!audioRow(r,0),'muted sender retained packets');
  await say(r,1,0,9);
  assert.equal((await relay(r,0)).frames.length,1);
  await sync(r,0,{muted:false});
  for(let i=10;i<22;i++){
    now+=100;
    await say(r,0,1,i,encoded(6000));
  }
  const received=(await relay(r,1,{since:{0:2,2:6,3:5}})).frames;
  assert.deepEqual(received.map(f=>f.seq),[14,15,16,17,18,19,20,21]);
  assert(received.every(f=>f.body.length===8000));
  const old=ids[1];
  ids[1]=uuid();
  await open(r,1);
  assert.deepEqual((await relay(r,1)).frames,[]);
  assert(!audioRow(r,1));
  assert(!audioRow(r,0).state.includes(received[0].body));
  await relay(r,0,{seq:22,packets:{1:stale}});
  assert.deepEqual((await relay(r,1)).frames,[]);
  await relay(r,1,{sid:old},409);
  await say(r,0,1,23);
  now+=1999;
  assert.equal((await relay(r,1)).frames.length,1);
  now++;
  assert.deepEqual((await relay(r,1)).frames,[]);
  assert.deepEqual(snapshot(r),before);
  console.log('OK: recipient-only frames, expiry, replay, concurrent senders, mute and replacement');
}

async function gaps(){
  const r=await make(3);
  await Promise.all([0,1,2].map(i=>open(r,i)));
  const send=(n,first=1)=>relay(r,0,{seq:n,first,packets:{1:packet(1),2:packet(2)}});
  const received=async (i=1)=>(await relay(r,i)).frames.map(f=>f.seq);
  await send(3);
  await Promise.all([send(2),send(1),send(5),send(4)]);
  for(const i of [1,2])assert.deepEqual(await received(i),[1,2,3,4,5]);
  const before=writes;
  await send(2);await send(4);await send(5);
  assert.equal(writes,before,'duplicate or old packet was stored');
  await send(7);
  now+=901;
  await send(6);
  assert.deepEqual(await received(),[1,2,3,4,5,7]);
  await send(14);
  await relay(r,0,{seq:13,first:1,packets:{1:{...packet(1),previous:[11,12].map(seq=>({seq,body:encoded()}))},2:packet(2)}});
  assert.deepEqual(await received(),[2,3,4,5,7,11,12,13,14].slice(-8));
  assert.deepEqual(await received(2),[1,2,3,4,5,7,13,14]);
  await sync(r,0,{muted:true});
  await sync(r,0,{muted:false});
  await send(17,16);
  await send(15);
  await send(16,16);
  assert.deepEqual(await received(),[16,17]);
  const limit=Number.MAX_SAFE_INTEGER;
  await send(limit);
  await send(limit-8);
  await send(limit-1);
  const state=JSON.parse(audioRow(r,0).state);
  assert(Object.keys(state.gaps).length<=7);
  assert.deepEqual(await received(),[16,17,limit-1,limit]);
  for(const bad of [null,0,1.1,"2",9]){
    await relay(r,0,{seq:8,first:bad,packets:{1:packet(1)}},400);
  }
  console.log('OK: out-of-order uploads, overlapping batches, late expiry, sequence window, mute boundary');
}
async function cleanup(){
  const r=await make(2);
  await open(r,0);
  await open(r,1);
  const offer=signal(1);
  await sync(r,0,{signals:{1:offer},fallback:[1]});
  await say(r,0,1,1);
  await say(r,1,0,1);
  await call(r,1,'leave');
  assert(!audioRow(r,1));
  assert(!micRow(r).state.includes(offer.sdp));
  await call(r,2,'join');
  await open(r,2,{sid:ids[1]});
  assert(!find(await sync(r,2,{sid:ids[1]}),0).signal);
  assert.deepEqual((await relay(r,2,{sid:ids[1]})).frames,[]);
  await close(r,2,{sid:ids[1]});
  await close(r,0);
  assert(!micRow(r));
  await open(r,0);
  now+=17999;
  assert.equal((await call(r,2,'poll')).voiceSeats.length,1);
  now++;
  await sync(r,0,{},409);
  assert(!micRow(r));
  assert.deepEqual((await call(r,2,'poll')).voiceSeats,[]);
  await open(r,2);
  await call(r,0,'leave');
  await call(r,2,'leave');
  assert(!row(r)&&!micRow(r)&&all.every(i=>!audioRow(r,i)));
  const expired=await make(1);
  await open(expired,0);
  now+=21600000;
  await sync(expired,0,{},404);
  assert(!micRow(expired));
  await relay(expired,0,{},404);
  await make(1);
  assert(!row(expired)&&!micRow(expired));
  console.log('OK: seat replacement, leave cleanup, session and room expiration');
}

async function simultaneous(){
  const r=await make();
  const legacy=JSON.parse(row(r).state);
  for(const s of legacy.seats)delete s.joined;
  db.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(legacy),r);
  await Promise.all(all.map(i=>open(r,i)));
  const before=snapshot(r);
  const bodies=all.map(()=>all.map(()=>encoded(6000)));
  const pairMap=(i,fn)=>Object.fromEntries(all.filter(j=>j!==i).map(j=>[j,fn(j)]));
  await Promise.all(all.map(i=>sync(r,i,{signals:pairMap(i,j=>({
    ...signal(j),sdp:'v=0\r\n'+'a'.repeat(15500),
    ice:Array.from({length:8},()=>({candidate:'c'.repeat(1000),sdpMid:null,sdpMLineIndex:0}))
  }))})));
  assert(micRow(r).state.length<320000);
  for(let seq=1;seq<=10;seq++){
    now+=200;
    await Promise.all(all.map(i=>relay(r,i,{seq,packets:pairMap(i,j=>packet(j,bodies[i][j]))})));
  }
  for(const i of all){
    const prior=reads;
    const {frames}=await relay(r,i);
    assert.equal(reads,prior+1);
    assert.equal(frames.length,24);
    assert(frames.every(f=>f.seat!==i&&f.body===bodies[f.seat][i]));
    assert(audioRow(r,i).state.length<200000);
  }
  assert.deepEqual(snapshot(r),before);
  await Promise.all([call(r,0,'leave'),...all.slice(1).map(i=>sync(r,i,{muted:true}))]);
  assert(!micRow(r).state.includes(ids[0]));
  assert(all.every(i=>!audioRow(r,i)));
  console.log('OK: legacy seats, simultaneous maximum-size traffic, session cleanup during concurrent updates');
}

async function invalid(){
  const r=await make(2);
  await open(r,0,{pub:encoded(65)},400);
  await open(r,0,{sid:'invalid'},400);
  await open(r,0,{sid:tokens[0]},400);
  await open(r,0);
  await open(r,1,{sid:ids[0]},409);
  await open(r,1);
  const msg=signal(1);
  for(const opts of [{muted:1},{fallback:[0]},{fallback:['1']},{signals:{0:msg}},
    {signals:{1:{...msg,ice:Array(33).fill(msg.ice[0])}}},{signals:{1:{...msg,sdp:'a'.repeat(16001)}}}])
    await sync(r,0,opts,400);
  for(const opts of [{seq:0,packets:{}},{seq:1,packets:{1:packet(1,'bad')}},
    {since:{5:1}},{since:{0:-1}},{seq:1,packets:{1:packet(1,encoded(6001))}}])
    await relay(r,0,opts,400);
  console.log('OK: invalid formats, targets, credentials and size limits');
}
try{
  await signaling();
  await audio();
  await gaps();
  await cleanup();
  await simultaneous();
  await invalid();
  console.log('Passed:',{requests,reads,writes});
}finally{
  Date.now=original;
  db.close();
}
