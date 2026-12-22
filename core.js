(function (root) {
  'use strict';
  const limits = { chars: 4 * 1024 * 1024, tasks: 64, events: 50000 };

  function parse(text) {
    if (typeof text !== 'string' || text.length > limits.chars) throw Error('Use a CSV up to 4 MiB.');
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    let unit, endMarker = false, previous;
    const tasks = new Set(), runs = [];
    let eventCount = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const fail = message => { throw Error('Line ' + (i + 1) + ': ' + message); };
      if (!unit) {
        const header = /^timestamp_(ns|us|ms)\s*,\s*task$/i.exec(line);
        if (!header) fail('Expected timestamp_us,task (or timestamp_ns / timestamp_ms).');
        unit = header[1].toLowerCase();
        continue;
      }
      if (endMarker) fail('END must be the final event.');
      const match = /^(\d+)\s*,\s*(?:"((?:[^"]|"")*)"|([^,"]*))$/.exec(line);
      if (!match) fail('Expected a non-negative integer timestamp and one task name.');
      const time = Number(match[1]);
      const task = (match[2] ?? match[3]).replace(/""/g, '"').trim();
      if (!Number.isSafeInteger(time)) fail('Timestamp exceeds the safe integer range.');
      if (!task || task.length > 100 || /[\u0000-\u001f]/.test(task)) fail('Use a task name of 1–100 printable characters.');
      if (previous && time <= previous.time) fail('Timestamps must strictly increase. Resolve wraps and duplicates before import.');
      if (++eventCount > limits.events) fail('Limit: 50,000 events.');
      if (previous) {
        const last = runs[runs.length - 1];
        if (last && last.task === previous.task) last.end = time;
        else runs.push({task: previous.task, start: previous.time, end: time});
      }
      endMarker = task === 'END';
      if (!endMarker) tasks.add(task);
      if (tasks.size > limits.tasks) fail('Limit: 64 distinct tasks.');
      previous = {time, task};
    }
    if (!runs.length) throw Error('Supply a task start and at least one later switch or END marker.');
    return {unit, start: runs[0].start, end: previous.time, eventCount, runs, pending: endMarker ? null : previous.task};
  }

  function analyze(trace, start = trace.start, end = trace.end, idleName = 'IDLE') {
    if (![start, end].every(Number.isSafeInteger) || start < trace.start || end > trace.end || start >= end)
      throw Error('Enter an increasing integer range within ' + trace.start + '–' + trace.end + ' ' + trace.unit + '.');
    const duration = end - start;
    const stats = new Map(), slices = [];
    let longest = null;
    for (const run of trace.runs) {
      if (run.start >= end) break;
      if (run.end <= start) continue;
      const a = Math.max(run.start, start), b = Math.min(run.end, end);
      const slice = {task: run.task, start: a, end: b, duration: b - a, clipped: a !== run.start || b !== run.end};
      if (!stats.has(run.task)) stats.set(run.task, {task: run.task, time: 0, runs: 0, longest: 0, peakIndex: 0});
      const row = stats.get(run.task);
      row.time += slice.duration;
      row.runs++;
      if (row.longest < slice.duration) {
        row.longest = slice.duration;
        row.peakIndex = slices.length;
      }
      if (!longest || slice.duration > longest.duration) longest = slice;
      slices.push(slice);
    }
    const rows = [...stats.values()].sort((a,b) => b.time - a.time);
    for (const row of rows) row.percent = row.time / duration * 100;
    const idle = stats.get(idleName)?.time || 0;
    return {unit: trace.unit, start, end, duration, switches: slices.length - 1, idleName, idle,
      busyPercent: (duration - idle) / duration * 100, longest, rows, slices};
  }

  function sample() {
    const lines = ['timestamp_us,task'];
    const add = (time, task) => lines.push(time + ',' + task);
    for (let i = 0; i < 10; i++) {
      const t = i * 2000;
      add(t, 'ControlLoop');
      add(t + (i === 5 ? 970 : 340 + 25 * (i % 3)), 'CanRx');
      if (i !== 5) add(t + 580, i % 2 ? 'Telemetry' : 'Diagnostics');
      add(t + (i === 5 ? 1210 : 900 + (i % 4) * 60), 'IDLE');
      add(t + 1340, 'ControlLoop');
      add(t + 1540, i % 3 === 0 ? 'Telemetry' : 'CanRx');
      add(t + 1780 + (i % 3) * 35, 'IDLE');
    }
    add(20000, 'END');
    return lines.join('\n');
  }
  const api = {parse, analyze, sample, limits};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SliceView = api;
})(globalThis);
