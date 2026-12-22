'use strict';
const $ = id => document.getElementById(id);
const {parse, analyze, sample, limits} = SliceView;
const colors = ['#4ee5bb','#67afff','#ffbc65','#c59aff','#fc8797','#6de4f8','#bbe877'];
const n = x => x.toLocaleString('en-US');
const unit = u => u === 'us' ? 'µs' : u;
const lane = 43;
const chart = $('chart');
let trace, view, source, raw, order, selected, drag, revision = 0;

function node(tag, value) {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  return el;
}
function message(id, value) {
  $(id).textContent = value || '';
  $(id).hidden = !value;
}
function hue(task) {
  return task === view.idleName ? '#8596ac' : colors[order.indexOf(task) % colors.length];
}
function scaled(dim, value) {
  return (value - view.start) / view.duration * dim;
}
function paint() {
  if (!view) return;
  const w = $('plot').clientWidth, h = order.length * lane;
  if (!w) return;
  const dpr = Math.min(2,window.devicePixelRatio || 1);
  chart.style.height = h + 'px';
  chart.width = Math.round(w*dpr);
  chart.height = Math.round(h*dpr);
  const ctx = chart.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#0c1722';
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#233445';
  for (let y=0; y<h; y+=lane) ctx.fillRect(0,y,w,1);
  const count = Math.max(1, Math.min(view.duration,8,Math.floor(w / Math.max(90,String(view.end).length * 9 + 14))));
  $('axis').replaceChildren();
  for (let i = 0; i <= count; i++) {
    const t = view.start + Math.round((i / count) * view.duration);
    const x = scaled(w,t);
    const mark = node('span',String(t));
    mark.style.left = x+'px';
    $('axis').append(mark);
    ctx.fillRect(Math.floor(x),0,1,h);
  }
  const position = new Map(order.map((task,i) => [task,i]));
  view.slices.forEach((run,i) => {
    const x = scaled(w,run.start), y = position.get(run.task)*lane+9;
    const width = Math.max(1,run.duration / view.duration * w);
    ctx.fillStyle = hue(run.task);
    ctx.fillRect(x,y,width,25);
    if (i === selected) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.max(1,x-2),y-3,Math.min(width+4,w-Math.max(1,x-2)-1),31);
    }
  });
}
function select(index) {
  selected = index;
  const s = view.slices[index];
  $('selected').textContent = s.task;
  $('selected').style.color = hue(s.task);
  $('info').textContent = n(s.start) + ' → ' + n(s.end) + '  ·  ' + n(s.duration) + ' ' + unit(view.unit) + (s.clipped ? '  ·  clipped' : '');
  $('prev').disabled = index === 0;
  $('next').disabled = index === view.slices.length - 1;
  $('zoom').disabled = s.duration === view.duration;
  paint();
}
function render() {
  const u = unit(view.unit);
  $('from').value = view.start;
  $('to').value = view.end;
  $('busy').textContent = view.busyPercent.toFixed(1) + '%';
  $('switches').textContent = n(view.switches);
  $('span').textContent = n(view.duration) + ' ' + u;
  $('peak').textContent = n(view.longest.duration) + ' ' + u;
  for (const el of document.querySelectorAll('.unit')) el.textContent = u;
  $('unitLong').textContent = {us:'microseconds',ms:'milliseconds',ns:'nanoseconds'}[view.unit];
  $('counts').textContent = view.rows.length + ' active / ' + order.length + ' tasks';
  $('labels').replaceChildren();
  for (const task of order) {
    const row = node('div',task);
    row.title = task;
    row.style.setProperty('--color',hue(task));
    row.prepend(node('i'));
    $('labels').append(row);
  }
  $('rows').replaceChildren();
  for (const data of view.rows) {
    const row = node('tr');
    row.style.setProperty('--color',hue(data.task));
    const name = node('td',data.task);
    name.prepend(node('i'));
    const td = node('td'), share = node('div'), track = node('span'), bar = node('b');
    share.className = 'share';
    bar.style.width = data.percent + '%';
    track.append(bar);
    share.append(track,node('em',data.percent.toFixed(1)+'%'));
    td.append(share);
    const peak = node('td'), button = node('button',n(data.longest));
    button.title = 'Inspect longest run of ' + data.task;
    button.setAttribute('aria-label',button.title + ': ' + data.longest + ' ' + u);
    button.onclick = () => { select(data.peakIndex); $('tracks').scrollIntoView({block:'nearest'}); };
    peak.append(button);
    row.append(name,td,node('td',n(data.time)),node('td',n(data.runs)),peak);
    $('rows').append(row);
  }
  $('reset').disabled = view.start === trace.start && view.end === trace.end;
  select(view.slices.indexOf(view.longest));
}
function windowRange(start, end) {
  try {
    view = analyze(trace,start,end,$('idle').value);
    message('rangeError','');
    render();
  } catch(e) {message('rangeError',e.message);}
}
function load(text, name) {
  const next = parse(text);
  revision++;
  trace = next;
  source = name;
  raw = text;
  order = [...new Set(trace.runs.map(r=>r.task))];
  $('idle').replaceChildren(new Option('None',''),...order.map(t=>new Option(t,t)));
  $('idle').value = order.find(t=>t === 'IDLE') || order.find(t=>t.toLowerCase()==='idle') || '';
  $('source').textContent = source;
  message('error','');
  message('notice',trace.pending ? 'Trace ends at ' + trace.end + ' ' + unit(trace.unit) + '. No duration inferred for the final event (' + trace.pending + '). Add a later END row to include it.' : '');
  windowRange(trace.start,trace.end);
}
function showExample() {load(sample(),'Motor controller · example');}
$('idle').onchange = () => windowRange(view.start,view.end);
$('demo').onclick = showExample;
$('range').onsubmit = e => {
  e.preventDefault();
  const args = [$('from').value.trim(),$('to').value.trim()];
  if (!args.every(v=>/^\d+$/.test(v))) return message('rangeError','Enter whole, non-negative timestamps in the trace unit.');
  windowRange(...args.map(Number));
};
$('reset').onclick = () => windowRange(trace.start,trace.end);
$('zoom').onclick = () => {
  const s = view.slices[selected];
  windowRange(s.start,s.end);
};
$('prev').onclick = () => select(selected-1);
$('next').onclick = () => select(selected+1);
function point(e) {
  const rect = chart.getBoundingClientRect();
  const x = Math.min(rect.width,Math.max(0,e.clientX-rect.left));
  return {x, time:view.start + x / rect.width * view.duration, row:Math.floor((e.clientY-rect.top)/lane)};
}
chart.onpointerdown = e => {
  if (e.button !== 0 || !e.isPrimary) return;
  chart.setPointerCapture(e.pointerId);
  drag = point(e);
};
chart.onpointermove = e => {
  if (!drag || !e.isPrimary) return;
  const {x} = point(e);
  $('brush').hidden = false;
  $('brush').style.left = Math.min(x,drag.x)+'px';
  $('brush').style.width = Math.abs(x-drag.x)+'px';
};
function cancelDrag() { drag = null; $('brush').hidden = true; }
chart.onpointercancel = chart.onlostpointercapture = cancelDrag;
chart.onpointerup = e => {
  if (!drag || !e.isPrimary) return;
  const a = drag, b = point(e);
  cancelDrag();
  if (Math.abs(a.x-b.x) >= 5 && Math.round(a.time) !== Math.round(b.time))
    return windowRange(Math.round(Math.min(a.time,b.time)),Math.round(Math.max(a.time,b.time)));
  const index = view.slices.findIndex(run=>run.task===order[a.row] && a.time>=run.start && a.time<run.end);
  if (index>=0) select(index);
};
new ResizeObserver(paint).observe($('plot'));

