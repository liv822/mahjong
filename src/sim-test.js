'use strict';

const assert = require('node:assert/strict');

// Re-run a failing simulation with "node work/sim-test.js rounds seed".
const rounds = Number(process.argv[2] || 100);
const seed = Number(process.argv[3] || 103091);
let rng = seed >>> 0;
function random() {
  rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
  return rng / 4294967296;
}
Math.random = random;
const pick = a => a[Math.floor(random() * a.length)];
const nOf = (a, t) => a.filter(x => x === t).length;

function checkDeck(all) {
  const n = Array(28).fill(0);
  for (const t of all) {
    assert(Number.isInteger(t) && t >= 0 && t < 28, 'invalid tile ' + t);
    n[t]++;
  }
  assert.deepEqual(n, Array(28).fill(4), 'there must be four copies of each tile');
}

// Independent oracle: try nondecreasing assignments for the jokers, then
// decompose the concrete hand. Runs in the same suit cannot cross 9 to 1.
function isWinning(hand, open, jokers = true) {
  assert.equal(hand.length + 3 * open, 14);
  const n = Array(28).fill(0);
  hand.forEach(t => n[t]++);
  const wild = jokers ? n[27] : 0;
  if (jokers) n[27] = 0;

  function melds(i = 0) {
    while (i < 28 && !n[i]) i++;
    if (i === 28) return true;
    if (n[i] >= 3) {
      n[i] -= 3;
      const ok = melds(i);
      n[i] += 3;
      if (ok) return true;
    }
    if (i >= 27 || i % 9 > 6 || !n[i+1] || !n[i+2]) return false;
    n[i]--; n[i+1]--; n[i+2]--;
    const ok = melds(i);
    n[i]++; n[i+1]++; n[i+2]++;
    return ok;
  }

  function assign(left, start) {
    if (left) {
      for (let i = start; i < 27; i++) {
        n[i]++;
        const ok = assign(left - 1, i);
        n[i]--;
        if (ok) return true;
      }
      return false;
    }
    if (open === 0 && n.every(x => x % 2 === 0)) return true;
    for (let i = 0; i < 28; i++) {
      if (n[i] < 2) continue;
      n[i] -= 2;
      const ok = melds();
      n[i] += 2;
      if (ok) return true;
    }
    return false;
  }

  return assign(wild, 0);
}

require('./rules.js');
const {MJ} = globalThis;
const seats = [0,1,2,3];
const sum = array => array.reduce((a,b) => a + b, 0);
const scores = g => g.players.map(p => p.score);

function crossCheckRules() {
  const sample = (count) => {
    const hand = [];
    while (hand.length < count) {
      const t = Math.floor(random() * 28);
      if (nOf(hand,t) < 4) hand.push(t);
    }
    return hand;
  };
  for (let i = 0; i < 200000; i++) {
    const open = Math.floor(random() * 5);
    const hand = sample(14 - 3*open);
    for (const wild of [true,false]) {
      assert.equal(MJ.win(hand,open,wild), isWinning(hand,open,wild), '' + hand);
    }
  }
  rng = seed >>> 0;
  for (let i = 0; i < 30000; i++) {
    const open = Math.floor(random() * 5);
    const hand = sample(13 - 3*open);
    const expected = [], unseen = [];
    let outs = 0;
    for (let t=0; t<28; t++) {
      unseen[t] = Math.floor(random() * (5 - nOf(hand,t)));
      if (nOf(hand,t) >= 4 || !isWinning([...hand,t],open)) continue;
      expected.push(t);
      outs += unseen[t];
    }
    assert.deepEqual(MJ.waits(hand, open), expected, '' + hand);
    if (expected.length) {
      const analysis = MJ.analyze(hand,open,unseen);
      assert.equal(analysis.outs,outs);
      assert.equal(analysis.total,sum(unseen));
      assert.equal(analysis.chance,sum(unseen) ? outs/sum(unseen) : 0);
    }
  }
  console.log('OK: 400,000 win checks, 30,000 wait sets and ready-hand probabilities.');
  rng = seed >>> 0;
}
if (process.argv.includes('--oracle')) crossCheckRules();
require('./engine.js');
const {Table} = globalThis;

