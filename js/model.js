/*
 * BNPL profitability model: no DOM access, shared by the site and tests.html.
 *
 * Rates and probabilities are fractions (0.03 = 3%), times are in days,
 * r is an annual rate, and money is in euros.
 */
(function (root) {
  "use strict";

  const DAYS = 365;
  const MAX_RATE = 10; // search limit for r*: 1000% a year

  const BASE = Object.freeze({
    fee: 0.03,            // merchant fee (alpha)
    flat: 0.5,            // flat fee per loan, EUR (pi)
    amount: 100,          // instalment, EUR (I)
    n: 4,                 // number of instalments
    gap: 14,              // days between instalments (delta)
    delay: 14,            // days late when a missed instalment is recovered (rho)
    lateFee: 0.07,        // late fee (beta)
    p0: 0.9,              // probability of paying on time
    p1: 0.8,              // probability of recovering a missed instalment
    r: 0.025,             // annual discount rate
    lateFeeMode: "flat",  // "flat": 1+beta (final formula) | "annual": (1+beta)^D (eq. 3.10)
    defaultMode: "instalment", // "instalment" (thesis) | "loan": a default ends all later payments
    slope: 0,             // points of p0 and p1 lost per point of r above refRate (extension)
    refRate: 0.025
  });

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  function behaviour(p, r) {
    const shift = (p.slope || 0) * (r - p.refRate);
    return { p0: clamp(p.p0 - shift, 0, 1), p1: clamp(p.p1 - shift, 0, 1) };
  }

  function lateMultiplier(p) {
    return p.lateFeeMode === "annual"
      ? Math.pow(1 + p.lateFee, p.delay / DAYS)
      : 1 + p.lateFee;
  }

  /* Expected present value of everything the customer repays. */
  function expectedInflow(p, r) {
    const b = behaviour(p, r);
    const recovered = (1 - b.p0) * b.p1;
    const perInstalment =
      b.p0 + lateMultiplier(p) * recovered * Math.pow(1 + r, -p.delay / DAYS);
    const collected = b.p0 + recovered;
    let sum = 0;
    let alive = 1;
    for (let i = 1; i <= p.n; i++) {
      sum += alive * Math.pow(1 + r, (-i * p.gap) / DAYS);
      if (p.defaultMode === "loan") alive *= collected;
    }
    return p.amount * perInstalment * sum;
  }

  /* Expected net present value of one loan, eq. (3.11). */
  function npv(p, r = p.r) {
    return -(1 - p.fee) * p.n * p.amount + p.flat + expectedInflow(p, r);
  }

  /* Merchant fee at which the expected NPV is zero. */
  function breakEvenFee(p, r = p.r) {
    return 1 - (p.flat + expectedInflow(p, r)) / (p.n * p.amount);
  }

  /*
   * r*: the lowest non-negative rate at which the loan stops being profitable.
   * null = never profitable at r >= 0; Infinity = still profitable at MAX_RATE.
   * Scans before bisecting because NPV need not be monotone when slope > 0.
   */
  function breakEvenRate(p) {
    if (npv(p, 0) <= 0) return null;
    let lo = 0;
    while (lo < MAX_RATE) {
      let hi = Math.min(MAX_RATE, lo + (lo < 1 ? 0.005 : 0.05));
      if (npv(p, hi) <= 0) {
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (npv(p, mid) > 0) lo = mid; else hi = mid;
        }
        return (lo + hi) / 2;
      }
      lo = hi;
    }
    return Infinity;
  }

  /* Splits the expected NPV into parts that add up to it exactly. */
  function breakdown(p) {
    const at = (o) => npv(Object.assign({}, p, o), 0);
    const fees = p.fee * p.n * p.amount + p.flat;
    return {
      fees,
      lateFees: at({}) - at({ lateFee: 0 }),
      defaults: at({ lateFee: 0 }) - fees,
      interest: npv(p) - at({})
    };
  }

  /* Lowest on-time share with non-negative NPV. null = none is enough; 0 = any is enough. */
  function minimumOnTime(p) {
    const at = (p0) => npv(Object.assign({}, p, { p0 }));
    if (at(0) >= 0) return 0;
    if (at(1) < 0) return null;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (at(mid) < 0) lo = mid; else hi = mid;
    }
    return hi;
  }

  /* Small seeded generator, so a simulation can be repeated exactly. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Draws `loans` loans instalment by instalment; returns mean NPV and its standard error. */
  function simulate(p, r, loans, random) {
    const b = behaviour(p, r);
    const late = lateMultiplier(p) * Math.pow(1 + r, -p.delay / DAYS);
    const disc = [];
    for (let i = 1; i <= p.n; i++) disc.push(Math.pow(1 + r, (-i * p.gap) / DAYS));
    const start = -(1 - p.fee) * p.n * p.amount + p.flat;
    let sum = 0;
    let squares = 0;
    for (let l = 0; l < loans; l++) {
      let value = start;
      for (let i = 0; i < p.n; i++) {
        if (random() < b.p0) value += p.amount * disc[i];
        else if (random() < b.p1) value += p.amount * disc[i] * late;
        else if (p.defaultMode === "loan") break;
      }
      sum += value;
      squares += value * value;
    }
    const mean = sum / loans;
    const variance = Math.max(0, squares / loans - mean * mean);
    return { mean, se: Math.sqrt(variance / loans) };
  }

  const api = { BASE, DAYS, MAX_RATE, behaviour, npv, breakEvenFee, breakEvenRate, breakdown, minimumOnTime, rng, simulate };
  root.BNPL = api;
})(typeof window !== "undefined" ? window : globalThis);
