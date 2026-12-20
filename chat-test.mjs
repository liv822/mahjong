// node chat-test.mjs
// Compose only the Worker logic in memory; no deployment, network or build output.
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
const DB={prepare(sql){
  const q=db.prepare(sql);
  return {bind(...args){return {
    first(){return q.get(...args)},
    run(){return {meta:q.run(...args)}}
  }}};
}};
const original=Date.now;
let now=Date.now(),requests=0;
Date.now=()=>now;
const tokens=Array.from({length:5},()=>randomBytes(16).toString('hex'));
const nick=['春','夏','秋','冬','新'];
const voice=(size=3000)=>randomBytes(size).toString('base64');
const chatRow=room=>db.prepare('SELECT * FROM rooms WHERE id=?').get('chat:'+room);
const gameRow=room=>db.prepare('SELECT * FROM rooms WHERE id=?').get(room);
async function call(room,c,op,params={},status=200) {
  requests++;
  const body=JSON.stringify({room,token:tokens[c],op,...params});
  const res=await worker.fetch(new Request('https://example.test/api/room',{
    method:'POST',headers:{'content-type':'application/json'},body
  }),{DB});
  assert.match(res.headers.get('cache-control'),/no-store/);
  const text=await res.text();
  for(const t of tokens)assert(!text.includes(t),'private credential in response');
  const data=JSON.parse(text);
  assert.equal(res.status,status,op+' '+res.status+' '+(data.error||''));
  return data;
}
const make=async()=> (await call(undefined,0,'create',{nick:nick[0]})).room;
const join=(room,c)=>call(room,c,'join',{nick:nick[c]});
const msg=(room,c,params,status)=>call(room,c,'chat',params,status);
const get=(room,c,since,status)=>call(room,c,'messages',{since},status);
const clip=(room,c,id,status)=>call(room,c,'clip',{id},status);

async function permissions(){
  const room=await make();
  assert.deepEqual(await get(room,0),{messages:[],latest:0});
  await get(room,1,0,403);
  await msg(room,1,{text:'未入座'},403);
  await clip(room,1,1,403);
  const before=gameRow(room);
  const first=await msg(room,0,{text:'  来打麻将🀄  ',nick:'伪',seat:3,at:1,id:22});
  assert.deepEqual(first,{messages:[{id:1,seat:0,nick:'春',text:'来打麻将🀄',at:now}],latest:1});
  now+=700;
  const audio=voice();
  const second=await msg(room,0,{audio,since:1,duration:99});
  assert.deepEqual(second,{messages:[{id:2,seat:0,nick:'春',duration:.5,at:now}],latest:2});
  assert.deepEqual(await clip(room,0,2),{audio});
  await clip(room,0,1,404);
  assert.deepEqual(gameRow(room),before);
  assert.equal((await join(room,1)).latest,2);
  assert.deepEqual(await get(room,1),{messages:[],latest:2});
  await clip(room,1,2,404);
  const voice2=voice(60000);
  const third=await msg(room,1,{audio:voice2});
  assert.equal(third.messages.length,1);
  assert.equal(third.messages[0].duration,10);
  assert.equal(third.latest,3);
  assert.deepEqual(await clip(room,0,3),{audio:voice2});
  assert.deepEqual(await get(room,0,2),third);
  await call(room,1,'leave');
  await get(room,1,0,403);
  await clip(room,1,3,403);
  await join(room,1);
  assert.deepEqual(await get(room,1),{messages:[],latest:3});
  await clip(room,1,3,404);
  await call(room,1,'leave');
  await join(room,2);
  assert.deepEqual(await get(room,2),{messages:[],latest:3});
  await clip(room,2,3,404);
  await msg(room,2,{text:'我来了'});
  assert.deepEqual((await get(room,2)).messages.map(m=>m.id),[4]);
  assert.deepEqual((await get(room,0)).messages.map(m=>m.id),[1,2,3,4]);
  await call(room,0,'leave');
  assert.equal((await get(room,2)).messages.length,1);
  await call(room,2,'leave');
  assert(!gameRow(room)&&!chatRow(room));
  console.log('OK: membership, new-seat history, rejoining, voice privacy, room deletion');
}

