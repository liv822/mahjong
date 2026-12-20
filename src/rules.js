// 红中麻将 · 胡牌、向听与进张分析。牌号为 0–8 万、9–17 筒、18–26 条、27 中。
(() => {
  'use strict';
  const RED = 27;
  const weights = Array.from({length: 27}, (_, i) => 5 ** (i % 9));

  // 每门用九位五进制数编码。下标 2m+p 的值表示凑 m 组牌、p 对将时
  // 最多能保留几张原牌。允许残缺的组，缺口可由红中或将来摸进的牌补齐。
  const empty = Array(10).fill(0);
  const cache = new Map([[0, empty]]);
  function profile(key) {
    const known = cache.get(key);
    if (known) return known;
    let unit = 1, digits = key;
    while (digits % 5 === 0) { unit *= 5; digits /= 5; }
    const first = digits % 5;
    const next = Math.floor(digits / 5) % 5;
    const last = Math.floor(digits / 25) % 5;
    const rest = key - unit;
    const one = profile(rest);
    const out = one.slice();  // 舍弃最左一张
    function use(group, count, canPair) {
      for (let i = 2; i < 10; i++) {
        out[i] = Math.max(out[i], group[i - 2] + count);
      }
      if (canPair) {
        for (let i = 1; i < 10; i += 2) out[i] = Math.max(out[i], group[i - 1] + count);
      }
    }
    use(one, 1, true);
    if (first >= 2) use(profile(rest - unit), 2, true);
    if (first >= 3) use(profile(rest - 2 * unit), 3, false);
    if (next) use(profile(rest - 5 * unit), 2, false);
    if (last) use(profile(rest - 25 * unit), 2, false);
    if (next && last) use(profile(rest - 30 * unit), 3, false);
    if (cache.size >= 50000) { cache.clear(); cache.set(0, empty); }
    cache.set(key, out);
    return out;
  }

  // 两门合并时，只有一门能拿到将牌名额。
  function merge(a, b, limit) {
    if (a === empty) return b;
    if (b === empty) return a;
    const out = [];
    for (let n = 0; n <= limit; n += 2) {
      let no = 0, yes = 0;
      for (let i = 0; i <= n; i += 2) {
        no = Math.max(no, a[i] + b[n-i]);
        yes = Math.max(yes, a[i+1] + b[n-i], a[i] + b[n-i+1]);
      }
      out.push(no, yes);
    }
    return out;
  }

  function make(hand, open, wild) {
    if (!hand || !Number.isInteger(open) || open < 0 || open > 4) return null;
    const h = {counts: Array(28).fill(0), keys: [0,0,0], wild, open, pairs: 0, size: 0};
    for (const t of hand) {
      if (!Number.isInteger(t) || t < 0 || t > RED || h.counts[t] === 4) return null;
      change(h, t, 1);
    }
    return h;
  }
  function change(h, t, delta) {
    const c = h.counts[t] += delta;
    if (t !== RED) h.keys[Math.floor(t/9)] += delta * weights[t];
    if (t !== RED || !h.wild) {
      if (delta === 1 ? c % 2 === 0 : c % 2 === 1) h.pairs += delta;
    }
    h.size += delta;
  }

  // 四张同牌按两对算。每对缺的另一张均能用一张红中补足。
  function sevenDistance(h) {
    const jokers = h.wild ? h.counts[RED] : 0;
    return Math.max(13 - h.size, 6 - h.pairs - jokers);
  }
  function distance(h) {
    const budget = 2 * (4 - h.open) + 1;
    const [a, b, c] = h.keys;
    const x = merge(profile(a), profile(b), budget);
    const y = h.wild ? profile(c) : merge(profile(c), profile(h.counts[RED]), budget);
    let kept = 0;
    for (let i = 0; i <= budget; i++) kept = Math.max(kept, x[i] + y[budget-i]);
    const ordinary = 13 - 3*h.open - kept - (h.wild ? h.counts[RED] : 0);
    return h.open ? ordinary : Math.min(ordinary, sevenDistance(h));
  }
  function shanten(hand, open = 0, wild = true) {
    const h = make(hand, open, wild);
    if (!h || ![13,14].includes(h.size + 3*open)) return Infinity;
    const d = distance(h);
    // 不启用红中时，四张同牌不能靠摸到第五张凑刻子和将。
    if (!wild && d === 0 && h.size + 3*open === 13 &&
        h.counts.includes(4) && !improving(h, 0).tiles.length) return 1;
    return d;
  }
  function win(hand, open = 0, wild = true) {
    return shanten(hand, open, wild) === -1;
  }
  function seven(hand, wild = true) {
    const h = make(hand, 0, wild);
    return !!h && h.size === 14 && sevenDistance(h) === -1;
  }
  function improving(h, current, remaining) {
    const tiles = [];
    let outs = 0;
    for (let t = 0; t <= RED; t++) {
      if (h.counts[t] >= 4) continue;
      change(h, t, 1);
      const better = distance(h) < current;
      change(h, t, -1);
      if (better) {
        tiles.push(t);
        if (remaining) outs += remaining[t];
      }
    }
    return {tiles, outs};
  }
  function waits(hand, open = 0, wild = true) {
    const h = make(hand, open, wild);
    if (!h || h.size + 3*open !== 13 || distance(h) !== 0) return [];
    return improving(h, 0).tiles;
  }
  function remainingCounts(h, unseen) {
    return h.counts.map((v,t) => Math.max(0, Math.min(4 - v, unseen?.[t] ?? 4)));
  }
  // 传入打牌后手牌。unseen 表示扣除自己的手牌和所有明牌后的未见张数。
  function analyze(hand, open = 0, unseen = null) {
    const h = make(hand, open, true);
    if (!h || h.size + 3*open !== 13) return null;
    const current = distance(h);
    const remaining = remainingCounts(h, unseen);
    const {tiles, outs} = improving(h, current, remaining);
    const total = remaining.reduce((sum, v) => sum + v, 0);
    return {shanten: current, tiles, outs, total, chance: total ? outs / total : 0};
  }

  // 先比向听，再比剩余进张数。同样的进张数下，保留对子、相邻牌和中张。
  function support(h, t) {
    const pos = t % 9;
    let value = 5 * (h.counts[t] - 1) + Math.min(pos, 8 - pos) * 0.25;
    for (const offset of [-2,-1,1,2]) {
      if (pos + offset >= 0 && pos + offset <= 8 && h.counts[t + offset]) {
        value += Math.abs(offset) === 1 ? 3 : 1;
      }
    }
    return value;
  }
  function choose(hand, open = 0, unseen = null) {
    const h = make(hand, open, true);
    if (!h || h.size + 3*open !== 14) return -1;
    const remaining = remainingCounts(h, unseen);
    const options = [];
    let best = Infinity;
    for (let t = 0; t < RED; t++) {
      if (!h.counts[t]) continue;
      change(h, t, -1);
      const d = distance(h);
      change(h, t, 1);
      if (d < best) { best = d; options.length = 0; }
      if (d === best) options.push(t);
    }
    let answer = -1, bestOuts = -1, leastSupport = Infinity;
    for (const t of options) {
      change(h, t, -1);
      const {outs} = improving(h, best, remaining);
      change(h, t, 1);
      const links = support(h, t);
      if (outs > bestOuts || (outs === bestOuts && links < leastSupport)) {
        answer = t;
        bestOuts = outs;
        leastSupport = links;
      }
    }
    return answer;
  }

  globalThis.MJ = Object.freeze({win, seven, waits, shanten, choose, analyze});
})();