$('edit').onclick = () => {
  revision++;
  message('pasteError','');
  $('csv').value = raw;
  $('dialog').showModal();
  $('csv').focus();
  $('csv').select();
};
$('cancel').onclick = () => $('dialog').close();
$('clear').onclick = () => { $('csv').value=''; $('csv').focus(); };
$('pasteForm').onsubmit = e => {
  e.preventDefault();
  try { load($('csv').value,'Pasted trace'); $('dialog').close(); }
  catch(e) { message('pasteError',e.message); }
};
async function readFile(file) {
  if (!file) return;
  const ticket = ++revision;
  try {
    if (file.size > limits.chars) throw Error('Use a CSV up to 4 MiB.');
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (ticket !== revision) return;
    load(text,file.name);
    $('dialog').close();
  } catch(e) {
    if (ticket===revision) message($('dialog').open ? 'pasteError' : 'error','File not loaded. ' + e.message + ' Previous trace retained.');
  }
}
$('open').onclick = () => $('file').click();
$('file').onchange = () => { readFile($('file').files[0]); $('file').value=''; };
document.ondragover = e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); };
document.ondrop = e => { if (e.dataTransfer.files.length) {e.preventDefault(); readFile(e.dataTransfer.files[0]);} };
$('export').onclick = () => {
  const a = node('a'), payload = {source, captureStart:trace.start, captureEnd:trace.end, pending:trace.pending, ...view};
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  a.download = 'schedule-' + view.start + '-' + view.end + '-' + view.unit + '.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
showExample();