async function validate(){
  const room=await make();
  for(const text of [null,3,false,{},'','   ','\u200b','\ud800','a\0b','🀄'.repeat(81)])
    await msg(room,0,{text},400);
  for(const audio of [null,[],false,'ABC',voice(2999),voice(60001),'?'.repeat(4000),voice()+'    '])
    await msg(room,0,{audio},400);
  await msg(room,0,{text:'test',audio:voice()},400);
  await msg(room,0,{},400);
  await msg(room,0,{audio:voice(68000)},413);
  await msg(room,0,{text:'啊'.repeat(3000)},413);
  for(const n of ['1',null,-1,0.5,1e18]) {
    await get(room,0,n,400);
    await clip(room,0,n,400);
  }
  assert(!chatRow(room));
  const emoji='🀄'.repeat(80);
  assert.equal((await msg(room,0,{text:emoji})).messages[0].text,emoji);
  now+=699;
  await msg(room,0,{text:'再来'},429);
  now++;
  await msg(room,0,{audio:voice(3001)});
  now+=1499;
  await msg(room,0,{audio:voice()},429);
  now++;
  await msg(room,0,{audio:voice()});
  assert.equal((await get(room,0)).latest,3);
  console.log('OK: Unicode limits, canonical base64, duration boundaries, invalid cursors, rate limits');
}

async function concurrent(){
  const room=await make();
  for(let c=1;c<=3;c++)await join(room,c);
  const start=await call(room,0,'start');
  const old=gameRow(room), {rev,due}=start;
  const posts=await Promise.all([0,1,2,3].map(c=>msg(room,c,{text:nick[c]})));
  assert.deepEqual(posts.map(r=>r.latest).sort(),[1,2,3,4]);
  const all=await get(room,1);
  assert.deepEqual(all.messages.map(m=>m.id),[1,2,3,4]);
  for(const m of all.messages)assert.equal(m.text,nick[m.seat]);
  assert.deepEqual(gameRow(room),old);
  const poll=await call(room,1,'poll',{light:true,rev});
  assert.deepEqual(poll,{room,rev,due,latest:4,now,unchanged:true});
  assert.equal((await call(room,1,'poll')).latest,4);
  now+=700;
  const index=start.game.players[0].hand.findIndex(t=>t!==27);
  const [played,said]=await Promise.all([
    call(room,0,'move',{rev,action:'discard',index}),
    msg(room,1,{text:'我碰',since:4})
  ]);
  assert.equal(played.rev,rev+1);
  assert.equal(said.latest,5);
  assert.equal((await call(room,1,'poll')).latest,5);
  assert.equal(gameRow(room).rev,rev+1);
  console.log('OK: 4 simultaneous senders, game/chat races, lightweight poll, game timer unchanged');
}

async function bounded(){
  const room=await make();
  const clips=[];
  for(let i=0;i<12;i++){
    const audio=voice(60000);
    const res=await msg(room,0,{audio,since:i});
    assert.equal(res.messages[0].id,i+1);
    clips.push(audio);
    now+=1500;
  }
  const state=JSON.parse(chatRow(room).state);
  assert.equal(Object.keys(state.voice).length,8);
  assert.equal((await get(room,0)).messages.length,8);
  await clip(room,0,4,404);
  for(let i=4;i<12;i++)assert.deepEqual(await clip(room,0,i+1),{audio:clips[i]});
  for(let i=0;i<62;i++){
    await msg(room,0,{text:'测试'+i});
    now+=700;
  }
  const latest=await get(room,0);
  assert.equal(latest.latest,74);
  assert.equal(latest.messages.length,60);
  assert.equal(latest.messages[0].id,15);
  assert.deepEqual(JSON.parse(chatRow(room).state).voice,{});
  await clip(room,0,12,404);
  console.log('OK: only last 60 messages and 8 recordings retained, evicted audio removed');
}

async function expiry(){
  const room=await make();
  await msg(room,0,{text:'保留'});
  now+=5*60*60*1000;
  await join(room,1);
  now+=2*60*60*1000;
  await make();
  assert.equal((await get(room,0)).latest,1);
  assert(chatRow(room));
  now+=5*60*60*1000;
  await get(room,0,0,404);
  await make();
  assert(!gameRow(room)&&!chatRow(room));
  console.log('OK: active room keeps chat cursor, expired room and messages removed together');
}

try{
  await permissions();
  await validate();
  await concurrent();
  await bounded();
  await expiry();
  console.log('Passed',requests,'local requests');
}finally{
  Date.now=original;
  db.close();
}
