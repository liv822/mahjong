'use strict';
const assert = require('node:assert/strict');
require('./rules.js');
const {win, seven, shanten, waits, choose, analyze} = globalThis.MJ;
const RED = 27;
const all = Array.from({length: 28}, (_, i) => i);
const tally = tiles => {
  const out = Array(28).fill(0);
  for (const t of tiles) out[t]++;
  return out;
};

// Classic, seven pairs, two pairs in a quad, honor without wild substitution.
const complete = [0,1,2, 6,7,8, 9,9,9, 20,21,22, 26,26];
assert(win(complete));
assert(!win(complete.slice(1)));
assert(!win(complete,1));
assert(!win([...complete.slice(0,-1),-1]));
assert(!win([...complete.slice(0,-1),28]));
assert(!win([5,5,5,5,5],3));
assert(!seven(complete));
assert(seven([1,1,1,1,4,4,7,7,9,9,18,18,22,22]));
assert(seven([1,1,1,1,4,4,7,7,9,9,18,27,22,27]));
assert(!seven([1,1,1,1,4,4,7,7,9,9,18,27,22,27], false));
assert(seven([1,1,1,1,4,4,7,7,9,9,18,18,27,27], false));
assert(win([3,4,5,27,27],3,false));
assert(win([1,1,27,27,27],3,false));
assert(!win([1,1,7,8,27],3,false));
assert(win([1,1,7,8,27],3));
assert(!win([1,1,8,9,27],3));
assert(!win([1,1,17,18,27],3));
assert(win([4,27,27,27,27],3));
assert.equal(choose([27,27],4),-1);
assert.deepEqual(waits([27],4),all);
assert.deepEqual(waits([27],4,false),[27]);
assert.deepEqual(waits([8,8,8,8],3),[27]);
assert.deepEqual(waits([8,8,8,8],3,false),[]);
assert.equal(shanten(complete),-1);
assert.equal(shanten([0,3,6,9,12,15,18,21,24,1,4,7,10]),4);
assert.equal(shanten([1],4),0);
assert.equal(analyze([27],4).chance,1);

const ready = [0,1,2,9,10,11,18,19,20,12,13,23,23];
assert.deepEqual(waits(ready),[11,14,27]);
assert.deepEqual(analyze(ready),{shanten:0,tiles:[11,14,27],outs:11,total:99,chance:11/99});
assert.equal(choose([...ready,25]),25);
const dead = Array(28).fill(0);
assert.equal(analyze(ready,0,dead).chance,0);
const twoWaits = [0,1,2,3,4,5,6,7,8,9,10,11,17,25];
const only17 = Array(28).fill(0); only17[17] = 1;
const only25 = Array(28).fill(0); only25[25] = 2;
assert.equal(choose(twoWaits,0,only17),25);
assert.equal(choose(twoWaits,0,only25),17);

// Independent oracle. Consume either a pair, a triplet or a run containing the
// first tile. Each failed branch restores the hand before trying the next.
function exact(hand, open, wild) {
  const c = tally(hand);
  if (c.some(n => n > 4)) return false;
  const j = wild ? c[RED] : 0;
  if (wild) c[RED] = 0;
  if (!open && c.filter(n=>n%2===1).length <= j) return true;
  function visit(start, needPair, jokers) {
    let t = start;
    while (t < 28 && !c[t]) t++;
    if (t === 28) return true;
    for (let k = needPair ? 2 : 3; k <= 3; k++) {
      const used = Math.min(k, c[t]);
      if (k - used > jokers) continue;
      c[t] -= used;
      if (visit(t, needPair && k !== 2, jokers - k + used)) return true;
      c[t] += used;
    }
    if (t === RED) return false;
    const suit = t - t % 9;
    for (let i = Math.max(t - 2, suit); i <= Math.min(t, suit + 6); i++) {
      const a = Number(c[i] > 0), b = Number(c[i+1] > 0), d = Number(c[i+2] > 0);
      const cost = 3 - a - b - d;
      if (cost > jokers) continue;
      c[i] -= a; c[i+1] -= b; c[i+2] -= d;
      if (visit(t, needPair, jokers - cost)) return true;
      c[i] += a; c[i+1] += b; c[i+2] += d;
    }
    return false;
  }
  return visit(0,true,j);
}

let seed = 5309;
function roll(max) {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return Math.floor(max * seed / 4294967296);
}
function sample(n, red, kinds) {
  const h = Array(Math.min(red,n)).fill(RED);
  const c = tally(h);
  while (h.length < n) {
    const t = roll(kinds);
    if (c[t] < 4) { h.push(t); c[t]++; }
  }
  return h;
}

let tests = 0;
for (let i = 0; i < 5000; i++) {
  const open = roll(5);
  const h = sample(13 - open*3, roll(5), roll(2) ? 9 : 27);
  for (const wild of [true, false]) {
    const valid = all.filter(t => exact([...h,t],open,wild));
    assert.deepEqual(waits(h,open,wild),valid,JSON.stringify({h,open,wild}));
    assert.equal(shanten(h,open,wild) === 0,valid.length > 0,JSON.stringify({h,open,wild}));
    tests += 28;
    const t = roll(28);
    assert.equal(win([...h,t],open,wild),valid.includes(t));
  }
}

// For every candidate discard inspect every possible improvement. Verify that
// the AI minimizes shanten, then maximizes available copies, without mutation.
const bench = [];
for (let i = 0; i < 1200; i++) {
  const open = roll(5);
  const hand = Object.freeze(sample(14-3*open,roll(3),27));
  const c = tally(hand);
  const remaining = Object.freeze(c.map(n => roll(5-n)));
  const chosen = choose(hand,open,remaining);
  const values = new Map();
  for (const t of new Set(hand)) {
    if (t === RED) continue;
    const rest = hand.slice();
    rest.splice(rest.indexOf(t),1);
    const d = shanten(rest,open);
    const better = all.filter(v => shanten([...rest,v],open) < d);
    const outs = better.reduce((n,v) => n+remaining[v],0);
    const state = analyze(rest,open,remaining);
    assert.equal(state.shanten,d);
    assert.deepEqual(state.tiles,better);
    assert.equal(state.outs,outs);
    if (!d) assert.deepEqual(better,waits(rest,open));
    values.set(t,outs - 113*d);
  }
  if (values.size) {
    assert.equal(Math.max(...values.values()),values.get(chosen));
    assert.equal(shanten(hand,open),win(hand,open) ? -1 : shanten(hand.filter((_,n) => n!==hand.indexOf(chosen)), open));
  } else assert.equal(chosen,-1);
  bench.push(sample(14,roll(3),27));
}
const start = performance.now();
const iterations = bench.length * 10;
for (let i = 0; i < iterations; i++) choose(bench[i % bench.length]);
const duration = performance.now() - start;
console.log('Passed',tests,'draw comparisons,',bench.length,'AI decisions,',iterations,'bench calls,',(duration/iterations).toFixed(3),'ms/decision');
