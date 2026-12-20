// Tests run entirely in this Node process. No browser, remote database or HTTP listener.
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

class MemoryD1 {
  db = new DatabaseSync(':memory:');

  prepare(sql, args = []) {
    const stmt = this.db.prepare(sql);
    const execute = () => {
      const before = this.db.prepare('SELECT total_changes() AS value').get().value;
      const results = stmt.all(...args).map(row => ({...row}));
      const {value, last_row_id} = this.db.prepare(
        'SELECT total_changes() AS value, last_insert_rowid() AS last_row_id'
      ).get();
      const changes = value - before;
      return {success:true, results, meta:{
        changes, last_row_id, rows_read:results.length, rows_written:changes
      }};
    };
    return {
      bind: (...values) => this.prepare(sql, values),
      async first(key) {
        const row = stmt.get(...args);
        if (!row) return null;
        if (key === undefined) return {...row};
        if (!(key in row)) throw new Error('Missing column ' + key);
        return row[key];
      },
      async all() { return execute(); },
      async run() { return execute(); },
      async raw({columnNames=false}={}) {
        const rows = execute().results.map(row => Object.values(row));
        if (columnNames) rows.unshift(stmt.columns().map(col => col.name));
        return rows;
      },
      execute
    };
  }

  async exec(sql) {
    this.db.exec(sql);
    return {count:sql.split(';').filter(part=>part.trim()).length, duration:0};
  }

