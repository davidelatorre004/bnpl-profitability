/* Small SVG charts: a line/dot chart with a crosshair, and a heatmap. */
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

  root.Charts = { lineChart, heatmap };
})(window);
