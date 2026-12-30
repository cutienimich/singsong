// Judges a sung line, note by note: pitch, timing, length. Works on numbers only: when, which pitch, how loud.
// F: frames {t, p, e} in seconds, MIDI pitch or null, loudness. N: notes {t, d, m} start, length, pitch, all in seconds.
(function (root) {
  const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const clip = x => Math.max(0, Math.min(1, x));
  const fold = d => d - 12 * Math.round(d / 12);
  const lower = (F, t) => { let a = 0, b = F.length; while (a < b) { const m = (a + b) >> 1; F[m].t < t ? a = m + 1 : b = m; } return a; };

  // When did note i really begin? Looks near its written start for a pitch step, a fresh start after silence, or a new syllable.
  // Returns null when nothing shows it (the same pitch held on, with no break).
  function onset(F, N, i, lag) {
    const n = N[i], q = N[i - 1], s = n.t + lag, joined = q && q.t + q.d > n.t - .3, I = joined ? n.m - q.m : 0;
    const a = lower(F, s - Math.min(.45, joined ? q.d * .6 : .45)), b = lower(F, s + Math.min(.45, n.d * .8));
    let best = null, top = .33;
    for (let k = Math.max(1, a); k < b; k++) {
      const f = F[k]; if (f.p == null) continue;
      const B = []; let nb = 0; for (let j = k; j < F.length && F[j].t < f.t + .13; j++) { nb++; if (F[j].p != null) B.push(F[j].p); }
      if (B.length < 2 || B.length < nb * .6) continue;
      let ev = 0, z = k - 1; while (z >= 0 && F[z].p == null) z--;
      const quiet = f.t - (z < 0 ? -9 : F[z].t) - .02;
      if (quiet > .045) ev += Math.abs(I) < .8 ? 1 : .55;
      if (Math.abs(I) >= .8) {
        const A = []; for (let j = z; j >= 0 && A.length < 8 && F[j].t > f.t - Math.max(.13, quiet + .13); j--) if (F[j].p != null) A.push(F[j].p);
        if (A.length > 1) {
          const ma = med(A), mb = med(B); let d = mb - ma; d = I + fold(d - I);
          if (d * I > 0 && Math.abs(d) >= Math.abs(I) * .5) {
            const mean = (X, m) => X.reduce((x, y) => x + Math.min(Math.abs(I), Math.abs(y - m)), 0) / X.length;
            ev += (.6 + .4 * (1 - Math.min(1, Math.abs(d - I) / Math.abs(I)))) * (1 - clip((mean(A, ma) + mean(B, mb)) / Math.abs(I)));
          }
        }
      }
      // a dip in loudness: a new syllable on the same breath
      let lo = f.e, pk = f.e, pb = 0;
      for (let j = k; j >= 0 && F[j].t > f.t - .09; j--) lo = Math.min(lo, F[j].e);
      for (let j = k; j < F.length && F[j].t < f.t + .1; j++) pk = Math.max(pk, F[j].e);
      for (let j = lower(F, f.t - .28); j < k && F[j].t < f.t - .06; j++) pb = Math.max(pb, F[j].e);
      const rim = Math.min(pk, pb);
      if (quiet <= .045 && lo < rim * .6 && f.e >= (lo + pk) / 2 && F[k - 1].e < (lo + pk) / 2) ev += (Math.abs(I) < .8 ? 1 : .3) * (1 - lo / rim);
      ev -= Math.abs(f.t - s) * .5;
      if (ev > top) { top = ev; best = f.t; }
    }
    return best;
  }

  function pass(F, N, o, lag) {
    const tolT = o.tolT || .15, on = N.map((_, i) => onset(F, N, i, lag)), at = [];
    N.forEach((n, i) => { let t = on[i] ?? n.t + lag; if (i && t < at[i - 1] + .04) { on[i] = null; t = Math.max(n.t + lag, at[i - 1] + .04); } at[i] = t; });
    return N.map((n, i) => {
      const s = n.t + lag, z = s + n.d, x = N[i + 1], rest = x ? x.t - n.t - n.d : 9, stop = x && rest < .3 ? at[i + 1] : Math.min(x ? at[i + 1] : 1e9, z + 1.2);
      const V = []; let hole = 0, last = null;
      for (let j = lower(F, at[i] - 1e-6); j < F.length && F[j].t < stop - 1e-6; j++) if (F[j].p != null) {
        if (last != null && F[j].t - last > .06) { if (F[j].t > z + .1 && last > z - .1) break; hole += F[j].t - last - .02; }
        V.push(F[j]); last = F[j].t;
      }
      const end = last == null ? null : last + .02, sung = end == null ? 0 : end - at[i] - hole;
      const G = V.filter(f => f.t >= at[i] + Math.min(.09, n.d * .25) && f.t < z + .1), D = (G.length ? G : V).map(f => fold(f.p - n.m));
      const r = { on: at[i], end, w: Math.max(.5, Math.min(2, n.b || 1)), V: V.map(f => ({ t: f.t - at[i], d: fold(f.p - n.m) })) };
      if (!D.length || sung < Math.min(.2, n.d * .25)) return Object.assign(r, { k: 'miss', p: 0, m: null, ts: null, dt: null, tc: 0, hs: 'short', hc: 0, c: 0, ok: false });
      const m = med(D), part = D.filter(d => Math.abs(d) <= o.tol).length / D.length;
      Object.assign(r, { m, p: Math.min(1, part / .7), k: part >= .5 ? 'hit' : m < 0 ? 'low' : 'high' });
      // timing: unknown stays unknown, and then it does not count
      if (on[i] == null) Object.assign(r, { dt: null, ts: null, tc: null });
      else { const d = on[i] - s; Object.assign(r, { dt: d, ts: Math.abs(d) <= tolT ? '' : d < 0 ? 'early' : 'late', tc: Math.abs(d) <= tolT ? 1 : clip(.4 - (Math.abs(d) - tolT) * 1.6) }); }
      // length: a late start or an early next note is already a timing matter, not counted twice
      const due = Math.min(at[i] + n.d, z, x && rest < .3 ? stop : 1e9), cut = Math.max(0, due - end) + Math.max(0, hole - .1), free = Math.max(.2, .15 / n.d);
      const over = rest >= .3 ? end - Math.max(at[i] + n.d, z) - .3 : 0;
      r.cut = cut; r.hs = cut / n.d > free ? 'short' : over > 0 ? 'long' : ''; r.hc = r.hs === 'short' ? clip(.4 - (cut / n.d - free)) : over > 0 ? clip(.5 - over / 2) : 1;
      // on a wrong pitch, good timing and length earn little
      const near = .3 + .7 * r.p; r.c = r.tc == null ? (r.p * 2 + r.hc * near) / 3 : r.p * .5 + (r.tc + r.hc) * .25 * near;
      r.ok = r.k === 'hit' && !r.ts && !r.hs;
      return r;
    });
  }

  // The same small delay on nearly every note is more likely the headset than the singer
  function rate(F, N, o) {
    let R = pass(F, N, o, 0), lag = 0; const D = R.map(r => r.dt).filter(d => d != null);
    if (o.lag !== false && D.length >= 6) {
      const m = med(D), sp = med(D.map(d => Math.abs(d - m)));
      if (m > .1 && m < .42 && sp < .05 && D.filter(d => Math.abs(d - m) < .1).length >= D.length * .75) { lag = m; R = pass(F, N, o, lag); }
    }
    return { notes: R, lag };
  }
  function total(R) { // parts and score, longer notes weigh more
    const avg = k => { let a = 0, b = 0; for (const r of R) if (r && r[k] != null) { a += r[k] * r.w; b += r.w; } return b ? a / b : null; };
    const all = R.filter(Boolean).length, known = R.filter(r => r && r.dt != null).length; // too few clear starts: no timing score
    return { tono: avg('p'), tiyempo: all && (known < Math.min(3, all) || known < all * .3) && R.some(r => r && r.k !== 'miss') ? null : avg('tc'), haba: avg('hc'), all: avg('c') };
  }
  root.Rate = { rate, total, one: (F, N, i, o) => pass(F, N.slice(Math.max(0, i - 1), i + 2), o, 0)[i ? 1 : 0] };
})(typeof window === 'undefined' ? globalThis : window);