  async batch(stmts) {
    this.db.exec('BEGIN');
    try {
      const results = stmts.map(s => s.execute());
      this.db.exec('COMMIT');
      return results;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close() { this.db.close(); }
}

async function checkAdapter() {
  const db = new MemoryD1();
  try {
    await db.exec('CREATE TABLE test (id TEXT PRIMARY KEY, v INTEGER NOT NULL)');
    const put = db.prepare('INSERT INTO test VALUES (?1, ?2)');
    const get = db.prepare('SELECT v FROM test WHERE id = ?');
    assert.equal((await put.bind('x', 4).run()).meta.changes,1);
    assert.equal(await get.bind('x').first('v'),4);
    assert.deepEqual(await get.bind('x').first(), {v:4});
    assert.equal(await get.bind('z').first(),null);
    const cas = db.prepare('UPDATE test SET v=v+1 WHERE id=? AND v=?');
    assert.equal((await cas.bind('x',4).run()).meta.changes,1);
    assert.equal((await cas.bind('x',4).run()).meta.changes,0);
    await assert.rejects(db.batch([put.bind('y',1), put.bind('x',1)]), /UNIQUE/);
    assert.equal(await get.bind('y').first(),null);
    const res = await db.batch([put.bind('z',2), get.bind('x')]);
    assert.deepEqual(res[1].results,[{v:5}]);
  } finally {
    db.close();
  }
}

await checkAdapter();
console.log('OK: memory D1 adapter, conditional update and atomic rollback');

import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import './src/rules.js';
const {MJ} = globalThis;
const root = new URL('./',import.meta.url);
const schema = readFileSync(new URL('drizzle/0000_rooms.sql',root),'utf8');
const {default:worker} = await import(new URL('dist/server/index.js',root));
const apiURL = 'https://example.test/api/room';
const DB = new MemoryD1();
await DB.exec(schema);
const env = {DB};
const realNow = Date.now;
let now = realNow();
Date.now = () => now;
const fresh = () => randomBytes(16).toString('hex');
const clients = Array.from({length:7},fresh);
const names = ['小满','青禾','小北','阿树','小小','Test6','新朋友'];
const validTile = t => Number.isInteger(t) && t >= 0 && t <= 27;
const occupied = state => state.seats.filter(Boolean).length;
const seat = i => Number.isInteger(i) && i >= 0 && i < 4;
const sum = list => list.reduce((x,y)=>x+y,0);
const stats = {requests:0, rounds:0, discard:0, kong:0, peng:0, pass:0, win:0, draw:0};

function checkState(state) {
  assert.match(state.room,/^[a-f0-9]{32}$/);
  assert(Number.isInteger(state.rev));
  assert.equal(state.seats.length,4);
  assert(seat(state.me) && state.seats[state.me]);
  assert(seat(state.host) && state.seats[state.host]);
  for (const s of state.seats) {
    if (s === null) continue;
    assert.equal(typeof s.nick,'string');
    assert.equal(typeof s.auto,'boolean');
  }
  const g = state.game;
  if (g === null) return;
  assert.equal(g.players.length,4);
  assert(['act','next','claim','end'].includes(g.phase),g.phase);
  assert(g.wall.every(t=>t===-1),'wall must stay concealed');
  assert(seat(g.turn));
  if (g.phase==='claim') assert(seat(g.claimSeat));
  for (const [i,p] of g.players.entries()) {
    const won = g.phase==='end' && g.result.winner===i;
    if (i===state.me || won) assert(p.hand.every(validTile),'own or winning hand hidden');
    else assert(p.hand.every(t=>t===-1),'opponent hand exposed');
    assert(p.river.every(t=>validTile(t) && t!==27));
    assert(p.melds.every(m=>validTile(m.tile) && m.tile!==27));
    const extra = (g.phase==='act' && g.turn===i) || won;
    assert.equal(p.hand.length+3*p.melds.length,13+Number(extra),'wrong hand size');
  }
  assert.equal(sum(g.players.map(p=>p.score)),4000);
  if (g.phase==='end') {
    const {winner,delta} = g.result;
    assert.equal(sum(delta),0);
    if (winner!==-1) {
      const p = g.players[winner];
      assert(MJ.win(p.hand,p.melds.length));
    } else {
      assert.equal(g.wall.length,0);
      assert(delta.every(d=>d===0));
    }
  }
}

async function call(body,ok=true) {
  stats.requests++;
  const request = new Request(apiURL,{method:'POST',headers:{
    'content-type':'application/json',origin:new URL(apiURL).origin
  },body:JSON.stringify(body)});
  const response = await worker.fetch(request,env);
  assert.match(response.headers.get('cache-control') || '',/no-store/);
  const text = await response.text();
  for (const token of clients) assert(!text.includes(token),'response includes private token');
  const details = () => [body.op,body.action,response.status,text.slice(0,160)].join(' ');
  if (ok===null) return {status:response.status, text};
  if (!ok || typeof ok === 'number') {
    if (!ok) assert(response.status>=400 && response.status<500,details());
    else assert.equal(response.status,ok,details());
    return;
  }
  assert(response.ok,details());
  if (body.op==='leave') return;
  const state = JSON.parse(text);
  checkState(state);
  if (body.room) assert.equal(state.room,body.room);
  return state;
}
const send = (room,c,op,fields={},ok=true) => call({room,token:clients[c],op,...fields},ok);
const join = (room,c,ok) => send(room,c,'join',{nick:names[c]},ok);
const poll = (room,c=0,ok) => send(room,c,'poll',{},ok);
const make = (c=0) => send(undefined,c,'create',{nick:names[c]});
const move = (state,c,action,fields={},ok) =>
  send(state.room,c,'move',{rev:state.rev,action,...fields},ok);

async function lobby() {
  await call({op:'create'},false);
  await call({op:'create',token:'abc'},false);
  await call({op:'create',token:clients[0],nick:'A123456'},400);
  await poll(fresh(),1,false);
  const state = await make();
  const {room,host} = state;
  assert.equal(state.me,host);
  assert.equal(occupied(state),1);
  assert.equal(state.seats[host].nick,names[0]);
  assert.equal(state.game,null);
  await poll(room,1,false);
  await send(room,0,'start',{},false);
  const joined = await join(room,1);
  assert.notEqual(joined.me,host);
  assert.equal(occupied(joined),2);
  await send(room,1,'start',{},false);
  const resumed = await poll(room,1);
  assert.equal(resumed.me,joined.me);
  assert.equal(resumed.seats[resumed.me].nick,names[1]);
  assert.deepEqual(await join(room,1),resumed);
  await send(room,1,'leave');
  await poll(room,1,false);
  assert.equal(occupied(await poll(room)),1);
  const replacement = await join(room,2);
  assert.equal(replacement.me,joined.me);
  await send(room,0,'leave');
  await poll(room,0,false);
  const changed = await poll(room,2);
  assert.equal(changed.host,changed.me);
  await send(room,2,'leave');
  await poll(room,2,false);
  console.log('OK: lobby, room membership, host rights, leave and seat replacement');
}

// Prepare a known deal so the claim and timeout paths do not depend on luck.
// The API is the only writer during the rest of the tests.
function dealForTimeouts(room) {
  const row = DB.db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
  const state = JSON.parse(row.state);
  const g = state.game;
  const deck = Array.from({length:112},(_,i)=>i%28);
  const hands = [
    [7,27,0,1,3,9,11,18,19,20,22,24,25,26],
    [0,3,4,8,10,11,13,16,17,18,19,23,24],
    [7,7,0,2,4,5,8,10,13,16,20,22,23]
  ];
  for (const [i,h] of hands.entries()) {
    for (const t of h) {
      const idx = deck.indexOf(t);
      assert.notEqual(idx,-1);
      deck.splice(idx,1);
    }
    g.players[i].hand = h;
  }
  g.players[3].hand = deck.splice(0,13);
  g.wall = deck;
  assert.equal(deck.length,59);
  DB.db.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(state),room);
}

async function simultaneousAndTimed() {
  const {room} = await make();
  const members=[0];
  const joins = await Promise.all([1,2,3].map(c=>join(room,c)));
  joins.forEach((s,i)=>{ members[s.me]=i+1; });
  assert.equal(new Set(members).size,4);
  const full = await poll(room);
  assert.equal(occupied(full),4);
  await send(room,0,'start',{rev:full.rev-1},409);
  await send(room,0,'start',{rev:full.rev});
  dealForTimeouts(room);
  const first = await poll(room);
  assert.equal(first.game.turn,0);
  assert.equal(first.due,now+45000);
  const again = await join(room,members[2]);
  assert.equal(again.me,2);
  assert.equal(again.rev,first.rev);
  const light = await send(room,0,'poll',{rev:first.rev,light:true},null);
  assert.equal(light.status,200);
  const compact = JSON.parse(light.text);
  assert.equal(compact.unchanged,true);
  assert.equal(compact.rev,first.rev);
  assert(!compact.game && !compact.seats);
  await move(first,0,'discard',{index:1},409);
  await move(first,0,'win',{},409);
  const next = await move(first,0,'discard',{index:0});
  assert.equal(next.game.phase,'next');
  now=next.due-1;
  assert.equal((await poll(room)).rev,next.rev);
  now++;
  const views = await Promise.all(members.map(c=>poll(room,c)));
  for (const v of views) {
    assert.equal(v.rev,next.rev+1);
    assert.equal(v.game.phase,'claim');
    assert.equal(v.game.claimSeat,2);
    assert.equal(v.due,now+15000);
  }
  await move(views[2],members[1],'peng',{},409);
  now=views[2].due;
  const passed = await poll(room);
  assert.equal(passed.game.turn,1);
  assert.equal(passed.game.phase,'act');
  assert.equal(passed.game.wall.length,58);
  assert.equal(passed.seats[2].auto,false);
  now=passed.due-1;
  assert.equal((await poll(room)).rev,passed.rev);
  now++;
  const auto = await poll(room);
  assert.equal(auto.seats[1].auto,true);
  assert.equal(auto.game.players[1].river.length,1);
  const back = await send(room,members[1],'auto',{enabled:false});
  assert.equal(back.seats[1].auto,false);
  const same = await send(room,members[1],'auto',{enabled:false});
  assert.equal(same.seats[1].auto,false);
  now+=6*60*60*1000+1;
  await poll(room,0,404);
  console.log('OK: concurrent joins/polls, reconnect, light polling, timeouts and expiration');
}

function manualAction(g,me,forceDraw) {
  const p = g.players[me], h=p.hand;
  if (forceDraw) {
    if (g.phase==='claim') return ['pass',{}];
    return ['discard',{index:h.findIndex(t=>t!==27)}];
  }
  if (g.phase==='claim') {
    const tile = g.last.tile;
    if (h.filter(t=>t===tile).length===3) return ['kong',{tile}];
    return [(stats.pass<=stats.peng ? 'pass':'peng'),{}];
  }
  assert.equal(g.phase,'act');
  assert.equal(g.turn,me);
  if (g.drawn && MJ.win(h,p.melds.length)) return ['win',{}];
  if (g.drawn && g.wall.length) {
    const tile = h.find(t => t!==27 && (h.filter(x=>x===t).length===4 ||
      p.melds.some(m=>m.kind==='peng' && m.tile===t)));
    if (tile!==undefined) return ['kong',{tile}];
  }
  const t = MJ.choose(h,p.melds.length);
  assert(t>=0 && t!==27 && h.includes(t));
  return ['discard',{index:h.indexOf(t)}];
}

async function drive(state,members,forceDraw=false) {
  const {room} = state;
  const anchor = members.find(c=>c!==undefined);
  for (let steps=0; steps<700; steps++) {
    const g=state.game;
    if (g.phase==='end') {
      stats.rounds++;
      if (g.result.winner===-1) stats.draw++;
      return state;
    }
    const actor = g.phase==='act' ? g.turn : g.phase==='claim' ? g.claimSeat : -1;
    const c = members[actor];
    if (actor===-1 || c===undefined || state.seats[actor]?.auto) {
      now += 1500;
      state = await poll(room,anchor);
      continue;
    }
    if (state.me!==actor) {
      const prev = state;
      state = await poll(room,c);
      if (state.rev!==prev.rev) continue;
    }
    assert.equal(state.me,actor);
    const [action,fields] = manualAction(state.game,actor,forceDraw);
    stats[action]++;
    const prev = state;
    state = await move(state,c,action,fields);
    assert(state.rev>prev.rev,'move did not advance revision');
  }
  assert.fail('round stalled at ' + state.game.phase + ', player ' + state.game.turn);
}

async function compareViews(state, members) {
  const views = [];
  for (const c of members) {
    const view = await poll(state.room,c);
    assert.equal(view.rev,state.rev);
    assert.equal(members[view.me],c);
    assert.deepEqual(view.seats,state.seats);
    assert.equal(view.host,state.host);
    assert.equal(view.game.phase,state.game.phase);
    assert.deepEqual(view.game.result,state.game.result);
    assert.deepEqual(view.game.players.map(p=>p.score),state.game.players.map(p=>p.score));
    views[view.me] = view.game.players[view.me].hand;
  }
  const counts = Array(28).fill(0);
  for (const [i,p] of state.game.players.entries()) {
    for (const t of [...views[i],...p.river]) counts[t]++;
    for (const m of p.melds) counts[m.tile] += m.kind==='peng'?3:4;
  }
  assert(counts.every(n=>n<=4));
  assert.equal(sum(counts)+state.game.wall.length,112);
}

async function fourFriends(rounds) {
  const first = await make();
  const {room} = first;
  const members = [];
  members[first.me]=0;
  for (let c=1;c<4;c++) {
    const state = await join(room,c);
    assert.equal(occupied(state),c+1);
    members[state.me] = c;
  }
  await join(room,4,false);
  let state = await send(room,0,'start');
  assert.equal(state.game.wall.length,59);
  assert.equal(state.game.round,1);
  await compareViews(state,members);
  await send(room,0,'start',{},false);
  const seat = state.game.turn;
  const c = members[seat], other = members[(seat+1)%4];
  state = await poll(room,c);
  const hand = state.game.players[seat].hand;
  const index = hand.findIndex(t=>t!==27);
  await move(state,other,'discard',{index},false);
  await move(state,c,'discard',{index:-1},false);
  await move(state,c,'discard',{index:hand.length},false);
  if (hand.includes(27)) await move(state,c,'discard',{index:hand.indexOf(27)},false);
  await move(state,c,'peng',{},false);
  await move(state,c,'kong',{tile:27},false);
  assert.equal((await poll(room,c)).rev,state.rev);
  const res = await Promise.all([0,1].map(()=>move(state,c,'discard',{index},null)));
  assert.deepEqual(res.map(r=>r.status).sort(),[200,409],'duplicate move must commit once');
  await move(state,c,'discard',{index},409);
  state = await poll(room,c);
  assert.equal(state.game.players[seat].river.length,1);
  assert.equal(state.game.players[seat].river[0],hand[index]);
  console.log('OK: private hands, room capacity, turn order, invalid moves, duplicate request');
  for (let i=0; i<rounds; i++) {
    assert.equal(state.game.round,i+1);
    const scores = state.game.players.map(p=>p.score);
    state = await drive(state,members,i===0);
    const g=state.game;
    if (i===0) assert.equal(g.result.winner,-1);
    assert.deepEqual(g.players.map(p=>p.score),scores.map((s,i)=>s+g.result.delta[i]));
    await compareViews(state,members);
    if (i+1===rounds) break;
    await send(room,1,'start',{},false);
    state = await send(room,0,'start');
    assert.deepEqual(state.game.players.map(p=>p.score),g.players.map(p=>p.score));
    assert.equal(state.game.dealer,g.result.winner===-1 ? (g.dealer+1)%4 : g.result.winner);
  }
  await send(room,2,'leave');
  await poll(room,2,false);
  await join(room,4);
  console.log('OK: four independent players, synchronized results, score and dealer continuity');
}

async function twoFriends() {
  const first = await make(), {room}=first;
  const second = await join(room,1);
  const members = [];
  members[first.me]=0;
  members[second.me]=1;
  let state = await send(room,0,'start');
  await join(room,2,false);
  state = await send(room,1,'auto');
  assert.equal(state.seats[second.me].auto,true);
  state = await send(room,1,'auto');
  assert.equal(state.seats[second.me].auto,false);
  state = await drive(state,members);
  const final = await poll(room,1);
  assert.deepEqual(final.game.result,state.game.result);
  state = await send(room,0,'start');
  await send(room,0,'leave');
  await poll(room,0,false);
  state = await poll(room,1);
  assert.equal(state.host,second.me);
  assert.equal(state.seats[first.me],null);
  delete members[first.me];
  state = await send(room,1,'auto');
  assert.equal(state.seats[second.me].auto,true);
  state = await drive(state,members);
  const third = await join(room,2);
  assert.equal(occupied(third),2);
  console.log('OK: two friends with bots, auto toggle, host departure and AI handover');
}

try {
  await lobby();
  await simultaneousAndTimed();
  await fourFriends(Number(process.argv[2] || 8));
  await twoFriends();
  console.log('OK',stats);
} finally {
  DB.close();
  Date.now=realNow;
}
