// Reads MusicXML (.musicxml, .xml, .mxl) into exact notes and times.
// Repeats, endings, D.C. and D.S. are written out in playing order, so the sheet runs once from start to end.
window.Score = (() => {
  const all = (e, s) => [...e.querySelectorAll(s)];
  const kid = (e, n) => { for (const c of e.children) if (c.localName === n) return c; return null; };
  const kids = (e, n) => [...e.children].filter(c => c.localName === n);
  const txt = (e, n) => { const c = e && kid(e, n); return c ? c.textContent.trim() : ''; };
  const fail = m => { const e = Error(m); e.user = true; throw e; };
  const EPS = 1e-4, LOOSE = .06; // files round triplets, so a measure may be a hair off

  // ---- .mxl is a zip holding one MusicXML file ----
  async function unzip(buf) {
    const d = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
    let e = buf.byteLength - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) fail('Sira ang .mxl na file.');
    const files = {}; let p = d.getUint32(e + 16, true);
    for (let n = d.getUint16(e + 10, true); n--;) {
      const nl = d.getUint16(p + 28, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { how: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), full: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true) };
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    const read = async f => {
      if (f.full > 60e6) fail('Masyadong malaki ang file.');
      const s = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = u8.subarray(s, s + f.size);
      return f.how ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : raw;
    };
    let name;
    if (files['META-INF/container.xml']) {
      const c = new DOMParser().parseFromString(decode(await read(files['META-INF/container.xml'])), 'text/xml');
      name = c.getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path');
    }
    if (!files[name]) name = Object.keys(files).find(n => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF'));
    if (!name) fail('Walang music sheet sa loob ng .mxl na file.');
    return decode(await read(files[name]));
  }
  const decode = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
  async function open(file) {
    if (file.size > 20e6) fail('Masyadong malaki ang file. Hanggang 20 MB lang.');
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return unzip(buf);
    if (b[0] === 0x25 && b[1] === 0x50) fail('PDF ito. Hindi pa kaya. Kunan ng screenshot, saka gamitin ang “Kunan ang sheet (photo)”.');
    if (b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68) fail('MIDI ito. MusicXML pa lang ang kaya ngayon.');
    if (b[0] === 0x89 || b[0] === 0xff && b[1] === 0xd8) fail('Larawan ito. Gamitin ang “Kunan ang sheet (photo)”.');
    return decode(b);
  }

  // ---- Playing order ----
  function order(ms, warn) {
    const n = ms.length, M = ms.map(() => ({ times: 2 })); let open = null;
    ms.forEach((cols, i) => {
      const m = M[i];
      for (const c of cols) {
        for (const r of all(c, 'repeat')) { if (r.getAttribute('direction') === 'forward') m.fwd = true; else { m.back = true; m.times = Math.max(m.times, +r.getAttribute('times') || 2); } }
        for (const s of all(c, 'sound')) for (const a of ['segno', 'coda', 'dacapo', 'dalsegno', 'tocoda', 'fine']) if (s.hasAttribute(a)) m[a] = s.getAttribute(a) || 'yes';
        for (const w of all(c, 'words')) if (/\bD\.?\s?[CS]\.?(\s|$)|da capo|dal segno/i.test(w.textContent)) m.word = true;
      }
      const es = all(cols[0], 'ending');
      for (const e of es) if (e.getAttribute('type') === 'start') open = (e.getAttribute('number') || '1').split(/[\s,]+/).map(Number).filter(Boolean);
      if (open) m.end = open;
      else if (es.length) m.stray = parseInt(es[0].getAttribute('number')) || 1; // an ending whose start is missing from the file
      if (es.some(e => e.getAttribute('type') !== 'start')) open = null;
    });
    M.forEach((m, i) => { if (m.stray) m.end = [Math.max(1, M[i + 1]?.end ? Math.min(...M[i + 1].end) - 1 : m.stray)]; });
    M.forEach((m, i) => { const e = M[i + 1]?.end; if (m.back && !m.end && e && Math.min(...e) > 1) m.end = [Math.min(...e) - 1]; });
    for (let i = 0; i < n;) { // highest ending number in each run of endings
      if (!M[i].end) { i++; continue; }
      let j = i, top = 0; while (j < n && M[j].end && !(j > i && M[j].fwd)) top = Math.max(top, ...M[j++].end);
      for (; i < j; i++) { M[i].top = top; M[i].times = Math.max(M[i].times, top); }
    }
    if (M.some(m => m.word) && !M.some(m => m.dacapo || m.dalsegno)) warn('May “D.C.” o “D.S.” na nakasulat lang, walang utos sa file. Hindi inulit ang bahaging iyon.');
    const out = []; let i = 0, start = 0, pass = 1, jumped = false;
    while (i < n) {
      if (out.length > 4000) fail('Masyadong mahaba ang mga repeat ng sheet na ito.');
      const m = M[i];
      const late = m.fwd && i !== start && m.end && m.end.includes(pass); // a new repeat that opens inside an ending
      if (m.fwd && i !== start && !late) { start = i; pass = 1; }
      if (m.end && !m.end.includes(jumped ? m.top : pass)) { i++; continue; }
      out.push(i);
      if (late) { start = i; pass = 1; if (!m.back) { i++; continue; } }
      if (jumped && m.fine) break;
      if (jumped && m.tocoda) { const c = M.findIndex((x, k) => k > i && x.coda); if (c > 0) { i = c; start = c; pass = 1; continue; } }
      if (m.back && !jumped) { if (pass < m.times) { pass++; i = start; continue; } start = i + 1; pass = 1; }
      else if (m.end && !m.fwd && !(M[i + 1] || {}).end) { start = i + 1; pass = 1; }
      if (!jumped && (m.dacapo || m.dalsegno)) { jumped = true; i = m.dacapo ? 0 : Math.max(0, M.findIndex(x => x.segno)); start = i; pass = 1; continue; }
      i++;
    }
    const lost = M.map((_, k) => k).filter(k => !out.includes(k));
    if (lost.length && !jumped) warn(`May ${lost.length} measure na hindi naabot dahil sa ayos ng repeat (unang nawala: ika-${lost[0] + 1}). Tingnan ang sheet mo.`);
    return out;
  }

  const STATE = ['divisions', 'key', 'time', 'staves', 'clef', 'transpose'];
  function parse(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) fail('Hindi mabasa ang file. MusicXML ba ito?');
    const root = doc.documentElement;
    if (root.localName === 'score-timewise') fail('Lumang ayos ng MusicXML ito (timewise). I-export ulit bilang partwise.');
    if (root.localName !== 'score-partwise') fail('Hindi music sheet ang file na ito.');
    const warnings = [], notes_ = [], warn = t => { if (!warnings.includes(t)) warnings.push(t); };
    const names = {}; for (const p of all(root, 'part-list > score-part')) names[p.getAttribute('id')] = txt(p, 'part-name');
    const parts = kids(root, 'part'); if (!parts.length) fail('Walang nota ang sheet na ito.');
    const src = parts.map(p => kids(p, 'measure')), count = Math.max(...src.map(s => s.length));
    if (!count) fail('Walang nota ang sheet na ito.');
    if (src.some(s => s.length !== count)) warn('Hindi pare-pareho ang bilang ng measure ng mga instrumento.');
    const cols = [...Array(count)].map((_, i) => src.map(s => s[i]).filter(Boolean));
    const seq = order(cols, warn);

    // Settings in force before each original measure, to restore after a jump
    const states = src.map(ms => { let s = {}, q = null; return ms.map(m => {
      const before = { s, q }; s = { ...s };
      for (const c of all(m, 'attributes, sound[tempo], metronome')) {
        if (c.localName !== 'attributes') { q = tempoOf(c) || q; continue; }
        for (const x of c.children) if (STATE.includes(x.localName)) s[x.localName + (x.getAttribute('number') || '')] = x;
      }
      return before; }); });
    const same = (a, b) => a === b || !!a && !!b && a.outerHTML === b.outerHTML;

    // Write the score out in playing order
    const seen = {}, turn = seq.map(i => seen[i] = (seen[i] || 0) + 1);
    parts.forEach((p, pi) => {
      const made = []; let live = {};
      seq.forEach((mi, k) => {
        const o = src[pi][mi]; if (!o) return;
        const m = o.cloneNode(true);
        if (k && seq[k - 1] !== mi - 1) {
          const want = states[pi][mi].s, a = doc.createElement('attributes');
          for (const key of Object.keys(want).sort((x, y) => STATE.findIndex(s => x.startsWith(s)) - STATE.findIndex(s => y.startsWith(s)))) if (!same(want[key], live[key])) a.append(want[key].cloneNode(true));
          if (a.children.length) m.prepend(a);
          if (states[pi][mi].q) { const s = doc.createElement('sound'); s.setAttribute('tempo', states[pi][mi].q); m.prepend(s); }
          live = { ...want };
        }
        for (const c of all(o, 'attributes > *')) if (STATE.includes(c.localName)) live[c.localName + (c.getAttribute('number') || '')] = c;
        for (const x of all(m, 'repeat, ending')) x.remove();
        for (const b of kids(m, 'barline')) if (!kid(b, 'fermata')) { const st = txt(b, 'bar-style'); if (/heavy|dott|light-light/.test(st) && k < seq.length - 1 || !b.children.length) b.remove(); }
        for (const x of all(m, 'print')) x.remove();
        for (const x of all(m, '[id]')) x.removeAttribute('id');
        kids(m, 'note').forEach((x, j) => x.setAttribute('id', `s${pi}-${k}-${j}`));
        made.push(m);
      });
      p.replaceChildren(...made);
    });
    for (const x of all(root, 'credit, defaults > page-layout, defaults > system-layout')) x.remove();

    // ---- Exact times, in quarter notes ----
    const measures = seq.map((mi, k) => ({ n: (cols[mi][0].getAttribute('number') || mi + 1) + '', src: mi, turn: turn[k], len: 0, b: 0 }));
    const raw = []; let grace = 0, drums = 0; const tempoAt = [];
    parts.forEach((p, pi) => {
      let div = 1, shift = {}, time = null, fifths = 0, vo = '1';
      kids(p, 'measure').forEach((m, k) => {
        const Q = measures[k]; let pos = 0, last = 0, top = 0, j = -1;
        for (const e of m.children) switch (e.localName) {
          case 'attributes':
            div = +txt(e, 'divisions') || div;
            for (const t of kids(e, 'transpose')) shift[t.getAttribute('number') || ''] = (+txt(t, 'chromatic') || 0) + 12 * (+txt(t, 'octave-change') || 0);
            for (const t of kids(e, 'time').slice(0, 1)) time = kid(t, 'senza-misura') ? null : { n: kids(t, 'beats').map(x => x.textContent), d: kids(t, 'beat-type').map(x => +x.textContent) };
            if (kid(e, 'key')) fifths = +txt(kid(e, 'key'), 'fifths') || 0;
            break;
          case 'backup': pos = Math.max(0, pos - txt(e, 'duration') / div); break;
          case 'forward': pos += txt(e, 'duration') / div; top = Math.max(top, pos); break;
          case 'sound': case 'direction': {
            const s = e.localName === 'sound' ? e : e.querySelector('sound[tempo]') || e.querySelector('metronome'), q = s && tempoOf(s);
            if (q) tempoAt.push({ k, pos: pos + (+txt(e, 'offset') || 0) / div, q });
            break; }
          case 'note': {
            j++;
            if (kid(e, 'grace')) { if (!kid(e, 'chord')) grace++; break; }
            const len = (+txt(e, 'duration') || 0) / div, b = kid(e, 'chord') ? last : pos;
            if (!kid(e, 'chord')) { last = pos; pos += len; top = Math.max(top, pos); }
            const pt = kid(e, 'pitch'); if (kid(e, 'unpitched')) drums++;
            if (!pt || kid(e, 'cue') || !len) break;
            vo = txt(e, 'voice') || (kid(e, 'chord') ? vo : '1');
            const ac = kid(pt, 'alter') ? 0 : { sharp: 1, flat: -1, 'double-sharp': 2, 'sharp-sharp': 2, 'flat-flat': -2 }[txt(e, 'accidental')] || 0;
            const st = txt(e, 'staff') || '1', ties = kids(e, 'tie').length ? kids(e, 'tie') : all(e, 'notations > tied');
            raw.push({ k, pos: b, len, id: `s${pi}-${k}-${j}`, part: pi, staff: st, voice: vo,
              midi: 12 * (+txt(pt, 'octave') + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[txt(pt, 'step')] + (+txt(pt, 'alter') || ac) + (shift[st] ?? shift[''] ?? 0),
              t0: ties.some(t => t.getAttribute('type') === 'stop'), t1: ties.some(t => t.getAttribute('type') === 'start'), w: lyric(e, Q.turn) });
          }
        }
        if (Q.len && top && Math.abs(Q.len - top) > LOOSE) Q.uneven = true;
        Q.len = Math.max(Q.len, top);
        if (!pi || !Q.time) { Q.time = time; Q.fifths = fifths; }
        Q.implicit = Q.implicit || m.getAttribute('implicit') === 'yes';
      });
    });
    let b = 0; for (const q of measures) {
      q.full = q.time ? q.time.n.reduce((a, n, i) => a + n.split('+').reduce((x, y) => x + +y, 0) * 4 / (q.time.d[i] || 4), 0) : q.len;
      if (!q.len || Math.abs(q.len - q.full) < LOOSE) q.len = q.full; q.b = b; b += q.len;
    }
    const total = b, bad = new Set();
    measures.forEach((q, k) => {
      const d = q.len - q.full, nb = [measures[k - 1], measures[k + 1]];
      if (Math.abs(d) < LOOSE && !q.uneven) return;
      if (d < 0 && !q.uneven && (!k || k === measures.length - 1 || q.implicit || nb.some(x => x && x.len < x.full - LOOSE && Math.abs(x.len + q.len - q.full) < LOOSE))) return; // pickup, or one measure split in two
      bad.add(`${q.n} (${+q.len.toFixed(2)} beat, dapat ${+q.full.toFixed(2)})`);
    });
    if (bad.size) warn(`Hindi tugma ang bilang ng beat sa measure ${[...bad].slice(0, 6).join(', ')}${bad.size > 6 ? ` at ${bad.size - 6} pa` : ''}. Tingnan ang sheet mo.`);
    const info = [];
    if (seq.length > count || new Set(seq).size < count) info.push('Isinulat nang buo ang mga repeat, ayon sa pagkakasunod ng tugtog.');
    if (grace) info.push(`${grace} grace note: makikita, pero hindi kasama sa score at tugtog.`);
    if (drums) info.push('Hindi tutugtugin ang drums.');
    for (const r of raw) r.b = measures[r.k].b + r.pos;
    raw.sort((x, y) => x.b - y.b || x.midi - y.midi);
    if (!raw.length) fail('Walang nota ang sheet na ito.');

    let tempo = tempoAt.map(t => ({ b: measures[t.k].b + Math.max(0, t.pos), q: t.q })).sort((x, y) => x.b - y.b);
    const noTempo = !tempo.length; if (noTempo) info.push('Walang tempo sa file. 90 bpm muna, ayusin sa Bilis.');
    if (!tempo.length || tempo[0].b > EPS) tempo.unshift({ b: 0, q: tempo.length && tempo[0].b < measures[0].len + EPS ? tempo[0].q : tempo[0]?.q || 90 });
    tempo = tempo.filter((t, i) => !i || t.q !== tempo[i - 1].q || t.b === tempo[i - 1].b).filter((t, i, a) => !(a[i + 1] && a[i + 1].b - t.b < EPS));

    // ---- Lines the user may sing ----
    const V = new Map();
    for (const r of raw) {
      const key = r.part + '|' + r.voice; let v = V.get(key);
      if (!v) V.set(key, v = { key, part: r.part, voice: r.voice, n: 0, words: 0, sum: 0, staves: {} });
      v.n++; v.words += !!r.w; v.sum += r.midi; v.staves[r.staff] = (v.staves[r.staff] || 0) + 1;
    }
    const voices = [...V.values()];
    for (const v of voices) {
      v.staff = Object.keys(v.staves).sort((x, y) => v.staves[y] - v.staves[x])[0]; v.mean = v.sum / v.n;
      const mates = voices.filter(x => x.part === v.part), pn = names[parts[v.part].getAttribute('id')] || `Instrumento ${v.part + 1}`;
      v.label = pn + (mates.length > 1 ? `, ${v.staff > 1 || new Set(mates.map(x => Object.keys(x.staves)[0])).size > 1 ? `staff ${v.staff}, ` : ''}boses ${v.voice}` : '') + (v.words ? ' (may lyrics)' : '');
    }
    voices.sort((x, y) => x.part - y.part || x.staff - y.staff || x.voice - y.voice);
    const best = voices.slice().sort((x, y) => (y.words > 3) - (x.words > 3) || (x.words > 3 ? y.words - x.words : 0) || (y.n > 8) - (x.n > 8) || x.part - y.part || x.staff - y.staff || y.mean - x.mean)[0];

    const join = list => { // merge tied notes into one sound
      const hold = new Map(), out = [];
      for (const r of list) {
        const key = r.part + '|' + r.midi, h = hold.get(key);
        if (r.t0 && h && Math.abs(h.b + h.len - r.b) < LOOSE) { h.len += r.len; h.ids.push(r.id); if (!r.t1) hold.delete(key); continue; }
        const o = { b: r.b, len: r.len, midi: r.midi, ids: [r.id], w: r.w, part: r.part, voice: r.voice, k: r.k };
        out.push(o); if (r.t1) hold.set(key, o);
      }
      return out;
    };
    const joined = join(raw);
    function line(key) { // top note of the chosen voice is the melody, the rest is accompaniment
      const mine = joined.filter(r => r.part + '|' + r.voice === key), notes = [];
      for (const r of mine) {
        const p = notes[notes.length - 1];
        if (p && Math.abs(p.b - r.b) < EPS) { if (r.midi > p.midi) notes[notes.length - 1] = { ...r, w: r.w || p.w }; else p.w = p.w || r.w; }
        else notes.push({ ...r });
      }
      notes.forEach((n, i) => { const x = notes[i + 1]; if (x && n.b + n.len > x.b) n.len = x.b - n.b; });
      const used = new Set(notes.map(n => n.ids[0]));
      return { notes, chords: joined.filter(r => !used.has(r.ids[0])) };
    }
    const title = txt(kid(root, 'work'), 'work-title') || txt(root, 'movement-title');
    return { title, by: all(root, 'identification > creator').map(c => c.textContent.trim())[0] || '', xml: new XMLSerializer().serializeToString(doc), measures, total, tempo, noTempo, voices, best: best.key, line, joined, raw, order: seq, warnings, info };
  }
  function tempoOf(e) {
    if (e.localName === 'sound') return +e.getAttribute('tempo') || 0;
    const per = parseFloat((txt(e, 'per-minute').match(/[\d.]+/) || [])[0]), unit = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 }[txt(e, 'beat-unit')];
    const dots = kids(e, 'beat-unit-dot').length; return per && unit ? per * unit * (2 - 2 ** -dots) : 0;
  }
  function lyric(e, turn) {
    const ls = kids(e, 'lyric'); if (!ls.length) return '';
    const l = ls.find(x => (x.getAttribute('number') || '1') === '' + turn) || ls[0]; let s = '';
    for (const c of l.children) if (c.localName === 'text') s += c.textContent; else if (c.localName === 'elision') s += c.textContent || ' ';
    const sy = kids(l, 'syllabic').pop()?.textContent; return s.trim() && s.trim() + (sy === 'begin' || sy === 'middle' ? '-' : '');
  }
  function only(xml, keep) { // keep some instruments, for sheets with too many to show
    const d = new DOMParser().parseFromString(xml, 'text/xml'), P = kids(d.documentElement, 'part'), ids = keep.map(i => P[i].getAttribute('id'));
    for (const p of P) if (!ids.includes(p.getAttribute('id'))) p.remove();
    for (const p of all(d.documentElement, 'part-list > score-part')) if (!ids.includes(p.getAttribute('id'))) p.remove();
    for (const p of all(d.documentElement, 'part-list > part-group')) p.remove();
    return new XMLSerializer().serializeToString(d);
  }
  // For beginners: one staff with just the notes to sing. used: ids of those notes
  function melody(xml, part, used, voice) {
    const d = new DOMParser().parseFromString(only(xml, [part]), 'text/xml'), p = kid(d.documentElement, 'part'); let staff = '1';
    for (const n of all(p, 'note')) if (used.has(n.getAttribute('id'))) { staff = txt(n, 'staff') || '1'; break; }
    for (const m of kids(p, 'measure')) {
      const keep = [], words = []; let pos = 0, last = 0, group = null;
      for (const e of [...m.children]) {
        const t = e.localName, dur = +txt(e, 'duration') || 0;
        if (t === 'note') {
          const chord = kid(e, 'chord'), at = chord ? last : pos; if (!chord && !kid(e, 'grace')) { last = pos; pos += dur; }
          e.remove(); if (kid(e, 'grace')) continue;
          const rest = kid(e, 'rest') && (txt(e, 'voice') || '1') === voice;
          if (used.has(e.getAttribute('id')) || rest) { chord?.remove(); for (const x of kids(e, 'staff')) x.remove(); keep.push({ e, at, dur, rest }); }
          else if (kid(e, 'lyric')) words.push({ e, at, near: ((txt(e, 'voice') || '1') === voice ? 2 : 0) + ((txt(e, 'staff') || '1') === staff ? 1 : 0) });
        } else if (t === 'backup') { pos -= dur; e.remove(); } else if (t === 'forward') { pos += dur; e.remove(); }
        else if (t === 'attributes') {
          for (const x of [...e.children]) { const n = x.getAttribute('number'); if (x.localName === 'staves' || n && n !== staff && /clef|key|time|staff-details/.test(x.localName)) x.remove(); else if (/clef|key|time/.test(x.localName)) x.removeAttribute('number'); }
          e.remove(); if (e.children.length) keep.push({ e, at: pos, dur: 0 });
        } else if (t === 'barline') { e.remove(); keep.push({ e, at: 1e9, dur: 0, end: e.getAttribute('location') !== 'left' }); }
        else if (t !== 'print') e.remove();
      }
      // A word may sit on another note of the chord: give it to the note that stays
      for (const k of keep) if (k.dur && !k.rest && !kid(k.e, 'lyric')) {
        const w = words.filter(x => Math.abs(x.at - k.at) < 1e-6 && x.near).sort((a, b) => b.near - a.near)[0];
        if (w) for (const l of kids(w.e, 'lyric')) k.e.append(l.cloneNode(true));
      }
      const bars = keep.filter(k => k.at === 1e9), L = keep.filter(k => k.at < 1e9).map((k, i) => ({ ...k, i })).sort((a, b) => a.at - b.at || a.dur - b.dur || a.i - b.i); let cur = 0;
      for (const b of bars) if (!b.end) m.append(b.e);
      L.forEach((k, i) => {
        if (k.dur && k.at < cur - 1e-6 || k.rest && L.some(x => !x.rest && x.dur && x.at < k.at + k.dur - 1e-6 && x.at + x.dur > k.at + 1e-6)) return;
        if (k.at > cur + 1e-6) { const f = d.createElement('forward'), u = d.createElement('duration'); u.textContent = k.at - cur; f.append(u); m.append(f); cur = k.at; }
        m.append(k.e); cur += k.dur;
      });
      for (const b of bars) if (b.end) m.append(b.e);
    }
    return new XMLSerializer().serializeToString(d);
  }
  return { open, parse, only, melody };
})();
