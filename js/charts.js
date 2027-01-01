/* Small SVG charts: line/dot chart, heatmap, stacked bars, card mini charts and a gauge. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function el(name, attrs, parent, text) {
    const node = document.createElementNS(NS, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    if (text !== undefined) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }

  function ticks(lo, hi, count) {
    const raw = (hi - lo) / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
    return out;
  }

  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  document.addEventListener("DOMContentLoaded", () => document.body.append(tip));

  function showTip(title, rows, x, y) {
    tip.replaceChildren();
    const head = document.createElement("div");
    head.className = "tip-title";
    head.textContent = title;
    tip.append(head);
    for (const row of rows) {
      const line = document.createElement("div");
      line.className = "tip-row";
      if (row.color) {
        const key = document.createElement("i");
        key.style.background = row.color;
        line.append(key);
      }
      const value = document.createElement("strong");
      value.textContent = row.value;
      const label = document.createElement("span");
      label.textContent = row.label;
      line.append(value, label);
      tip.append(line);
    }
    tip.hidden = false;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    tip.style.left = Math.max(8, x + 16 + w > innerWidth ? x - w - 16 : x + 16) + "px";
    tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2)) + "px";
  }
  const hideTip = () => { tip.hidden = true; };
  addEventListener("scroll", hideTip, { passive: true });

  /*
   * xs: shared x positions. series: [{label, color, ys, kind: "line"|"dots"|"dash"}].
   * marks: [{x, label}] vertical reference lines. band: shade from the left edge to this x. zero: draw a stronger y = 0 line.
   */
  function lineChart(host, o) {
    const W = Math.max(280, host.clientWidth);
    const H = o.height || 320;
    const m = { l: 52, r: 16, t: 24, b: 44 };
    const all = o.series.flatMap((s) => s.ys).concat(o.zero ? [0] : []);
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    const pad = (hi - lo || 1) * 0.08;
    lo = o.floor !== undefined ? Math.min(o.floor, lo) : lo - pad;
    hi += pad;
    const x0 = o.xs[0];
    const x1 = o.xs[o.xs.length - 1];
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => H - m.b - ((v - lo) / (hi - lo)) * (H - m.t - m.b);

    host.replaceChildren();
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title, tabindex: 0 }, host);
    if (o.band > x0) {
      el("rect", { x: m.l, y: m.t, width: X(Math.min(o.band, x1)) - m.l, height: H - m.t - m.b, class: "band" }, svg);
    }
    for (const t of ticks(lo, hi, 5)) {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: o.zero && t === 0 ? "axis" : "grid" }, svg);
      el("text", { x: m.l - 8, y: Y(t) + 4, class: "tick", "text-anchor": "end" }, svg, o.yTick(t));
    }
    el("line", { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, class: "axis" }, svg);
    for (const t of ticks(x0, x1, W < 480 ? 4 : 8)) {
      el("text", { x: X(t), y: H - m.b + 18, class: "tick", "text-anchor": "middle" }, svg, o.xTick(t));
    }
    el("text", { x: (m.l + W - m.r) / 2, y: H - 6, class: "tick", "text-anchor": "middle" }, svg, o.xLabel);
    el("text", { x: 4, y: 12, class: "tick" }, svg, o.yLabel);

    for (const k of o.marks || []) {
      if (k.x < x0 || k.x > x1) continue;
      el("line", { x1: X(k.x), x2: X(k.x), y1: m.t, y2: H - m.b, class: "ref" }, svg);
      const right = X(k.x) > W * 0.65;
      el("text", { x: X(k.x) + (right ? -6 : 6), y: m.t + 12 + (k.row || 0) * 16, class: "mark-label", "text-anchor": right ? "end" : "start" }, svg, k.label);
    }
    for (const s of o.series) {
      if (s.kind === "dots") {
        s.ys.forEach((v, i) => el("circle", { cx: X(o.xs[i]), cy: Y(v), r: 4, class: "dot", style: `fill:${s.color}` }, svg));
      } else {
        const d = s.ys.map((v, i) => (i ? "L" : "M") + X(o.xs[i]).toFixed(1) + " " + Y(v).toFixed(1)).join("");
        el("path", { d, class: s.kind === "dash" ? "line dash" : "line", style: `stroke:${s.color}` }, svg);
      }
    }

    const cross = el("line", { y1: m.t, y2: H - m.b, class: "cross", visibility: "hidden" }, svg);
    let at = -1;
    function focus(i, px, py) {
      at = Math.max(0, Math.min(o.xs.length - 1, i));
      const cx = X(o.xs[at]);
      cross.setAttribute("x1", cx);
      cross.setAttribute("x2", cx);
      cross.setAttribute("visibility", "visible");
      const box = svg.getBoundingClientRect();
      showTip(o.xTitle(o.xs[at]), o.series.map((s) => ({ color: s.color, value: o.yValue(s.ys[at]), label: s.label })),
        px === undefined ? box.left + cx : px, py === undefined ? box.top + H / 2 : py);
    }
    function clear() { cross.setAttribute("visibility", "hidden"); hideTip(); }
    svg.addEventListener("pointermove", (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const v = x0 + ((px - m.l) / (W - m.l - m.r)) * (x1 - x0);
      let best = 0;
      o.xs.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(o.xs[best] - v)) best = i; });
      focus(best, e.clientX, e.clientY);
    });
    svg.addEventListener("pointerleave", clear);
    svg.addEventListener("blur", clear);
    svg.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      focus(at + step);
    });
  }

  /* value(x, y) fills each cell; the ink outline follows the sign change. */
  function heatmap(host, o) {
    const W = Math.max(280, host.clientWidth);
    const m = { l: 52, r: 18, t: 24, b: 44 };
    const cw = (W - m.l - m.r) / o.xs.length;
    const ch = Math.max(20, Math.min(26, cw));
    const H = m.t + m.b + ch * o.ys.length;
    const rows = o.ys.length;
    host.replaceChildren();
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title, tabindex: 0, class: "heat" }, host);
    const top = (j) => m.t + (rows - 1 - j) * ch;
    const grid = o.ys.map((y) => o.xs.map((x) => o.value(x, y)));
    grid.forEach((line, j) => line.forEach((v, i) => {
      el("rect", { x: m.l + i * cw + 0.5, y: top(j) + 0.5, width: cw - 1, height: ch - 1, style: `fill:${o.color(v)}` }, svg);
    }));
    let edge = "";
    grid.forEach((line, j) => line.forEach((v, i) => {
      if (i + 1 < line.length && v > 0 !== line[i + 1] > 0) edge += `M${m.l + (i + 1) * cw} ${top(j)}v${ch}`;
      if (j + 1 < rows && v > 0 !== grid[j + 1][i] > 0) edge += `M${m.l + i * cw} ${top(j)}h${cw}`;
    }));
    if (edge) el("path", { d: edge, class: "edge" }, svg);
    const every = W < 480 ? 10 : 5;
    o.xs.forEach((x, i) => { if (Math.round(x * 100) % every === 0) el("text", { x: m.l + (i + 0.5) * cw, y: H - m.b + 18, class: "tick", "text-anchor": "middle" }, svg, o.tick(x)); });
    o.ys.forEach((y, j) => { if (j % 2 === 0) el("text", { x: m.l - 8, y: top(j) + ch / 2 + 4, class: "tick", "text-anchor": "end" }, svg, o.tick(y)); });
    el("text", { x: (m.l + W - m.r) / 2, y: H - 6, class: "tick", "text-anchor": "middle" }, svg, o.xLabel);
    el("text", { x: 4, y: 12, class: "tick" }, svg, o.yLabel);

    const near = (list, v) => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b] - v) ? i : b), 0);
    const inside = o.at.x >= o.xs[0] - 0.005 && o.at.y >= o.ys[0] - 0.025;
    let ci = near(o.xs, o.at.x);
    let cj = near(o.ys, o.at.y);
    if (inside) el("circle", { cx: m.l + (ci + 0.5) * cw, cy: top(cj) + ch / 2, r: 6, class: "here" }, svg);

    const hover = el("rect", { width: cw, height: ch, class: "hover", visibility: "hidden" }, svg);
    function focus(i, j, px, py) {
      ci = Math.max(0, Math.min(o.xs.length - 1, i));
      cj = Math.max(0, Math.min(rows - 1, j));
      hover.setAttribute("x", m.l + ci * cw);
      hover.setAttribute("y", top(cj));
      hover.setAttribute("visibility", "visible");
      const box = svg.getBoundingClientRect();
      showTip(o.cellTitle(o.xs[ci], o.ys[cj]), [{ value: o.cellValue(grid[cj][ci]), label: "expected per loan" }],
        px === undefined ? box.left + m.l + (ci + 1) * cw : px, py === undefined ? box.top + top(cj) : py);
    }
    function cell(e) {
      const box = svg.getBoundingClientRect();
      const i = Math.floor((e.clientX - box.left - m.l) / cw);
      const j = rows - 1 - Math.floor((e.clientY - box.top - m.t) / ch);
      return i >= 0 && i < o.xs.length && j >= 0 && j < rows ? [i, j] : null;
    }
    function clear() { hover.setAttribute("visibility", "hidden"); hideTip(); }
    svg.addEventListener("pointermove", (e) => { const c = cell(e); if (c) focus(c[0], c[1], e.clientX, e.clientY); else clear(); });
    svg.addEventListener("pointerleave", clear);
    svg.addEventListener("blur", clear);
    svg.addEventListener("click", (e) => { const c = cell(e); if (c) { hideTip(); o.pick(o.xs[c[0]], o.ys[c[1]]); } });
    svg.addEventListener("keydown", (e) => {
      const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (d) { e.preventDefault(); focus(ci + d[0], cj + d[1]); }
      if (e.key === "Enter") { hideTip(); o.pick(o.xs[ci], o.ys[cj]); }
    });
  }

  /* Mini chart for a card. kind: "area" | "bars". at: index of the current setting. fill: use the free height. */
  function spark(host, o) {
    const W = Math.max(100, host.clientWidth);
    const H = o.fill ? Math.max(58, host.clientHeight - 12) : 58;
    const values = o.ys.map((v) => (v === null ? 0 : v));
    const lo = Math.min(0, ...values);
    const hi = Math.max(0, ...values) || 1;
    const Y = (v) => H - 3 - ((v - lo) / (hi - lo)) * (H - 10);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title });
    const step = W / values.length;
    const X = o.kind === "bars" ? (i) => (i + 0.5) * step : (i) => (i / (values.length - 1)) * W;
    if (o.kind === "bars") {
      const w = Math.min(10, step - 3);
      values.forEach((v, i) => {
        const h = Math.max(2, Y(0) - Y(v));
        el("rect", { x: X(i) - w / 2, y: Y(0) - h, width: w, height: h, rx: Math.min(3, h / 2), class: o.at === undefined || i === o.at ? "spark-bar" : "spark-bar faint" }, svg);
      });
    } else {
      const d = values.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
      el("path", { d: `${d}L${W} ${Y(0)}L0 ${Y(0)}Z`, class: "spark-area" }, svg);
      if (lo < 0) el("line", { x1: 0, x2: W, y1: Y(0), y2: Y(0), class: "axis" }, svg);
      el("path", { d, class: "line", style: "stroke:var(--spark)" }, svg);
      if (o.at !== undefined) el("circle", { cx: Math.max(5, Math.min(W - 5, X(o.at))), cy: Y(values[o.at]), r: 4, class: "here" }, svg);
    }
    svg.addEventListener("pointermove", (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const raw = o.kind === "bars" ? Math.floor(px / step) : Math.round((px / W) * (values.length - 1));
      const i = Math.max(0, Math.min(values.length - 1, raw));
      showTip(o.xTitle(i), [{ value: o.yValue(o.ys[i]), label: o.label }], e.clientX, e.clientY);
    });
    svg.addEventListener("pointerleave", hideTip);
    host.replaceChildren(svg);
  }

  /* 100 dots, 20 per row; the last `lost` of them are marked. */
  function dots(host, o) {
    const W = Math.max(100, host.clientWidth);
    const step = Math.min(13, W / 20);
    const H = step * 5;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title });
    for (let i = 0; i < 100; i++) {
      el("circle", { cx: ((i % 20) + 0.5) * step, cy: (Math.floor(i / 20) + 0.5) * step, r: step * 0.36, class: i < 100 - o.lost ? "loan" : "loan lost" }, svg);
    }
    host.replaceChildren(svg);
  }

  /* 240-degree gauge. parts: [{share, cls}] adding up to 1. */
  function gauge(host, o) {
    const W = 168;
    const H = 122;
    const R = 66;
    const point = (t) => {
      const a = ((150 + 240 * t) * Math.PI) / 180;
      return (W / 2 + R * Math.cos(a)).toFixed(2) + " " + (76 + R * Math.sin(a)).toFixed(2);
    };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title });
    let from = 0;
    for (const part of o.parts) {
      const to = Math.min(1, from + part.share);
      const end = to < 1 ? to - 0.006 : to;
      if (end > from) el("path", { d: `M${point(from)}A${R} ${R} 0 ${(end - from) * 240 > 180 ? 1 : 0} 1 ${point(end)}`, class: "gauge " + part.cls }, svg);
      from = to;
    }
    el("text", { x: W / 2, y: 66, class: "gauge-label", "text-anchor": "middle" }, svg, o.label);
    el("text", { x: W / 2, y: 94, class: "gauge-value", "text-anchor": "middle" }, svg, o.value);
    host.replaceChildren(svg);
  }

  /* Stacked 100% bars. bars: [{label, top, title, parts: [{share, cls, label}]}]. groups: labels shared by consecutive bars. */
  function stack(host, o) {
    const W = Math.max(260, host.clientWidth);
    const H = 290;
    const m = { l: 44, r: 8, t: 46, b: 46 };
    const Y = (v) => H - m.b - v * (H - m.t - m.b);
    const slot = (W - m.l - m.r) / o.bars.length;
    const w = Math.min(56, slot * 0.6);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.title });
    el("text", { x: 4, y: 12, class: "tick" }, svg, o.yLabel);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t ? "grid" : "axis" }, svg);
      el("text", { x: m.l - 8, y: Y(t) + 4, class: "tick", "text-anchor": "end" }, svg, 100 * t + "%");
    }
    o.bars.forEach((bar, i) => {
      const cx = m.l + (i + 0.5) * slot;
      let from = 0;
      bar.parts.forEach((part, k) => {
        const gap = k ? 2 : 0;
        const h = Y(from) - Y(from + part.share) - gap;
        if (h > 0) el("rect", { x: cx - w / 2, y: Y(from + part.share), width: w, height: h, class: "stack " + part.cls }, svg);
        from += part.share;
      });
      el("text", { x: cx, y: Y(1) - 8, class: "stack-top", "text-anchor": "middle" }, svg, bar.top);
      el("text", { x: cx, y: H - m.b + 18, class: "tick", "text-anchor": "middle" }, svg, bar.label);
      const hit = el("rect", { x: cx - slot / 2, y: m.t - 20, width: slot, height: H - m.t - m.b + 20, class: "hit" }, svg);
      hit.addEventListener("pointermove", (e) => showTip(bar.title, bar.parts.map((p) => ({ value: p.value, label: p.label })), e.clientX, e.clientY));
      hit.addEventListener("pointerleave", hideTip);
    });
    const span = (o.bars.length / o.groups.length) * slot;
    o.groups.forEach((g, i) => el("text", { x: m.l + (i + 0.5) * span, y: H - 8, class: "group-label", "text-anchor": "middle" }, svg, g));
    host.replaceChildren(svg);
  }

  root.Charts = { lineChart, heatmap, stack, spark, dots, gauge };
})(window);
