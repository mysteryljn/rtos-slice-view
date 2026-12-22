# RTOS Slice View

[**Try the live demo**](https://mysteryljn.github.io/rtos-slice-view/) · [Download offline ZIP](https://github.com/mysteryljn/rtos-slice-view/releases/latest) · [Report a bug](https://github.com/mysteryljn/rtos-slice-view/issues/new)

Inspect a single-core task-switch trace in your browser. See which task occupied the CPU, zoom into a burst, and export just the interval behind a bug report. No server, telemetry, hardware, build step or dependencies.

![Example in a desktop browser](docs/preview.png)

Open **index.html** locally in a modern browser. The synthetic motor-controller trace opens with a **970 µs ControlLoop run at 10,000 µs** selected. Click a bar, step between runs, or select a task’s longest duration in the summary. Drag horizontally to zoom or enter exact start and end timestamps. **Full trace** restores the full capture.

## Bring your own trace

Paste the following into **Paste CSV**, open a UTF-8 file, or drop one on the page:

```csv
timestamp_us,task
100,ControlLoop
110,IDLE
115,CanRx
145,ControlLoop
150,END
```

The 50 µs window contains 5 µs of idle time and **90% busy time**. Set the idle selector to the task your scheduler actually uses. The default looks for `IDLE` (case insensitive). With **None**, every recorded interval counts as busy.

- Use `timestamp_ns`, `timestamp_us`, or `timestamp_ms` and `task`. Timestamps must be strictly increasing, non-negative integers no larger than 9,007,199,254,740,991. Convert ticks, unwrap counters and separate cores before importing.
- Each event starts a task at its timestamp. The next timestamp ends that run. Consecutive events for the same task count as one uninterrupted run. A final uppercase `END` row closes the capture. If omitted, the last timestamp is the boundary and no extra time is inferred for the last event.
- One record per line. Surround names containing commas with double quotes, and escape embedded quotes by doubling them. Surrounding whitespace is ignored. Empty lines are skipped. File limit: 4 MiB, 50,000 events including END, 64 task names, 100 characters per name. Pasted input allows up to 4,194,304 characters.
- Input is a normalized switch log, **not** a native trace format. For example, a [FreeRTOS trace hook](https://www.freertos.org/Documentation/02-Kernel/02-Kernel-features/09-RTOS-trace-feature) can be a source for an offline conversion. No kernel instrumentation or conversion is bundled.

## Reading a selection

The selection is half-open: `[from, to)`. Runs crossing either boundary are clipped. **Switches** counts task changes strictly inside the window. **CPU share** uses total selected time, including idle; **CPU busy** excludes the selected idle task. **Longest run** includes idle. Narrow runs may be rendered as a single pixel; zoom or use the previous/next buttons for precise inspection.

**Export JSON** includes original capture bounds, unit, selected interval, per-task statistics, and the clipped runs. The viewer cannot reconstruct lost events, distinguish unlogged interrupts or infer missed deadlines. A long run is a lead to investigate, not a diagnosis.

## 中文说明

用现代浏览器直接打开 **index.html**，可离线分析单核 RTOS 任务切换日志，无需硬件、服务器或依赖。示例自动选中从 10000 微秒开始、持续 970 微秒的控制任务。单击色块查看运行片段，拖动时间线放大，或输入精确区间；点击任务表中的最长时长可定位对应片段。**Full trace** 恢复完整时间范围。

粘贴或拖入上面的 UTF-8 CSV 示例。第一列为严格递增的非负整数时间戳，表头指定纳秒、微秒或毫秒，第二列是从该时刻开始执行的任务名。连续同名记录合并。最后用 `END` 指定结束时间；缺少该行时，只计算到最后一个时间戳。请先处理计数器回绕、时钟换算和多核拆分。这里使用通用 CSV，不直接解析厂商二进制格式。

选区按左闭右开统计，跨边界的运行段先裁剪，再计算占用率、运行次数和最长时长。切换次数只计区间内部。空闲任务可手动指定，上面的示例中总时长 50 微秒、空闲 5 微秒，忙碌率为 90%。导出 JSON 包含选区边界、各任务统计和运行片段。工具无法还原未记录的中断或丢失事件。上限为 4 MiB、50000 条事件、64 个任务。

## Development / 开发

Run `node --test core.test.js` with Node.js 18 or later. The parser and interval analysis are in `core.js`; the browser UI and local file operations are in `app.js`.

## Contributing

Run **node --test** with Node.js 22 or later. To report a problem, include your browser, expected result and a small synthetic input. Please remove any proprietary data before posting. Changes to the core logic should include a regression test.

[MIT license](LICENSE)
