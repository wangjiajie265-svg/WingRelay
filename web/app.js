"use strict";
const $ = (id) => document.getElementById(id);
const source = `阿澈,0,5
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
何夕,25,30`;
const palette = [
  "#ff926b",
  "#8ecbfb",
  "#dac1f8",
  "#bce087",
  "#ffcf71",
  "#6dddd1",
  "#ffa2bc",
  "#e6ee91",
  "#c1c4f8",
];
const rowName = (i) => "M" + String(i).padStart(2, "0");
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let config, plan;
const time = (t) => Wing.clock(t, plan.seconds);
function dropdown(id, min, max) {
  $(id).innerHTML = Array.from({ length: max - min + 1 }, (_, i) => `<option>${i + min}</option>`).join("");
}
dropdown("packs", 1, 64);
dropdown("ready", 0, 12);
dropdown("crew", 1, 8);
const controlKeys = ["packs", "ready", "crew", "seconds"];
function demo() {
  update({
    title: "春夜来信 · 彩排场",
    roles: Wing.parse(source),
    crew: 1,
    ready: 1,
    closed: [],
    seconds: 60,
    packs: 5,
  });
}
function update(next) {
  if (typeof next.title !== "string" || !next.title.trim() || next.title.length > 42)
    throw Error("请填写不超过 42 字的演出名称。");
  const solution = Wing.solve(next);
  config = {
    title: next.title.trim(),
    roles: next.roles.map(({ person, start, end }) => ({ person: person.trim(), start, end })),
    closed: solution.closed,
  };
  for (const k of controlKeys) {
    config[k] = solution[k];
    $(k).value = solution[k];
  }
  plan = solution;
  render();
}
function render() {
  const {
    scenes,
    chosen,
    overlap,
    minimum,
    packs,
    feasible,
    crew,
    horizon: h,
    closed,
    byPacks,
    certificate: c,
  } = plan;
  $("title").textContent = config.title;
  $("numbers").innerHTML = [
    ["同时登台", overlap, "人"],
    ["最少用麦", minimum, "支"],
    ["方案交接", chosen.count, "次"],
  ]
    .map(([label, num, unit]) => `<div><span>${label}</span><strong>${num}</strong> ${unit}</div>`)
    .join("");
  $("status").classList.toggle("short", !feasible);
  $("status").textContent = feasible
    ? `本场使用 ${chosen.units} 支，另有 ${packs - chosen.units} 支空闲。每个工位换一次麦需 ${config.seconds} 秒，提前 ${plan.ready * config.seconds} 秒就绪。`
    : `设备不足，还差 ${minimum - packs} 支。下方是借齐 ${minimum} 支后的预案。`;
  $("duration").textContent = `${time(h)}　/　${scenes.length} 个时段`;
  $("changes").textContent = chosen.count + " 次";
  const names = [...new Set(scenes.map((r) => r.person))];
  const at = (t) => (100 * t) / h + "%";
  const positions = (a, b) => `left:${at(a)};width:${at(b - a)};`;
  const critical = [];
  let bars = `<div class="lane axis"><div>格 / 分秒</div><div class="track">`;
  for (let i = 0; i <= h; i += Math.max(1, Math.round(h / 8))) {
    if (i > 0 && i > h - Math.max(1, h / 12)) break;
    bars += `<span style="left:${at(i)}">${i}<br>${time(i)}</span>`;
  }
  bars += `<span class="end">${h}<br>${time(h)}</span></div></div>`;
  for (const [j, path] of chosen.paths.entries()) {
    const id = rowName(j + 1);
    bars += `<div class="lane"><div>${id}</div><div class="track">`;
    path.forEach((k, index) => {
      const s = scenes[k],
        label = escape(s.person);
      const tint = palette[names.indexOf(s.person) % palette.length];
      const note = `${id}　${label}　${time(s.start)} — ${time(s.end)}`;
      if (index) {
        const previous = path[index - 1],
          end = scenes[previous].end;
        const swap = chosen.transfers.find((t) => t.to === k);
        if (!swap && end < s.start)
          bars += `<i class="held" style="${positions(end, s.start)}border-color:${tint}"></i>`;
        if (swap) {
          const hint = `${id}　${time(swap.t)} 换麦　${escape(scenes[previous].person)} → ${label}`;
          bars += `<button class="swap" style="${positions(swap.t, swap.t + 1)}" title="${hint}" data-task="${k}" aria-label="${hint}">◆</button>`;
        }
      }
      bars += `<button class="role" style="${positions(s.start, s.end)}--tint:${tint}" aria-label="${note}" data-role="${k}" title="${note}">${label}</button>`;
    });
    bars += "</div></div>";
  }
  bars += `<div class="lane staff"><div>工位</div><div class="track">`;
  for (let t = 0; t < h; t++) {
    const closedNow = closed.includes(t),
      used = chosen.used[t];
    const alt = used ? Wing.solve({ ...config, closed: [...closed, t] }) : null;
    const risk = alt && alt.minimum > minimum;
    if (risk) critical.push(t);
    const msg = `${time(t)}　${closedNow ? "暂停换麦" : used + " / " + crew + " 工位使用中"}${alt ? "　暂停后至少需 " + alt.minimum + " 支" : ""}`;
    bars += `<button data-t="${t}" aria-pressed="${closedNow}" title="${msg}" aria-label="${msg}" class="${risk ? "critical " : ""}${closedNow ? "closed" : used === crew ? "full" : ""}">${closedNow ? "×" : used || "·"}</button>`;
  }
  $("board").innerHTML = bars + "</div></div>";
  $("board").style.setProperty("--width", Math.max(620, h * 32 + 76) + "px");
  $("board").style.setProperty("--step", 100 / h + "%");
  $("note").textContent =
    `${closed.length ? "暂停 " + closed.length + " 格。" : ""}点击工位格可暂停换麦。${critical.length ? "红线标记的 " + critical.length + " 格单独暂停会增加最低用麦量。" : "点彩色条查看演出时段。"}`;
  $("clear").disabled = !closed.length;
  $("first").textContent =
    "开演前先分配　" + chosen.paths.map((p, i) => rowName(i + 1) + " " + scenes[p[0]].person).join("　");
  $("tasks").innerHTML =
    chosen.transfers
      .map(
        ({ unit, t, from, to }) =>
          `<tr id="task${to}"><td>${time(t)} – ${time(t + 1)}</td><td>${rowName(unit)}</td><td>${escape(scenes[from].person)} → ${escape(scenes[to].person)}</td><td>${time(scenes[to].start)}</td></tr>`,
      )
      .join("") || '<tr><td colspan="4">无需交接，按开演前分配使用。</td></tr>';
  $("status").textContent += `　${crew} 个工位，暂停格 ${closed.length ? closed.join(" / ") : "无"}。`;
  const unit = new Map();
  chosen.paths.forEach((path, i) => path.forEach((k) => unit.set(k, i + 1)));
  $("full").classList.toggle(
    "dense",
    h > 40 || scenes.some((s) => ((s.end - s.start) * 950) / h < 16 * Array.from(s.person).length + 8),
  );
  $("call").innerHTML = scenes
    .map(
      ({ person, start, end }, i) =>
        `<tr><td>${i + 1}</td><td>${escape(person)}</td><td>${rowName(unit.get(i))}</td><td>${time(start)}</td><td>${time(end)}</td></tr>`,
    )
    .join("");
  const end = Math.min(scenes.length, Math.max(minimum + 3, chosen.units + 1));
  const options = Array.from({ length: end - minimum + 1 }, (_, i) => minimum + i).filter(
    (m) => m < minimum + 5 || Math.abs(m - chosen.units) <= 1,
  );
  $("compare").innerHTML = options
    .map((m) => {
      const q = byPacks[m];
      return `<button data-budget="${m}" aria-pressed="${chosen.units === m}"><b>${m} 支</b><i><span style="width:${(100 * q.count) / Math.max(1, byPacks[minimum].count)}%"></span></i><span>${q.count} 次</span></button>`;
    })
    .join("");
  $("proof").textContent =
    `${scenes.length} 段演出中，最多能将 ${c.links} 对前后时段串到同一支麦上，因此至少需要 ${minimum} 支。当前方案已达到 ${chosen.count} 次交接。`;
  $("warning").textContent =
    minimum > overlap
      ? `仅按登台人数会少算 ${minimum - overlap} 支。试试增加工位或调整提前量，比较最少用麦。`
      : "本次最少支数与登台峰值相同。可暂停紧张时段的换麦工位，模拟人员离岗。";
}
function highlight(id) {
  document
    .querySelectorAll("#tasks tr")
    .forEach((row) => row.classList.toggle("active", row.id === "task" + id));
}
$("board").onclick = (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const { t, task, role } = btn.dataset;
  if (t !== undefined) {
    const i = Number(t),
      closed = config.closed.includes(i) ? config.closed.filter((v) => v !== i) : [...config.closed, i];
    update({ ...config, closed });
    $("board").querySelector(`[data-t="${t}"]`).focus({ preventScroll: true });
    return;
  }
  $("note").textContent = btn.title;
  highlight(task ?? role);
};
$("compare").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) update({ ...config, packs: Number(b.dataset.budget) });
};
for (const k of controlKeys)
  $(k).onchange = () => {
    const value = Number($(k).value);
    try {
      update({ ...config, [k]: value });
    } catch (e) {
      $(k).value = config[k];
      $("note").textContent = e.message;
    }
  };
