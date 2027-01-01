(function () {
  "use strict";
  const M = window.BNPL;
  const $ = (id) => document.getElementById(id);
  const state = Object.assign({}, M.BASE);
  let slope = 1;
  let seed = 1;

  const pct = (x, d = 2) => (100 * x).toFixed(d).replace("-", "−") + "%";
  const eur = (x, d = 2) => {
    const s = Math.abs(x).toFixed(d);
    return (x < 0 && Number(s) !== 0 ? "−€" : "€") + s;
  };
  const rate = (x) => (x === null ? "none" : x === Infinity ? "over 1000%" : pct(x));
  const range = (lo, hi, count) => Array.from({ length: count }, (_, i) => lo + ((hi - lo) * i) / (count - 1));

  // scale: displayed value = stored value × scale
  const FIELDS = {
    "main-fields": [
      ["fee", "Merchant fee", 0, 10, 0.1, 100, "%"],
      ["r", "Interest rate", 0, 30, 0.1, 100, "%"],
      ["p0", "Instalments paid on time", 50, 100, 1, 100, "%"],
      ["p1", "Missed ones later recovered", 0, 100, 1, 100, "%"]
    ],
    "more-fields": [
      ["lateFee", "Late fee", 0, 20, 0.5, 100, "%"],
      ["delay", "Delay when paid late", 0, 120, 1, 1, "days"],
      ["n", "Instalments", 2, 12, 1, 1, ""],
      ["gap", "Time between them", 7, 31, 1, 1, "days"],
      ["amount", "Instalment size", 10, 500, 5, 1, "€"],
      ["flat", "Flat fee per loan", 0, 2, 0.05, 1, "€"]
    ]
  };
  const PRESETS = [
    ["Good economy, reliable customers", { r: 0.025, p0: 0.9, p1: 0.8 }, 3],
    ["Good economy, unreliable customers", { r: 0.025, p0: 0.8, p1: 0.7 }, 4],
    ["Bad economy, reliable customers", { r: 0.05, p0: 0.9, p1: 0.8 }, 5],
    ["Bad economy, unreliable customers", { r: 0.05, p0: 0.8, p1: 0.7 }, 6]
  ];
  const syncs = [];

  for (const host in FIELDS) {
    for (const [key, label, min, max, step, scale, unit] of FIELDS[host]) {
      const box = document.createElement("div");
      box.className = "field";
      const top = document.createElement("div");
      top.className = "top";
      const name = document.createElement("label");
      name.textContent = label;
      name.htmlFor = "f-" + key;
      const num = document.createElement("span");
      num.className = "num";
      const input = Object.assign(document.createElement("input"), { type: "number", id: "f-" + key, min, max, step });
      const u = document.createElement("span");
      u.className = "unit";
      u.textContent = unit;
      const slider = Object.assign(document.createElement("input"), { type: "range", min, max, step });
      slider.setAttribute("aria-label", label);
      num.append(input, u);
      top.append(name, num);
      box.append(top, slider);
      $(host).append(box);
      const set = (raw) => {
        const v = Number(raw);
        if (raw === "" || !Number.isFinite(v)) return false;
        const whole = scale === 1 && step === 1;
        state[key] = Math.min(max, Math.max(min, whole ? Math.round(v) : v)) / scale;
        return true;
      };
      const shown = () => String(+(state[key] * scale).toFixed(3));
      slider.addEventListener("input", () => { set(slider.value); render(); });
      input.addEventListener("input", () => { if (set(input.value)) render(); });
      input.addEventListener("change", () => { input.value = shown(); });
      syncs.push(() => {
        slider.value = state[key] * scale;
        if (document.activeElement !== input) input.value = shown();
      });
    }
  }
  for (const key of ["lateFeeMode", "defaultMode"]) {
    $(key).addEventListener("change", (e) => { state[key] = e.target.value; render(); });
    syncs.push(() => { $(key).value = state[key]; });
  }
  for (const [label, values] of PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label.replace(" customers", "");
    b.addEventListener("click", () => { Object.assign(state, M.BASE, values); render(); });
    $("presets").append(b);
    syncs.push(() => {
      const target = Object.assign({}, M.BASE, values);
      b.setAttribute("aria-pressed", String(Object.keys(target).every((k) => state[k] === target[k])));
    });
  }
  $("reset").addEventListener("click", () => { Object.assign(state, M.BASE); render(); });
  $("slope").addEventListener("input", (e) => { slope = Number(e.target.value); renderAssumptions(); });
  $("mc-size").addEventListener("change", renderMonteCarlo);
  $("mc-run").addEventListener("click", () => { seed++; renderMonteCarlo(); });

  /* columns: [heading, numeric?]; a cell may be [text, small text] */
  function table(host, columns, rows) {
    const t = document.createElement("table");
    const head = t.createTHead().insertRow();
    for (const [text, numeric] of columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = text;
      if (numeric) th.className = "num";
      head.append(th);
    }
    const body = t.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      row.forEach((c, i) => {
        const td = tr.insertCell();
        if (columns[i][1]) td.className = "num";
        td.textContent = Array.isArray(c) ? c[0] : c;
        if (Array.isArray(c)) {
          const s = document.createElement("small");
          s.textContent = c[1];
          td.append(s);
        }
      });
    }
    host.replaceChildren(t);
  }

  const rateAxis = { xTick: (v) => +v.toFixed(1) + "%", xLabel: "Interest rate, per year", xTitle: (v) => "Interest rate " + v.toFixed(2) + "%" };
  const moneyAxis = { yLabel: "Expected profit per loan", yTick: (v) => eur(v, Math.abs(v) < 1 && v ? 1 : 0), yValue: (v) => eur(v), zero: true };

  function axisMax(rates) {
    const top = Math.max(...rates.filter((x) => x !== null && x !== Infinity), state.r, 0);
    return Math.min(60, Math.max(20, Math.ceil((top * 125) / 10) * 10));
  }
  const starMark = (x, label = "Break-even rate") => (x === null || x === Infinity ? [] : [{ x: 100 * x, label: label + " " + pct(x), row: 1 }]);

  function renderSimulator() {
    const value = M.npv(state);
    const need = M.breakEvenFee(state);
    const star = M.breakEvenRate(state);
    const size = state.n * state.amount;
    const v = $("verdict");
    const word = document.createElement("b");
    word.className = value > 0 ? "good" : "bad";
    word.textContent = value > 0 ? "makes " + eur(value) : "loses " + eur(-value);
    v.replaceChildren("The lender ", word, " on an average " + eur(size, 0) + " loan. ",
      value > 0
        ? "It charges " + pct(state.fee) + " and needs only " + pct(need) + "."
        : "It charges " + pct(state.fee) + " but needs " + pct(need) + ".");
    const lost = (1 - state.p0) * (1 - state.p1);
    const room = 100 * (state.fee - need);
    const slack = star === null ? null : 100 * (star - state.r);
    const points = (x) => Math.abs(x).toFixed(2) + " pts ";
    $("tiles").replaceChildren(...[
      ["Profit per loan", eur(value), value > 0 ? "✓ Profit" : "✕ Loss", value > 0, "on " + eur(size, 0) + " lent, before operating costs"],
      ["Break-even fee", pct(need), room > 0 ? "✓ Covered" : "✕ Too low", room > 0, points(room) + (room > 0 ? "below" : "above") + " the fee charged"],
      ["Break-even rate", star === null ? "None" : rate(star), slack > 0 ? "✓ Above your rate" : star === null ? "✕ No margin" : "✕ Below your rate", slack > 0,
        star === null ? "loses money at any positive rate" : star === Infinity ? "profitable at any plausible rate" : points(slack) + (slack > 0 ? "above" : "below") + " your interest rate"],
      ["Never repaid", pct(lost, 1), "", true, "of the instalments that fall due"]
    ].map(([label, big, badge, good, small]) => {
      const d = document.createElement("div");
      d.className = "card tile";
      const add = (tag, text, cls) => {
        const e = document.createElement(tag);
        e.textContent = text;
        if (cls) e.className = cls;
        d.append(e);
      };
      add("span", label, "tile-label");
      add("strong", big);
      if (badge) add("span", badge, "badge " + (good ? "good" : "bad"));
      add("span", small, "tile-note");
      return d;
    }));
    const xs = range(0, axisMax([star]), 121);
    const ys = xs.map((x) => 100 * M.breakEvenFee(state, x / 100));
    Charts.lineChart($("fee-chart"), Object.assign({
      title: "Break-even merchant fee by interest rate", xs, floor: 0, band: star === null ? 0 : 100 * star,
      series: [
        { label: "break-even fee", color: "var(--s1)", ys },
        { label: "fee charged", color: "var(--s2)", kind: "dash", ys: xs.map(() => 100 * state.fee) }
      ],
      marks: [{ x: 100 * state.r, label: "Your rate " + pct(state.r, 1) }].concat(starMark(star)),
      yLabel: "Merchant fee", yTick: (t) => +t.toFixed(1) + "%", yValue: (t) => t.toFixed(2) + "%"
    }, rateAxis));
    table($("fee-data"), [["Interest rate", 1], ["Break-even fee", 1], ["Fee charged", 1]],
      xs.filter((_, i) => i % 6 === 0).map((x) => [x.toFixed(1) + "%", pct(M.breakEvenFee(state, x / 100)), pct(state.fee)]));
  }

  function renderStress() {
    const xs = range(0.7, 1, 31).map((x) => +x.toFixed(2));
    const ys = range(0.4, 1, 13).map((x) => +x.toFixed(2));
    const size = state.n * state.amount;
    const cap = size * 0.05;
    const css = getComputedStyle(document.documentElement);
    const rgb = (k) => css.getPropertyValue(k).split(",").map(Number);
    const [pos, mid, neg] = [rgb("--pos"), rgb("--mid"), rgb("--neg")];
    const color = (v) => {
      const t = Math.min(1, Math.abs(v) / cap);
      const end = v > 0 ? pos : neg;
      return "rgb(" + mid.map((c, i) => Math.round(c + (end[i] - c) * t)).join(",") + ")";
    };
    const at = (p0, p1) => M.npv(Object.assign({}, state, { p0, p1 }));
    $("scale-lo").textContent = eur(-cap, 0) + " or worse";
    $("scale-hi").textContent = eur(cap, 0) + " or better";
    Charts.heatmap($("heat"), {
      title: "Expected profit per loan by on-time and recovery probability", xs, ys, value: at, color,
      at: { x: state.p0, y: state.p1 },
      tick: (v) => Math.round(100 * v) + "%", xLabel: "Instalments paid on time", yLabel: "Missed ones later recovered",
      cellTitle: (a, b) => pct(a, 0) + " on time, " + pct(b, 0) + " recovered", cellValue: (v) => eur(v),
      pick: (p0, p1) => { Object.assign(state, { p0, p1 }); render(); }
    });
    const cols = xs.filter((_, i) => i % 5 === 0);
    table($("heat-data"), [["Recovered \\ on time", 1]].concat(cols.map((c) => [pct(c, 0), 1])),
      ys.slice().reverse().map((y) => [pct(y, 0)].concat(cols.map((x) => eur(at(x, y))))));
  }

  function renderAssumptions() {
    $("slope-out").textContent = slope.toFixed(2);
    const reacting = Object.assign({}, state, { slope });
    const line = (name, why, change) => {
      const p = Object.assign({}, state, change);
      return [[name, why], eur(M.npv(p)), pct(M.breakEvenFee(p)), rate(M.breakEvenRate(p))];
    };
    table($("variants"), [["Assumption", 0], ["Profit per loan", 1], ["Fee needed", 1], ["Break-even rate", 1]], [
      line("Your settings", "As set in the controls", {}),
      state.defaultMode === "loan"
        ? line("Defaults hit one instalment only", "The customer may still pay the later ones (thesis assumption)", { defaultMode: "instalment" })
        : line("A default ends the loan", "A customer who never pays one instalment pays none of the later ones", { defaultMode: "loan" }),
      state.lateFeeMode === "annual"
        ? line("Late fee charged once", "As in the thesis’s final formula", { lateFeeMode: "flat" })
        : line("Late fee as annual interest", "As in equation 3.10, so a short delay earns almost nothing", { lateFeeMode: "annual" }),
      line("No late fee", "As at lenders that do not charge one", { lateFee: 0 }),
      line("Behaviour reacts to rates", slope.toFixed(2) + " points lost per 1-point rate rise above 2.5%", { slope })
    ]);

    const a = M.breakEvenRate(state);
    const b = M.breakEvenRate(reacting);
    const xs = range(0, axisMax([a, b]), 121);
    const fixed = xs.map((x) => M.npv(state, x / 100));
    const moved = xs.map((x) => M.npv(reacting, x / 100));
    Charts.lineChart($("slope-chart"), Object.assign({
      title: "Expected profit per loan, with fixed and with rate-sensitive behaviour", xs,
      series: [{ label: "fixed behaviour", color: "var(--s1)", ys: fixed }, { label: "reacts to rates", color: "var(--s2)", ys: moved }],
      marks: slope === 0 ? starMark(a) : starMark(b, "Reacting: break-even")
    }, rateAxis, moneyAxis));
    table($("slope-data"), [["Interest rate", 1], ["Fixed behaviour", 1], ["Reacts to rates", 1]],
      xs.map((x, i) => [x.toFixed(1) + "%", eur(fixed[i]), eur(moved[i])]).filter((_, i) => i % 6 === 0));
  }

  function renderMonteCarlo() {
    const loans = Number($("mc-size").value);
    const star = M.breakEvenRate(state);
    const xs = range(0, axisMax([star]), 61);
    const random = M.rng(seed);
    const sims = xs.map((x) => M.simulate(state, x / 100, loans, random));
    const exact = xs.map((x) => M.npv(state, x / 100));
    Charts.lineChart($("mc-chart"), Object.assign({
      title: "Simulated portfolio averages against the formula", xs,
      series: [{ label: "formula", color: "var(--s1)", ys: exact }, { label: "simulated", color: "var(--s2)", kind: "dots", ys: sims.map((s) => s.mean) }],
      marks: starMark(star)
    }, rateAxis, moneyAxis));
    const gap = sims.reduce((t, s, i) => t + Math.abs(s.mean - exact[i]), 0) / sims.length;
    $("mc-note").textContent = "On average, a portfolio of " + loans.toLocaleString("en") + " loans lands " + eur(gap) + " per loan away from the formula.";
    table($("mc-data"), [["Interest rate", 1], ["Formula", 1], ["Simulated", 1], ["Standard error", 1]],
      xs.map((x, i) => [x.toFixed(1) + "%", eur(exact[i]), eur(sims[i].mean), eur(sims[i].se)]));
  }

  function renderFixedTables() {
    const make = (o) => Object.assign({}, M.BASE, o);
    table($("scenarios"), [["Scenario", 0], ["Profit per loan", 1], ["Fee needed", 1], ["Outcome", 0]],
      PRESETS.map(([name, v, fig]) => {
        const p = make(v);
        const good = M.npv(p) > 0;
        return [[name, "Figure " + fig + ": rate " + pct(p.r, 1) + ", " + pct(p.p0, 0) + " on time, " + pct(p.p1, 0) + " recovered"],
          eur(M.npv(p)), pct(M.breakEvenFee(p), 3), good ? "✓ Profit" : "✕ Loss"];
      }));
    const row = (fig, printed, o) => ["Figure " + fig, pct(o.fee, 0) + " fee, " + pct(o.p0, 0) + " on time, " + pct(o.p1, 0) + " recovered", printed, rate(M.breakEvenRate(make(o)))];
    table($("published"), [["Source", 0], ["Settings", 0], ["Printed r*", 1], ["Recomputed r*", 1]], [
      row(7, "9.94%", { fee: 0.03, p0: 0.9, p1: 0.8 }),
      row(8, "16.62%", { fee: 0.04, p0: 0.9, p1: 0.8 }),
      row(9, "none", { fee: 0.04, p0: 0.8, p1: 0.7 })
    ]);
  }

  let pending = 0;
  function render() {
    syncs.forEach((f) => f());
    renderSimulator();
    renderStress();
    renderAssumptions();
    clearTimeout(pending);
    pending = setTimeout(renderMonteCarlo, 120);
  }

  renderFixedTables();
  render();
  let width = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; render(); } });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
})();
