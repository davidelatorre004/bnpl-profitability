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

  function make(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const ICONS = {
    up: "M3 17 9 11 13 15 21 7M15 7H21V13",
    down: "M3 7 9 13 13 9 21 17M15 17H21V11",
    reliable: "M9 4A4 4 0 1 0 9 12 4 4 0 1 0 9 4ZM2 21A7 7 0 0 1 16 21M16 11 18 13 22 8",
    unreliable: "M9 4A4 4 0 1 0 9 12 4 4 0 1 0 9 4ZM2 21A7 7 0 0 1 16 21M17 8 22 13M22 8 17 13",
    check: "M12 3A9 9 0 1 0 12 21 9 9 0 1 0 12 3ZM8 12 11 15 16 9",
    recover: "M20 11A8 8 0 0 0 5.5 7L4 9M4 4V9H9M4 13A8 8 0 0 0 18.5 17L20 15M20 20V15H15",
    alert: "M12 3A9 9 0 1 0 12 21 9 9 0 1 0 12 3ZM12 7V13M12 16H12.01",
    wait: "M7 3H17M7 21H17M8 3V7L12 12 16 7V3M8 21V17L12 12 16 17V21",
    list: "M8 6H20M8 12H20M8 18H20M4 6H4.01M4 12H4.01M4 18H4.01",
    calendar: "M5 5H19A1 1 0 0 1 20 6V19A1 1 0 0 1 19 20H5A1 1 0 0 1 4 19V6A1 1 0 0 1 5 5ZM4 10H20M8 3V7M16 3V7",
    euro: "M18 6A7 7 0 1 0 18 18M4 10H14M4 14H14",
    receipt: "M6 3H18V21L15 19 12 21 9 19 6 21ZM9 8H15M9 12H15",
    customer: "M12 4A4 4 0 1 0 12 12 4 4 0 1 0 12 4ZM5 21A7 7 0 0 1 19 21",
    lender: "M3 10 12 4 21 10ZM5 10V18M10 10V18M14 10V18M19 10V18M3 21H21",
    fees: "M4 9V20H20V9M3 9 5 4H19L21 9ZM10 20V14H14V20",
    late: "M12 3A9 9 0 1 0 12 21 9 9 0 1 0 12 3ZM12 7V12L15 14",
    defaults: "M6 6 18 18M18 6 6 18",
    interest: "M5 19 19 5M7 5A2 2 0 1 0 7 9 2 2 0 1 0 7 5ZM17 15A2 2 0 1 0 17 19 2 2 0 1 0 17 15Z"
  };
  function glyph(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }
  function icon(name, cls = name) {
    const box = make("span", "icon " + cls);
    box.append(glyph(name));
    return box;
  }
  // A string starts a group. scale: displayed value = stored value × scale
  const FIELDS = {
    "main-fields": [
      "Lender",
      ["fee", "Merchant fee", 0, 10, 0.1, 100, "%", "fees"],
      ["r", "Interest rate", 0, 30, 0.1, 100, "%", "interest"],
      "Customers",
      ["p0", "Paid on time", 50, 100, 1, 100, "%", "check"],
      ["p1", "Later recovered", 0, 100, 1, 100, "%", "recover"]
    ],
    "more-fields": [
      ["lateFee", "Late fee", 0, 20, 0.5, 100, "%", "alert"],
      ["delay", "Delay when late", 0, 120, 1, 1, "days", "wait"],
      ["n", "Instalments", 2, 12, 1, 1, "", "list"],
      ["gap", "Time between", 7, 31, 1, 1, "days", "calendar"],
      ["amount", "Instalment size", 10, 500, 5, 1, "€", "euro"],
      ["flat", "Flat fee per loan", 0, 2, 0.05, 1, "€", "receipt"]
    ]
  };  const PRESETS = [
    ["Good economy, reliable customers", { r: 0.025, p0: 0.9, p1: 0.8 }, 3],
    ["Good economy, unreliable customers", { r: 0.025, p0: 0.8, p1: 0.7 }, 4],
    ["Bad economy, reliable customers", { r: 0.05, p0: 0.9, p1: 0.8 }, 5],
    ["Bad economy, unreliable customers", { r: 0.05, p0: 0.8, p1: 0.7 }, 6]
  ];
  const syncs = [];

  for (const host in FIELDS) {
    for (const field of FIELDS[host]) {
      if (typeof field === "string") { $(host).append(make("h3", "group", field)); continue; }
      const [key, label, min, max, step, scale, unit, symbol] = field;
      const box = document.createElement("div");
      box.className = "field";
      const top = document.createElement("div");
      top.className = "top";
      const name = document.createElement("label");
      name.append(glyph(symbol), label);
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
      const share = (v) => (v - min) / (max - min);
      const mark = make("i", "thesis");
      mark.style.setProperty("--p", share(M.BASE[key] * scale));
      box.append(top, slider, mark);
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
        slider.style.setProperty("--p", share(state[key] * scale));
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
    b.append(glyph(label.startsWith("Good") ? "up" : "down"), glyph(label.includes("unreliable") ? "unreliable" : "reliable"), make("span", "", label.replace(" customers", "")));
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

  const nearest = (list, v) => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b] - v) ? i : b), 0);

  /* draw(host) runs once the card is in the page, because charts need its width. */
  function tile(label, big, badge, good, caption, draw) {
    const d = make("div", "card tile");
    d.append(make("span", "tile-label", label));
    const row = make("div", "tile-row");
    row.append(make("strong", "", big));
    if (badge) row.append(make("span", "delta " + (good ? "good" : "bad"), badge));
    const plot = make("div", big ? "mini" : "mini dial");
    d.append(row, make("span", "tile-note", caption), plot);
    return { node: d, draw: () => draw(plot) };
  }

  function usage(label, share, text) {
    const d = make("div", "usage");
    const bar = make("div", "bar-track");
    const fill = make("i", share <= 1 ? "" : "over");
    fill.style.width = 100 * Math.min(1, Math.max(0, share)) + "%";
    bar.append(fill);
    d.append(make("span", "tile-label", label), make("strong", "", text), bar);
    return d;
  }

  function renderSimulator() {
    const value = M.npv(state);
    const need = M.breakEvenFee(state);
    const star = M.breakEvenRate(state);
    const size = state.n * state.amount;
    const good = value > 0;
    const points = (x, d = 2) => Math.abs(100 * x).toFixed(d) + " pts";

    $("hero-title").textContent = good ? "This loan makes money" : "This loan loses money";
    $("verdict").textContent = "On an average " + eur(size, 0) + " loan, the lender charges " + pct(state.fee) +
      (good ? " and needs only " : " but needs ") + pct(need) + (good ? "." : ", a loss of " + eur(-value) + " per loan.");
    const node = (name, cls, label) => { const d = make("div", "node"); d.append(icon(name, cls), label); return d; };
    const step = (big, small) => { const d = make("div", "step"); d.append(make("b", "", big), make("i"), small); return d; };
    const whole = (x) => eur(x, Number.isInteger(+x.toFixed(2)) ? 0 : 2);
    $("flow").replaceChildren(
      node("customer", "neutral", "Customer"), step(state.n + " × " + whole(state.amount), "if all goes well"),
      node("lender", "fees", "Lender"), step(whole(size * (1 - state.fee) - state.flat), "today, after fees"),
      node("fees", "neutral", "Shop"));
    const feeShare = state.fee > 0 ? need / state.fee : need > 0 ? Infinity : 0;
    const rateShare = star === null ? Infinity : star === Infinity ? 0 : star > 0 ? state.r / star : Infinity;
    const shareText = (x) => (x > 9.99 ? "No room" : pct(Math.max(0, x), 0));
    $("hero-bars").replaceChildren(
      usage("Fee used up", feeShare, shareText(feeShare)),
      usage("Rate limit used up", rateShare, shareText(rateShare)));

    const rates = range(0, 0.3, 61);
    const fees = state.fee > 0.06 ? range(0, 0.1, 11) : range(0, 0.06, 13);
    const feeSpan = "with merchant fees from 0% to " + pct(fees[fees.length - 1], 0);
    const shares = range(0.5, 1, 51);
    const kept = state.p0 + (1 - state.p0) * state.p1;
    const floor = M.minimumOnTime(state);
    const full = Math.pow(kept, state.n);
    const lost = Math.round(100 * (1 - full));
    const lostText = lost > 0 ? String(lost) : full < 1 ? "fewer than 1" : "none";
    const cards = [
      tile("Profit per loan", eur(value), good ? "↑ Profit" : "↓ Loss", good, "as the interest rate goes from 0% to 30%", (host) => Charts.spark(host, {
        fill: true, title: "Profit per loan as the interest rate goes from 0% to 30%", label: "profit per loan", at: nearest(rates, state.r),
        ys: rates.map((r) => M.npv(state, r)), xTitle: (i) => "Interest rate " + pct(rates[i], 1), yValue: (v) => eur(v)
      })),
      tile("Instalments repaid", "", "", true, "", (host) => {
        Charts.gauge(host, {
          title: pct(kept, 1) + " of instalments repaid: " + pct(state.p0, 1) + " on time, " + pct(kept - state.p0, 1) + " late",
          label: "Repaid", value: pct(kept, 1),
          parts: [{ share: state.p0, cls: "ontime" }, { share: kept - state.p0, cls: "recovered" }, { share: 1 - kept, cls: "lost" }]
        });
        const key = make("div", "gauge-key");
        for (const [cls, text] of [["ontime", pct(state.p0, 0) + " on time"], ["recovered", pct(kept - state.p0, 1) + " late"], ["lost", pct(1 - kept, 1) + " never"]]) {
          const s = make("span", "", text);
          s.prepend(make("i", cls));
          key.append(s);
        }
        host.append(key);
      }),
      tile("Break-even fee", pct(need), (need < state.fee ? "↓ " : "↑ ") + points(state.fee - need), need < state.fee, "needed at rates from 0% to 30%", (host) => Charts.spark(host, {
        title: "Break-even fee at interest rates from 0% to 30%", label: "break-even fee", at: nearest(rates, state.r),
        ys: rates.map((r) => 100 * M.breakEvenFee(state, r)), xTitle: (i) => "Interest rate " + pct(rates[i], 1), yValue: (v) => v.toFixed(2) + "%"
      })),
      tile("Break-even rate", star === null ? "None" : rate(star), star === null ? "No margin" : star === Infinity ? "" : (star > state.r ? "↑ " : "↓ ") + points(star - state.r), star > state.r,
        feeSpan, (host) => Charts.spark(host, {
          kind: "bars", title: "Break-even rate " + feeSpan, label: "break-even rate", at: nearest(fees, state.fee),
          ys: fees.map((fee) => { const x = M.breakEvenRate(Object.assign({}, state, { fee })); return x === null ? null : 100 * Math.min(x, 2); }),
          xTitle: (i) => "Merchant fee " + pct(fees[i], 1), yValue: (v) => (v === null ? "None" : v >= 200 ? "200% or more" : v.toFixed(1) + "%")
        })),
      tile("On-time share needed", floor === null ? "None" : floor === 0 ? "Any" : pct(floor, 1), floor === null ? "Not enough" : floor === 0 ? "" : (state.p0 >= floor ? "↓ " : "↑ ") + points(state.p0 - floor, 1),
        floor !== null && state.p0 >= floor, "profit with 50% to 100% paid on time", (host) => Charts.spark(host, {
          title: "Profit per loan with 50% to 100% of instalments paid on time", label: "profit per loan", at: nearest(shares, state.p0),
          ys: shares.map((p0) => M.npv(Object.assign({}, state, { p0 }))), xTitle: (i) => pct(shares[i], 0) + " paid on time", yValue: (v) => eur(v)
        })),
      tile("Loans repaid in full", pct(full, 1), "", true, "Each dot is a loan. In " + lostText + " of 100, at least one instalment is never paid.", (host) => Charts.dots(host, {
        title: "Of 100 loans, " + lostText + " with at least one instalment never paid", lost
      }))
    ];
    $("tiles").replaceChildren(...cards.map((c) => c.node));
    // Colour says whether the current loan makes money; the last card, in dots, does not measure profit.
    cards.forEach((c) => c.node.classList.add(good ? "up" : "down"));
    // Last to first: the profit chart fills the height its neighbours set.
    cards[0].node.querySelector(".mini").classList.add("fill");
    cards.reverse().forEach((c) => c.draw());

    const b = M.breakdown(state);
    const signed = (x) => (x > 0.005 ? "+" : "") + eur(x);
    $("parts").replaceChildren(...[
      ["fees", b.fees, "Merchant and flat fee"], ["late", b.lateFees, "Late fees"],
      ["defaults", b.defaults, "Lost to defaults"], ["interest", b.interest, "Cost of waiting"]
    ].map(([name, x, label]) => {
      const d = make("div", "card part");
      const text = make("div");
      text.append(make("strong", "", signed(x)), make("span", "", label));
      d.append(icon(name), text);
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

  function renderOutcomes() {
    const bars = PRESETS.map(([name, v]) => {
      const p = Object.assign({}, M.BASE, v);
      const late = (1 - p.p0) * p.p1;
      const parts = [["ontime", "on time", p.p0], ["recovered", "late", late], ["lost", "never", 1 - p.p0 - late]];
      return {
        title: name, label: name.includes("unreliable") ? "Unreliable" : "Reliable", top: eur(M.npv(p)),
        parts: parts.map(([cls, label, share]) => ({ cls, label, share, value: pct(share, 0) }))
      };
    });
    Charts.stack($("outcomes"), {
      title: "Instalments paid on time, late and never in the four thesis scenarios", yLabel: "Share of instalments", bars,
      groups: [PRESETS[0], PRESETS[2]].map(([name, v]) => name.split(",")[0] + ", " + pct(v.r, 1))
    });
    table($("outcomes-data"), [["Scenario", 0], ["On time", 1], ["Late", 1], ["Never", 1], ["Profit", 1]],
      bars.map((b) => [b.title].concat(b.parts.map((x) => x.value), b.top)));
  }

  let pending = 0;
  function render() {
    syncs.forEach((f) => f());
    renderSimulator();
    renderStress();
    renderOutcomes();
    renderAssumptions();
    clearTimeout(pending);
    pending = setTimeout(renderMonteCarlo, 120);
  }

  const links = [...document.querySelectorAll(".links a")];
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of links) {
        if (a.hash === "#" + e.target.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-20% 0px -75% 0px" });
  links.forEach((a) => spy.observe(document.querySelector(a.hash)));

  renderFixedTables();
  render();
  let width = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; render(); } });
  const root = document.documentElement;
  const nameTheme = () => $("theme").setAttribute("aria-label", root.dataset.theme === "light" ? "Switch to dark theme" : "Switch to light theme");
  $("theme").addEventListener("click", () => {
    if (root.dataset.theme === "light") delete root.dataset.theme; else root.dataset.theme = "light";
    try { localStorage.setItem("theme", root.dataset.theme || "dark"); } catch (e) { /* storage blocked: the choice lasts for this visit */ }
    nameTheme();
    render();
  });
  nameTheme();
})();