$("clear").onclick = () => update({ ...config, closed: [] });
$("reset").onclick = demo;
$("open").onclick = () => {
  $("show").value = config.title;
  $("lines").value = config.roles.map((r) => [r.person, r.start, r.end].join(",")).join("\n");
  $("breaks").value = config.closed.join(",");
  $("problem").textContent = "";
  $("editor").showModal();
};
$("rules").onclick = () => $("help").showModal();
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("apply").onclick = () => {
  try {
    const text = $("breaks").value.trim();
    const closed = text ? text.split(/[,，\s]+/).map((c) => (/^\d+$/.test(c) ? Number(c) : NaN)) : [];
    update({ ...config, title: $("show").value, roles: Wing.parse($("lines").value), closed });
    $("editor").close();
  } catch (e) {
    $("problem").textContent = e.message;
  }
};
$("load").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    if (f.size > 500000) throw Error();
    const doc = JSON.parse(await f.text());
    if (doc.schema !== "wing-relay/1") throw Error();
    update(doc.config);
    $("editor").close();
  } catch {
    $("problem").textContent = "读取失败，请选用本页保存的 JSON 方案。";
  }
};
function download(name, mime, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$("json").onclick = () => {
  const { chosen, minimum, feasible, scenes, certificate } = plan;
  download(
    "WingRelay.json",
    "application/json",
    JSON.stringify(
      { schema: "wing-relay/1", config, minimum, feasible, scenes, chosen, certificate },
      null,
      2,
    ),
  );
};
$("csv").onclick = () => {
  const { chosen, scenes, feasible } = plan;
  const rows = [["状态", "起始时间", "就绪时间", "麦号", "交出", "接收", "下次登台"]];
  const label = feasible ? "排练预案" : "需补麦";
  chosen.paths.forEach((path, j) =>
    rows.push([
      label,
      "演出前",
      "演出前",
      rowName(j + 1),
      "",
      scenes[path[0]].person,
      time(scenes[path[0]].start),
    ]),
  );
  for (const { t, unit, from, to } of chosen.transfers)
    rows.push([
      label,
      time(t),
      time(t + 1),
      rowName(unit),
      scenes[from].person,
      scenes[to].person,
      time(scenes[to].start),
    ]);
  const quote = (text) => '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
  download(
    "WingRelay.csv",
    "text/csv;charset=utf-8",
    "\ufeff" + rows.map((r) => r.map(quote).join(",")).join("\r\n"),
  );
};
$("print").onclick = () => window.print();
demo();
