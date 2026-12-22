'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parse, analyze, sample} = require('./core.js');
const trace = parse('timestamp_us,task\n100,A\n110,IDLE\n115,A\n145,B\n150,END');
test('CPU share excludes only the configured idle task', () => {
  const s = analyze(trace);
  assert.equal(s.busyPercent,90);
  assert.equal(s.switches,3);
  assert.deepEqual(s.rows.map(r => [r.task,r.time,r.runs,r.percent]),[['A',40,2,80],['IDLE',5,1,10],['B',5,1,10]]);
  assert.equal(analyze(trace,100,150,'A').busyPercent,20);
});
test('clip both window edges before calculating peaks and shares', () => {
  const s = analyze(trace,108,125);
  assert.deepEqual(s.slices.map(x=>[x.start,x.end,x.clipped]),[[108,110,true],[110,115,false],[115,125,true]]);
  assert.equal(s.longest.duration,10);
  assert.equal(s.rows[0].peakIndex,2);
  assert.equal(s.rows[0].time,12);
});
test('boundary switches do not count toward a half-open selection', () => {
  const s = analyze(trace,110,115);
  assert.equal(s.switches,0);
  assert.equal(s.busyPercent,0);
  assert.equal(s.slices.length,1);
});
test('repeated task events coalesce into an uninterrupted run', () => {
  const s = analyze(parse('timestamp_ms,task\n10,A\n20,A\n30,A\n40,B\n50,END'));
  assert.equal(s.longest.duration,30);
  assert.equal(s.switches,1);
  assert.equal(s.rows[0].runs,1);
});
test('without END the final event supplies only a boundary', () => {
  const t = parse('timestamp_ns,task\n0,X\n1,Y');
  assert.equal(t.pending,'Y');
  assert.equal(t.unit,'ns');
  assert.deepEqual(analyze(t).rows.map(r=>r.task),['X']);
});
test('BOM, CRLF, Unicode, commas and escaped quotes survive import', () => {
  const t = parse('\uFEFFtimestamp_ms,task\r\n\r\n24,"任务, ""A"""\r\n42,END\r\n');
  assert.equal(t.runs[0].task,'任务, "A"');
  assert.equal(t.pending,null);
});
test('ambiguous units, invalid syntax and incomplete traces fail clearly', () => {
  for(const text of ['','timestamp,task\n0,A\n1,END','timestamp_us,task\n1,A','timestamp_us,task\n0,A,B\n1,END',
    'timestamp_us,task\n0,\n1,END','timestamp_us,task\n-1,A\n2,B','timestamp_us,task\n1.2,A\n3,B',
    'timestamp_us,task\n0,A\n1,END\n2,B','timestamp_us,task\n0,"A\n1,END']) assert.throws(()=>parse(text));
});
test('unreliable timestamps identify the offending line', () => {
  for (const stamp of ['20','15','9007199254740992']) assert.throws(()=>parse('timestamp_ns,task\n20,X\n'+stamp+',END'),/Line 3/);
});
test('windows cannot invert, escape the capture, or round away fractions', () => {
  for (const [a,b] of [[100,100],[120,119],[90,120],[120,151],[120.5,122],[NaN,123]]) assert.throws(()=>analyze(trace,a,b));
});
test('task count is bounded and object-like task names are data', () => {
  const lines = Array.from({length:65},(_,i)=>i+',Task'+i);
  assert.throws(()=>parse('timestamp_us,task\n'+lines.join('\n')), /64 distinct/);
  assert.equal(analyze(parse('timestamp_ms,task\n0,__proto__\n1,END')).rows[0].time,1);
});
test('the example includes a measurable 970 us ControlLoop burst', () => {
  const t = parse(sample()), s = analyze(t);
  assert.deepEqual([s.longest.task,s.longest.duration,s.longest.start],['ControlLoop',970,10000]);
  assert.equal(s.rows.reduce((sum,x)=>sum+x.time,0),20000);
  assert.equal(s.duration,20000);
  assert.equal(t.pending,null);
});