function expectedFactor(p, afterKong) {
  const n = Array(27).fill(0);
  for (const t of p.hand) if (t !== 27) n[t]++;
  const reds = nOf(p.hand, 27);
  const seven = p.melds.length === 0 && n.filter(x => x%2).length <= reds;
  const suit = t => Math.floor(t/9);
  const tiles = p.hand.filter(t => t !== 27).concat(p.melds.map(m => m.tile));
  const pure = tiles.every(t => suit(t) === suit(tiles[0]));
  const shifts = (seven ? n.includes(4) ? 2 : 1 : 0)
    + (reds === 0 ? 1 : 0) + (pure ? 2 : 0) + (afterKong ? 1 : 0);
  return 2 ** Math.min(shifts, 5);
}

function checkSettlement(g) {
  const {winner, delta, kong, points, factor} = g.result;
  const expected = [0,0,0,0];
  if (winner < 0) {
    assert.equal(points,0);
    assert.equal(factor,0);
    assert.deepEqual(kong,expected);
    return;
  }
  assert.equal(factor,expectedFactor(g.players[winner],g.afterKong));
  assert.equal(points,factor*10);
  for (const i of seats) {
    for (const m of g.players[i].melds) {
      const unit = {peng:0,dark:20,add:10,open:30}[m.kind];
      const payers = m.kind === 'open' ? [m.from] : seats;
      for (const j of payers) {
        expected[j] -= unit;
        expected[i] += unit;
      }
    }
  }
  assert.deepEqual(kong,expected);
  for (const i of seats) {
    expected[i] -= points;
    expected[winner] += points;
  }
  assert.deepEqual(delta,expected);
}

function check(g, prior) {
  assert.equal(g.players.length, 4);
  assert(seats.includes(g.dealer));
  assert(['act','claim','next','end'].includes(g.phase), g.phase);
  if (g.phase !== 'end') assert(seats.includes(g.turn));
  const tiles = g.wall.slice();
  g.players.forEach((p,i) => {
    const extra = (g.phase === 'act' && i === g.turn) ||
                  (g.phase === 'end' && i === g.result.winner);
    assert.equal(p.hand.length + 3*p.melds.length, 13 + Number(extra), 'hand size seat ' + i);
    assert(!p.river.includes(27), 'discarded a red dragon');
    assert(Number.isSafeInteger(p.score));
    tiles.push(...p.hand, ...p.river);
    for (const {kind, tile} of p.melds) {
      assert(['peng','open','add','dark'].includes(kind), kind);
      assert.notEqual(tile, 27);
      tiles.push(tile, tile, tile);
      if (kind !== 'peng') tiles.push(tile);
    }
  });
  checkDeck(tiles);
  assert.equal(sum(scores(g)), 4000);
  const seat = g.turn;
  const hidden = Array(28).fill(0);
  for (const t of g.wall) hidden[t]++;
  for (const i of seats) if (i !== seat) for (const t of g.players[i].hand) hidden[t]++;
  assert.deepEqual(g.unseen(seat),hidden);
  if (g.phase !== 'end') {
    assert.deepEqual(scores(g), prior);
    if (g.phase === 'act') {
      const p = g.players[g.turn];
      assert.equal(g.options().win, g.drawn && isWinning(p.hand,p.melds.length));
      assert.equal(g.afterKong, ['open', 'dark', 'add'].includes(g.event.kind));
    }
    return;
  }
  const {winner,delta} = g.result;
  assert.equal(delta.length, 4);
  assert.equal(sum(delta), 0);
  assert.deepEqual(scores(g), prior.map((s,i) => s + delta[i]));
  checkSettlement(g);
  assert.equal(g.history.length,Math.min(g.round,50));
  assert.equal(g.history[0].score,g.players[0].score);
  assert.equal(g.history[0].round,g.round);
  if (winner === -1) {
    assert.equal(g.wall.length, 0);
    assert(delta.every(x => x === 0));
  } else {
    assert(seats.includes(winner));
    const p = g.players[winner];
    assert(isWinning(p.hand, p.melds.length), 'winner not valid: ' + p.hand);
  }
}

