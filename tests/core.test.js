"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../web/core");
const fixture = {
  crew: 1,
  packs: 5,
  seconds: 60,
  ready: 1,
  roles: W.parse(`阿澈,0,5
林岚,0,6
南星,1,5
沈舟,2,6
小夏,8,12
方禾,8,14
小满,8,13
南星,8,12
何夕,15,20
阿澈,15,19
林岚,16,20
沈舟,17,21
小夏,23,27
南星,23,29
方禾,24,29
何夕,25,30`),
};
function brute(config) {
  const { scenes, crew, ready, horizon, closed } = W.normalize(config);
  const use = Array(horizon).fill(0),
    best = Array(scenes.length + 1).fill(Infinity);
  const ends = [];
  function go(i, changes) {
    if (i === scenes.length) {
      best[ends.length] = Math.min(changes, best[ends.length]);
      return;
    }
    const next = scenes[i];
    ends.push(next);
    go(i + 1, changes);
    ends.pop();
    for (let j = 0; j < ends.length; j++) {
      const old = ends[j];
      if (old.end > next.start) continue;
      ends[j] = next;
      if (next.person === old.person) go(i + 1, changes);
      else
        for (let t = old.end; t + 1 + ready <= next.start; t++) {
          if (closed.includes(t) || use[t] >= crew) continue;
          use[t]++;
          go(i + 1, changes + 1);
          use[t]--;
        }
      ends[j] = old;
    }
  }
  go(0, 0);
  return best;
}
function replay(plan) {
  const { scenes, crew, horizon, ready, closed, certificate } = plan;
  assert.equal(certificate.capacity, certificate.links);
  assert.equal(plan.minimum, scenes.length - certificate.capacity);
  for (const q of plan.byPacks.filter(Boolean)) {
    assert.deepEqual(
      q.paths.flat().sort((a, b) => a - b),
      scenes.map((_, i) => i),
    );
    const used = Array(horizon).fill(0);
    let count = 0;
    q.paths.forEach((path, index) => {
      for (let k = 1; k < path.length; k++) {
        const from = path[k - 1],
          to = path[k],
          a = scenes[from],
          b = scenes[to];
        assert.ok(a.end <= b.start);
        if (a.person === b.person) continue;
        count++;
        const t = q.transfers.find((r) => r.from === from && r.to === to && r.unit === index + 1).t;
        assert.ok(t >= a.end && t + 1 + ready <= b.start && !closed.includes(t));
        assert.ok(++used[t] <= crew);
      }
    });
    assert.deepEqual(q.used, used);
    assert.equal(count, q.count);
  }
}
test("small schedules against exhaustive path assignment and staff-slot search", () => {
  let seed = 95327;
  const random = (n) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  for (let run = 0; run < 240; run++) {
    const roles = [];
    for (let j = 0; j < 6; j++) {
      const start = random(8),
        end = start + 1 + random(2);
      let person = "P" + random(4);
      if (roles.some((r) => r.person === person && r.end > start && r.start < end)) person = "U" + j;
      roles.push({ person, start, end });
    }
    const config = {
      roles,
      crew: 1 + random(2),
      ready: random(3),
      seconds: 45,
      packs: 1 + random(6),
      closed: random(2) ? [random(3)] : [],
    };
    config.closed = config.closed.filter((t) => roles.some((r) => r.end > t));
    const expected = brute(config),
      plan = W.solve(config);
    assert.deepEqual(
      plan.byPacks.map((q) => (q ? q.count : Infinity)),
      expected,
    );
    assert.equal(plan.minimum, expected.findIndex(Number.isFinite));
    const limit = Math.max(config.packs, plan.minimum);
    assert.equal(plan.chosen.count, Math.min(...expected.slice(1, limit + 1)));
    replay(plan);
  }
});
test("one additional desk lowers the minimum and one closing raises it", () => {
  const main = W.solve(fixture);
  assert.equal(main.overlap, 4);
  assert.equal(main.minimum, 5);
  assert.deepEqual(
    main.byPacks.slice(5, 9).map((q) => q.count),
    [7, 4, 1, 0],
  );
  assert.equal(W.solve({ ...fixture, crew: 2 }).minimum, 4);
  const short = W.solve({ ...fixture, closed: [5] });
  assert.equal(short.minimum, 6);
  assert.equal(short.feasible, false);
  replay(main);
  replay(short);
});
test("names, half-open intervals and invalid times", () => {
  const roles = W.parse("安，0，2\n安\t2\t4");
  assert.equal(W.solve({ ...fixture, roles }).minimum, 1);
  assert.throws(() => W.solve({ ...fixture, roles: W.parse("安,0,2\n安,1,4") }));
  assert.throws(() => W.solve({ ...fixture, roles: W.parse("安,0,121") }));
  assert.throws(() => W.parse("A,1.5,3"));
  assert.throws(() => W.solve({ ...fixture, closed: [120] }));
  assert.equal(W.clock(90, 90), "135:00");
});
