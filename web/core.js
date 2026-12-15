"use strict";
const Wing = (() => {
  const ok = (value, message) => {
    if (!value) throw Error(message);
  };
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  function normalize({ roles, crew, ready, closed = [], packs, seconds }) {
    ok(Array.isArray(roles) && int(roles.length, 1, 64), "请输入 1 到 64 个上场时段。");
    ok(int(crew, 1, 8) && int(ready, 0, 12), "换麦工位为 1 到 8，提前量为 0 到 12 格。");
    ok(int(packs, 1, 64), "可用麦克风数量为 1 到 64。");
    ok(int(seconds, 10, 600), "每格时长为 10 到 600 秒。");
    const scenes = roles
      .map((r, k) => {
        ok(
          r &&
            typeof r.person === "string" &&
            r.person.trim() &&
            Array.from(r.person).length <= 20 &&
            !/[\n\r\t,，]/.test(r.person),
          `第 ${k + 1} 行需要 1 到 20 个字的演员代号。`,
        );
        ok(
          int(r.start, 0, 119) && int(r.end, r.start + 1, 120),
          `第 ${k + 1} 行的时间应为 0 到 120 的整数，结束必须晚于开始。`,
        );
        return { person: r.person.trim(), start: r.start, end: r.end, id: k + 1 };
      })
      .sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id);
    const last = new Map();
    for (const s of scenes) {
      ok(!last.has(s.person) || last.get(s.person) <= s.start, `演员「${s.person}」有重叠时段，请先合并。`);
      last.set(s.person, s.end);
    }
    const horizon = Math.max(...scenes.map((r) => r.end));
    ok(
      Array.isArray(closed) && closed.every((t) => int(t, 0, horizon - 1)),
      "有暂停工位的格子超出了演出范围。",
    );
    return {
      scenes,
      crew,
      ready,
      closed: [...new Set(closed)].sort((a, b) => a - b),
      packs,
      seconds,
      horizon,
    };
  }
  function network(count) {
    const list = Array.from({ length: count }, () => []);
    function edge(i, j, cap, cost = 0) {
      const a = { from: i, to: j, residual: cap, capacity: cap, cost },
        b = { from: j, to: i, residual: 0, capacity: 0, cost: -cost };
      a.reverse = b;
      b.reverse = a;
      list[i].push(a);
      list[j].push(b);
      return a;
    }
    // Successive shortest augmenting paths. A reverse arc can revise an earlier handoff.
    function augment(source, sink) {
      const prev = Array(count),
        dist = Array(count).fill(Infinity),
        queue = [source],
        waiting = new Uint8Array(count);
      dist[source] = 0;
      for (let i = 0; i < queue.length; i++) {
        const u = queue[i];
        waiting[u] = 0;
        for (const a of list[u]) {
          if (a.residual === 0 || dist[a.to] <= dist[u] + a.cost) continue;
          dist[a.to] = dist[u] + a.cost;
          prev[a.to] = a;
          if (!waiting[a.to]) {
            waiting[a.to] = 1;
            queue.push(a.to);
          }
        }
      }
      if (!prev[sink]) {
        const cut = [];
        list.forEach((edges, u) => {
          if (dist[u] !== Infinity)
            for (const e of edges)
              if (e.capacity && dist[e.to] === Infinity)
                cut.push({ from: u, to: e.to, capacity: e.capacity });
        });
        return { done: true, cut };
      }
      for (let v = sink; v !== source; ) {
        const a = prev[v];
        a.residual--;
        a.reverse.residual++;
        v = a.from;
      }
      return { done: false, cost: dist[sink] };
    }
    return { edge, augment };
  }
  function solve(config) {
    const problem = normalize(config);
    const { scenes, crew, ready, closed, packs, horizon: h } = problem;
    const n = scenes.length,
      source = 2 * (n + h),
      sink = source + 1;
    const { edge, augment } = network(sink + 1);
    const connections = [],
      arrivals = [],
      leaves = [];
    const penalty = n * h + 1;
    for (let i = 0; i < n; i++) {
      edge(source, i, 1);
      edge(n + i, sink, 1);
      for (let j = i + 1; j < n; j++)
        if (scenes[i].end <= scenes[j].start && scenes[i].person === scenes[j].person)
          connections.push({ i, j, arc: edge(i, n + j, 1) });
    }
    for (let t = 0; t < h; t++) {
      if (closed.includes(t)) continue;
      const before = 2 * n + t,
        after = before + h;
      edge(before, after, crew, penalty + t);
      for (let i = 0; i < n; i++) {
        if (scenes[i].end <= t) arrivals.push({ t, index: i, arc: edge(i, before, 1) });
        if (t + 1 + ready <= scenes[i].start) leaves.push({ t, index: i, arc: edge(after, n + i, 1) });
      }
    }
    function snapshot() {
      const next = new Map(),
        prev = new Set(),
        slots = Array.from({ length: h }, () => []);
      for (const { i, j, arc } of connections)
        if (!arc.residual) {
          next.set(i, { index: j, slot: null });
          prev.add(j);
        }
      for (const { t, index, arc } of arrivals) if (!arc.residual) slots[t].push(index);
      const used = Array(h).fill(0);
      for (const { t, index, arc } of leaves)
        if (!arc.residual) {
          const i = slots[t][used[t]++];
          next.set(i, { index, slot: t });
          prev.add(index);
        }
      const paths = [],
        transfers = [];
      for (let i = 0; i < n; i++) {
        if (prev.has(i)) continue;
        const path = [],
          unit = paths.length + 1;
        for (let k = i; k !== undefined; ) {
          const link = next.get(k);
          path.push(k);
          if (link && link.slot !== null) transfers.push({ unit, t: link.slot, from: k, to: link.index });
          k = link?.index;
        }
        paths.push(path);
      }
      transfers.sort((a, b) => a.t - b.t || a.unit - b.unit);
      return { paths, transfers, used, units: paths.length, count: transfers.length };
    }
    const byPacks = Array(n + 1).fill(null);
    let cut,
      flow = 0,
      cost = 0;
    while (true) {
      const row = snapshot();
      ok(row.units === n - flow && row.count === Math.floor(cost / penalty), "交接路径与费用不一致。");
      byPacks[row.units] = row;
      const a = augment(source, sink);
      if (a.done) {
        cut = a.cut;
        break;
      }
      cost += a.cost;
      flow++;
    }
    const minimum = n - flow,
      feasible = minimum <= packs;
    const cap = Math.min(n, Math.max(minimum, packs));
    let chosen = byPacks[minimum];
    for (let m = minimum + 1; m <= cap; m++) if (byPacks[m].count < chosen.count) chosen = byPacks[m];
    const overlap = Math.max(
      ...Array.from({ length: h }, (_, t) => scenes.filter((r) => r.start <= t && r.end > t).length),
    );
    const certificate = { links: flow, cut, capacity: cut.reduce((s, c) => s + c.capacity, 0), n, h };
    return { ...problem, chosen, minimum, feasible, byPacks, overlap, certificate };
  }
  function parse(text) {
    return text
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .map((s, i) => {
        const row = s.split(/[,，\t]/).map((x) => x.trim());
        ok(
          row.length === 3 && row.slice(1).every((t) => /^\d+$/.test(t)),
          `第 ${i + 1} 行请填写 演员,开始格,结束格。`,
        );
        return { person: row[0], start: Number(row[1]), end: Number(row[2]) };
      });
  }
  function clock(t, seconds) {
    const s = t * seconds;
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  return { solve, parse, clock, normalize };
})();
if (typeof module !== "undefined") module.exports = Wing;