const stats = {games:0, turns:0, wins:[0,0,0,0], draws:0, claims:0, passes:0,
               peng:0, open:0, dark:0, add:0, rejectedHu:0};

function options(g, claim) {
  const opts = g.options();
  const p = g.players[0];
  const {hand, melds} = p;
  if (!claim && opts.win) assert(isWinning(hand, melds.length), 'false player win option');
  for (const t of opts.kongs) {
    assert(g.wall.length && t !== 27, 'illegal kong');
    if (claim) assert.equal(nOf(hand,t), 3);
    else assert(nOf(hand, t) === 4 || (nOf(hand,t) === 1 && melds.some(
      m => m.kind === 'peng' && m.tile === t)), 'missing kong tiles');
  }
  return opts;
}

function play(g, n) {
  const opts = options(g,false);
  const p = g.players[0];
  const legal = p.hand.filter(t => t !== 27);
  if (opts.win && (n % 5 !== 4 || !legal.length)) return g.action('win');
  if (opts.win) stats.rejectedHu++;
  if (opts.kongs.length && random() < .96) return g.action('kong', pick(opts.kongs));
  assert(legal.length, 'no discard or win available');
  const t = n % 3 === 0 ? pick(legal) : MJ.choose(p.hand.slice(), p.melds.length);
  assert(legal.includes(t), 'invalid suggested discard ' + t);
  return g.discard(p.hand.indexOf(t));
}

function claim(g,n) {
  stats.claims++;
  const opts = options(g,true);
  assert(opts.peng || opts.kongs.length, 'empty claim');
  assert(!opts.win, 'win on discard');
  if (n % 4 !== 3) {
    if (opts.kongs.length) return g.action('kong', opts.kongs[0]);
    if (opts.peng) return g.action('peng');
  }
  stats.passes++;
  return g.action('pass');
}

function fixture(hand, melds=[], {offered, next}={}) {
  const g = new Table();
  g.start();
  // Put the four red dragons at the start to keep them out of synthetic rivers.
  const pool = Array.from({length:112},(_,i) => ((i>>2)+27)%28);
  const use = t => {
    const at = pool.indexOf(t);
    assert(at >= 0, 'invalid fixture');
    pool.splice(at,1);
  };
  hand.forEach(use);
  for (const m of melds) for (let i=0; i<(m.kind==='peng'?3:4); i++) use(m.tile);
  if (offered !== undefined) use(offered);
  if (next !== undefined) use(next);
  Object.assign(g.players[0], {hand, melds});
  for (const p of g.players.slice(1)) p.hand = pool.splice(0,13);
  g.wall = pool;
  if (next !== undefined) g.wall.push(next);
  if (offered !== undefined) {
    g.players[3].river.push(offered);
    g.turn = 3;
    g.phase = 'next';
    g.last = {i:3,tile:offered};
    g.drawn = false;
  }
  check(g,[1000,1000,1000,1000]);
  return g;
}

