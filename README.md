# WingRelay · 后台换麦表

[下载离线应用](https://github.com/wangjiajie265-svg/WingRelay/releases/download/v0.1.0/WingRelay.html) · [手机预览](docs/mobile.png) · MIT

**台上最多 4 人，为什么要借 5 支手持麦？** 换麦要时间，有时还得等工位。WingRelay 同时安排每支麦的使用者和换麦时刻，标出哪个工位时段一旦暂停就需要额外设备。可以打印横向 A4 排班，导出 CSV 交接单或保存可重新打开的 JSON。

![A five-microphone theatre plot with onstage intervals, held mics, handoffs and a crew calendar](docs/preview.png)

## 五分钟内试一场

- 直接打开下载的 HTML。内置《春夜来信》有 16 个时段，1 个换麦工位，每次 60 秒，提前 60 秒就绪。最少 5 支麦，要交接 7 次。选择 6 支只要交接 4 次。
- 重置后，在工位行点击第 5 格。05:00 到 06:00 无法换麦，最低需求升到 6 支。恢复这格，把工位增加到 2 个，4 支就能完成演出。
- 点「编辑场次」，从表格粘贴三列。第一列为演员代号，后两列是起止格。每格 60 秒时，`安,2,5` 表示第 2 分钟登台，第 5 分钟离开。支持英文逗号、中文逗号或制表符。
- 交接前核对活动现场的实际时间。缺麦时会显示需要补齐的支数，并以补齐后的方案预览。计划中包含演员代号，请妥善保存。页面不联网，关闭前请自行保存。

## Operating model

Open the HTML in a browser. **编辑场次** edits the cues and imports a saved plan. Set available mics, parallel preparation stations, required lead time and seconds per slot. Colored blocks show stage time. Diamonds mark a one-slot exchange. Dashed lines reserve a mic for the same performer. The red underline flags a slot whose individual closure increases the minimum inventory.

This model is for interchangeable **handheld** mics with a central preparation and pickup point. Each performer occupies one mic during a half-open interval. A performer may retain their mic during a gap at no station cost. A new recipient needs a full open slot after the prior release, followed by the specified lead time before their entrance. Prepared mics can wait for pickup. First assignments are prepared before the show. Closing a slot affects every station.

Budget the entire handoff inside one slot. Per-actor fitting, walking routes, specific channel compatibility, unscheduled cues and equipment failures are outside the model. Use different identifiers to require a fresh preparation for a returning actor. Verify all assumptions at rehearsal. Limits are 64 appearances, 120 slots, 8 stations, 12 lead slots and 10–600 seconds per slot. Changing slot duration rescales the entire show.

## Why the minimum is exact for this model

Make one release node and one entrance node per appearance. Give each release a unit arc from the source, and each entrance a unit arc to the sink. A same-performer reservation directly links compatible appearances. Other continuations route through a preparation slot. The slot's input accepts already-released units, its capacity bounds simultaneous work, and its output reaches only entrances with sufficient lead. Because units are interchangeable, any incoming flow at a slot can be paired with any outgoing flow there.

Every unit of integral flow joins two appearances into one microphone path. Time order rules out cycles. With `N` appearances and `F` links, exactly `N − F` paths remain. A maximum flow yields minimum inventory. The exported plan includes the corresponding cut and its capacity. For independent checks with `H` slots, zero-based node IDs are releases `0…N−1`, entrances `N…2N−1`, slot inputs `2N+t`, outputs `2N+H+t`, source `2(N+H)` and sink one higher.

For each achievable path count, successive shortest augmenting paths minimize paid transfers. Each station slot costs `N×H + 1 + t`. That base dominates all possible differences in the sum of chosen times, so the secondary preference is earlier preparation. Reverse arcs allow revising earlier assignments. The displayed feasible plan minimizes transfers under the inventory cap, then actual units used. Closures are recomputed independently. Removing an unused slot cannot invalidate the displayed solution.

## Development

```sh
python build.py
node --test tests/core.test.js
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Python 3.10+ builds `dist/WingRelay.html` with no dependencies. Tests use Node 22 and Playwright separately. A direct exhaustive search over mic assignments and work slots checks 240 seeded small cases at every possible inventory level. Browser tests cover responsive layout, closure sensitivity, validation, CSV and JSON export, reloading, and print rendering.