function directedTests() {
  const initial = [1000,1000,1000,1000];
  const peng = tile => ({kind:'peng',tile,from:3});
  const base = [0,1,2,3,4,5,6,7,8,9,9,9,18];
  const luxury = [0,0,0,0,1,1,2,2,3,3,4,4,5,5];
  for (const [hand, factor] of [
    [[...base,27], 1],
    [[...base,18], 2],
    [[0,0,2,2,6,6,9,9,15,15,22,22,25,27], 2],
    [[0,0,2,2,6,6,9,9,15,15,22,22,25,25], 4],
    [[0,0,0,0,2,2,9,9,15,15,22,22,25,27], 4],
    [[0,0,0,27,2,2,9,9,15,15,22,22,25,25], 2],
    [[0,0,2,2,9,9,15,15,22,22,27,27,27,27], 2],
    [luxury, 32]
  ]) {
    const g = fixture(hand);
    assert(g.action('win'));
    check(g,initial);
    assert.equal(g.result.factor,factor);
    assert.equal(g.action('win'),false);
    assert.equal(g.step(),false);
    assert.equal(g.discard(0),false);
    check(g,initial);
  }
  assert.equal(new Table().odds(luxury,[],true).factor,32);

  const ten = [1,2,3,4,5,6,7,7,7,8];
  for (const [kind, g, expected] of [
    ['dark',fixture([0,0,0,0,...ten],[],{next:8}), [540,-180,-180,-180]],
    ['open',fixture([0,0,0,...ten],[],{offered:0,next:8}), [510,-160,-160,-190]],
    ['add',fixture([0,...ten],[peng(0)],{next:8}), [510,-170,-170,-170]]
  ]) {
    if (kind === 'open') {
      assert(g.step());
      assert.equal(g.phase,'claim');
      assert.equal(g.action('win'),false);
      assert.equal(g.action('kong',1),false);
    }
    const before = g.wall.length;
    assert(g.action('kong',0));
    assert.equal(g.wall.length,before-1);
    assert.equal(g.players[0].melds[0].kind,kind);
    assert.equal(g.players[0].hand.at(-1),8);
    assert.equal(g.options().win,true);
    check(g,initial);
    assert(g.action('win'));
    assert.deepEqual(g.result.delta,expected);
    check(g,initial);
  }

  // Don't allow a peng that would leave only protected red dragons.
  const g = fixture([1,1,27,27],[peng(2),peng(3),peng(4)],{offered:1});
  assert.equal(g.claims(0).peng,false);
  assert(g.step());
  assert.equal(g.phase,'act');
  check(g,initial);
  const reds = fixture([27,27],[peng(1),peng(2),peng(3),peng(4)]);
  assert.equal(reds.discard(0),false);
  assert.equal(reds.discard(1),false);
  assert(reds.action('win'));
  check(reds,initial);

  const pass = fixture([1,1,3,3],[peng(2),peng(4),peng(6)],{offered:1});
  assert(pass.step() && pass.action('pass'));
  assert.equal(pass.drawn,true);
  assert.equal(pass.players[3].river.length,1);
  check(pass,initial);
  const take = fixture([1,1,3,3],[peng(2),peng(4),peng(6)],{offered:1});
  assert(take.step() && take.action('peng'));
  assert.equal(take.players[3].river.length,0);
  assert.equal(take.action('win'),false);
  check(take,initial);
  assert(take.discard(0));
  check(take,initial);

  const empty = fixture([0,0,0,0,1,2,3,5,6,7,9],[{kind:'dark',tile:8}]);
  empty.players[2].river.push(...empty.wall);
  empty.wall.length = 0;
  assert.equal(empty.action('kong',0),false);
  assert.equal(empty.action('win'),false);
  assert.equal(empty.discard(-1),false);
  assert.equal(empty.discard(99),false);
  assert(empty.discard(10) && empty.step());
  assert.equal(empty.result.winner,-1);
  check(empty,initial);
  rng = seed >>> 0;
  console.log('OK: targeted scoring, kongs, claims, protected red dragons and drawn rounds.');
}

function simulate() {
  const g = new Table();
  let prior = [1000,1000,1000,1000];
  let dealer = 0;
  for (let n=0; n<rounds; n++) {
    const state = rng;
    try {
      g.level = n%3;
      g.start();
      assert.equal(g.round, n + 1);
      assert.equal(g.dealer, dealer);
      assert.equal(g.turn, dealer);
      assert.equal(g.phase, 'act');
      assert.equal(g.wall.length, 59);
      assert(g.players.every(p => !p.river.length && !p.melds.length));
      check(g, prior);
      let steps = 0;
      while (g.phase !== 'end') {
        assert(++steps < 400, 'round stalled');
        stats.turns++;
        let ok;
        if (g.phase === 'claim') ok = claim(g,n);
        else if (g.phase === 'act' && g.turn === 0) ok = play(g,n);
        else ok = g.step();
        assert.equal(ok,true);
        check(g, prior);
      }
      prior = scores(g);
      const w = g.result.winner;
      dealer = w === -1 ? (dealer + 1) % 4 : w;
      for (const p of g.players) for (const m of p.melds) stats[m.kind]++;
      if (w === -1) stats.draws++;
      else stats.wins[w]++;
      stats.games++;
    } catch (e) {
      console.error({seed,round:n+1,state,g:JSON.stringify(g)});
      throw e;
    }
  }
}

directedTests();
simulate();
console.log({seed,...stats});
