/*
 * Mood Indigo Companion (built on LitFest Companion)
 * Live programme + interactive campus map. Plain JavaScript, no build step, no dependencies,
 * so it runs from GitHub Pages, any static host, or straight from disk (file://).
 *
 * Reads window.LITFEST_PROGRAMME (data/programme.js) and window.LITFEST_CAMPUS (data/campus.js).
 * See docs/ARCHITECTURE.md for how the pieces fit together.
 */
(function () {
  "use strict";

  var VERSION = "1.12.1";
  var P = window.LITFEST_PROGRAMME;
  var C = window.LITFEST_CAMPUS;
  var ENV = window.LITFEST_ENV || "web"; // "web" | "offline" | "artifact"
  var SVGNS = "http://www.w3.org/2000/svg";
  var SNAP = 5; // minutes

  if (!P || !C) {
    document.body.innerHTML = '<p style="padding:24px;font-family:system-ui">The programme data did not load. Check that data/programme.js and data/campus.js are next to index.html.</p>';
    return;
  }

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function toMin(hhmm) { var a = hhmm.split(":"); return (+a[0]) * 60 + (+a[1]); }
  function fmt(m) {
    m = Math.round(m);
    var h = Math.floor(m / 60) % 24, mm = m % 60;
    return (h % 12 || 12) + ":" + pad(mm) + " " + (h >= 12 ? "PM" : "AM");
  }
  function fmtRange(a, b) {
    var sa = fmt(a), sb = fmt(b);
    if (sa.slice(-2) === sb.slice(-2)) sa = sa.slice(0, -3);
    return sa + "\u2013" + sb;
  }
  function dur(m) {
    var h = Math.floor(m / 60), r = m % 60;
    if (!h) return r + " min";
    return h + " hr" + (r ? " " + r + " min" : "");
  }
  function relIn(m) { return "in " + dur(Math.max(1, Math.round(m))); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var ICONS = {
    bookmark: '<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.6v.2"/>',
    route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/>',
    access: '<circle cx="12.5" cy="4.2" r="1.7"/><path d="M11.5 7.5v6h5.5l2.5 5.5"/><path d="M8.6 10.6a5.6 5.6 0 1 0 7.6 7.2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    gate: '<path d="M4 20V10a8 8 0 0 1 16 0v10"/><path d="M8.5 20v-8M12 20V9M15.5 20v-8M3 20h18"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    expand: '<path d="M4 14v6h6M20 10V4h-6M4 20l6.5-6.5M20 4l-6.5 6.5"/>',
    shrink: '<path d="M10 20v-6H4M14 4v6h6M4 20l6-6M20 4l-6 6"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.2"/>',
    door: '<path d="M6 21V4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21M3.5 21h17"/><path d="M14.5 12.5v.4"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22"/>',
    spot: '<path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10z"/><path d="M12 8v5M9.5 10.5h5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    hands: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 10.5V5a1.5 1.5 0 0 1 3 0v5.5M13 10.5V6.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6 7-2.6 0-4.2-1.4-5.4-3.6L3.3 14a1.4 1.4 0 0 1 2.3-1.5L7 14.5"/>',
    calm: '<path d="M3 20 12 5l9 15z"/><path d="M9.5 20 12 15.5l2.5 4.5"/>',
    aid: '<rect x="3.5" y="7" width="17" height="12.5" rx="2"/><path d="M9 7V5h6v2M12 10.5v5.5M9.2 13.2h5.6"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="m9 21 2.5-6.5L14 17v4M8 12l2.5-4.5 4 1 2 3.5M10.5 7.5 9 14"/>'
  };
  function icon(name, cls) {
    return '<svg class="i' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }
  function hydrateIcons(root) {
    $$("[data-icon]", root).forEach(function (el) {
      var tmp = document.createElement("span");
      tmp.innerHTML = icon(el.getAttribute("data-icon"), el.className);
      el.replaceWith(tmp.firstChild);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Data preparation                                                    */
  /* ------------------------------------------------------------------ */
  var VENUES = {};
  C.venues.forEach(function (v) { VENUES[v.id] = v; });

  var DAYS = P.days.map(function (d) {
    var sessions = d.sessions.map(function (s) {
      var v = VENUES[s.venue] || {};
      var o = Object.assign({}, s);
      o.s = toMin(s.start); o.e = toMin(s.end);
      o.v = v;
      o.hay = norm([s.title, s.subtitle, s.overline, s.people, s.chair, s.kind, s.room, s.about, v.name, v.short, v.place].concat((s.categories || []).map(function (c) { return P.categories[c] || c; })).join(" "));
      return o;
    }).sort(function (a, b) { return a.s - b.s || a.e - b.e || a.title.localeCompare(b.title); });
    var lanes = [];
    sessions.forEach(function (s) { if (lanes.indexOf(s.venue) < 0) lanes.push(s.venue); });
    var order = C.venues.map(function (v) { return v.id; });
    lanes.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return {
      date: d.date, label: d.label, short: d.short || d.label, tag: d.tag, dshort: d.dshort,
      w0: toMin(d.window.start), w1: toMin(d.window.end),
      sessions: sessions, lanes: lanes,
      byId: sessions.reduce(function (m, s) { m[s.id] = s; return m; }, {})
    };
  });

  /* ------------------------------------------------------------------ */
  /* Clock (always Asia/Kolkata, whatever the device's time zone)        */
  /* ------------------------------------------------------------------ */
  var DTF = new Intl.DateTimeFormat("en-GB", { timeZone: P.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  var demo = null; // ?demo=2026-10-25T15:10 or ?demo=15:10 pretends it is that moment, then runs on
  (function () {
    try {
      var q = new URLSearchParams(location.search).get("demo");
      if (!q) return;
      var m = q.match(/^(?:(\d{4}-\d{2}-\d{2})T)?(\d{1,2}):(\d{2})$/);
      if (m) demo = { date: m[1] || P.days[0].date, min: (+m[2]) * 60 + (+m[3]), t0: Date.now() };
      if (demo && m[1]) { var ln = lateNight({ date: demo.date, min: demo.min }); demo.date = ln.date; demo.min = ln.min; }
    } catch (e) { /* no URL access */ }
  })();
  function now() {
    if (demo) { var el = (Date.now() - demo.t0) / 60000; return { date: demo.date, min: demo.min + el }; }
    var p = {};
    DTF.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return lateNight({ date: p.year + "-" + p.month + "-" + p.day, min: (+p.hour) * 60 + (+p.minute) + (+p.second) / 60 });
  }
  // After midnight, a show that started the evening before is still on "yesterday's" programme:
  // 00:40 on 22 Dec is minute 1480 of 21 Dec while that day's window runs past 24:00.
  function lateNight(n) {
    var t = new Date(n.date + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() - 1);
    var prev = t.toISOString().slice(0, 10);
    for (var i = 0; i < DAYS.length; i++) {
      if (DAYS[i].date === prev && n.min + 1440 < DAYS[i].w1) return { date: prev, min: n.min + 1440 };
    }
    return n;
  }

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  var S = {
    day: 0,
    t: 0,              // playhead, minutes since midnight
    follow: false,     // playhead tracks the real clock
    selected: null,    // session id
    venue: null,       // venue filter id
    q: "", cat: null, isl: false,
    tab: "programme",
    from: store("mi-from") || "g2", // day visitors enter only by the Main Gate (Gate 2) // "auto" | "g1" | "g2" | "g3" | "me" | "spot"
    spot: null,
    picking: false,
    amen: store("mi-amen") === "1",
    access: store("mi-access") === "1",
    plan: {},
    mapBig: false
  };
  (function pickDay() {
    var n = now();
    DAYS.forEach(function (d, i) { if (d.date === n.date) S.day = i; });
  })();
  function D() { return DAYS[S.day]; }
  function planKey() { return "mi-plan-" + D().date; }
  function loadPlan() {
    S.plan = {};
    try { (JSON.parse(store(planKey()) || "[]") || []).forEach(function (id) { if (D().byId[id]) S.plan[id] = true; }); } catch (e) {}
  }
  function savePlan() { store(planKey(), JSON.stringify(Object.keys(S.plan))); }
  function planList() { return D().sessions.filter(function (s) { return S.plan[s.id]; }); }
  loadPlan();
  try { var sp = JSON.parse(store("mi-spot") || "null"); if (sp && sp.length === 2) S.spot = sp; } catch (e) {}
  // "My spot" and "Closest gate" were dropped from the From list (1.3.3): fall back to the Main Gate.
  if (S.from === "spot" || S.from === "auto") S.from = "g2";

  function isFestivalDay() { return now().date === D().date; }
  function liveMinute() { return Math.floor(now().min); }
  function busiestMinute() {
    var d = D(), best = d.w0, bestN = -1;
    for (var m = d.w0; m <= d.w1; m += SNAP) {
      var n = 0;
      d.sessions.forEach(function (s) { if (m >= s.s && m < s.e) n++; });
      if (n > bestN) { bestN = n; best = m; }
    }
    return best;
  }
  function initialTime() {
    if (isFestivalDay()) { S.follow = true; S.t = liveMinute(); return; }
    S.follow = false;
    S.t = busiestMinute();
  }
  initialTime();

  function stateAt(s, t) {
    if (t >= s.e) return "done";
    if (t >= s.s) return "live";
    if (s.s - t <= 60) return "soon";
    return "later";
  }
  function venueStatus(vid, t) {
    var list = D().sessions.filter(function (s) { return s.venue === vid; });
    if (!list.length) return { state: "none" };
    var live = list.filter(function (s) { return t >= s.s && t < s.e; });
    if (live.length) return { state: "live", session: live[live.length - 1], all: live };
    var next = list.filter(function (s) { return s.s > t; })[0];
    if (!next) return { state: "idle" };
    return { state: next.s - t <= 60 ? "soon" : "open", session: next };
  }

  /* ------------------------------------------------------------------ */
  /* Walking network and directions (Dijkstra on the traced walkways)    */
  /* ------------------------------------------------------------------ */
  var GRAPH = (function () {
    var nodes = {}, key = function (p) { return p[0] + "," + p[1]; };
    function add(a, b) {
      var ka = key(a), kb = key(b), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      (nodes[ka] = nodes[ka] || { p: a, e: {} }).e[kb] = d;
      (nodes[kb] = nodes[kb] || { p: b, e: {} }).e[ka] = d;
    }
    function nearest(pt) {
      var best = null, bd = Infinity;
      Object.keys(nodes).forEach(function (k) {
        var q = nodes[k].p, d = Math.hypot(q[0] - pt[0], q[1] - pt[1]);
        if (d < bd) { bd = d; best = q; }
      });
      return best;
    }
    C.paths.forEach(function (path) { for (var i = 1; i < path.pts.length; i++) add(path.pts[i - 1], path.pts[i]); });
    // Step-free entrances and amenity markers join the network at their nearest walkway point.
    function link(pt) { if (!nodes[key(pt)]) { var n = nearest(pt); if (n) add(pt, n); } }
    C.venues.forEach(function (v) { (v.access || []).forEach(link); });
    Object.keys(C.amenities).forEach(function (n) { C.amenities[n].at.forEach(link); });
    return { nodes: nodes, key: key, nearest: nearest };
  })();
  function shortest(from, to) {
    var N = GRAPH.nodes, src = GRAPH.key(from), dst = GRAPH.key(to);
    if (!N[src] || !N[dst]) return null;
    var dist = {}, prev = {}, done = {}, heap = [[0, src]];
    dist[src] = 0;
    function push(it) { heap.push(it); var i = heap.length - 1; while (i) { var j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; var t = heap[i]; heap[i] = heap[j]; heap[j] = t; i = j; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var i = 0; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return top; }
    while (heap.length) {
      var u = pop()[1];
      if (u === dst) break;
      if (done[u]) continue;
      done[u] = true;
      var es = N[u].e;
      for (var v in es) {
        var alt = dist[u] + es[v];
        if (dist[v] === undefined || alt < dist[v]) { dist[v] = alt; prev[v] = u; push([alt, v]); }
      }
    }
    if (dist[dst] === undefined) return null;
    var pts = [], k = dst;
    while (k) { pts.unshift(N[k].p); k = prev[k]; }
    return { pts: pts, len: dist[dst] };
  }

  /* ------------------------------------------------------------------ */
  /* Where am I? Live GPS position, or a spot the visitor taps            */
  /* ------------------------------------------------------------------ */
  var GEO = C.geo || {};
  var CAL_KEY = "mi-calib";
  var ME = { on: false, watch: null, pending: false, fix: null, map: null, onCampus: false, msg: "" };
  var FIT = null;
  function calibPoints() {
    var byId = {}, order = [];
    function put(p, i) { var k = p.id || ("p" + i); if (!(k in byId)) order.push(k); byId[k] = p; }
    (GEO.points || []).forEach(put);
    try { (JSON.parse(store(CAL_KEY) || "[]") || []).forEach(put); } catch (e) {}
    return order.map(function (k) { return byId[k]; });
  }
  function localPoints() { try { return JSON.parse(store(CAL_KEY) || "[]") || []; } catch (e) { return []; } }
  function toLocal(lat, lon) { // metres east and metres south of the campus centre
    var c = GEO.centre || [lat, lon], R = 6371008, rad = Math.PI / 180;
    return [(lon - c[1]) * rad * R * Math.cos(c[0] * rad), -(lat - c[0]) * rad * R];
  }
  function metresBetween(a, b) { var p = toLocal(a[0], a[1]), q = toLocal(b[0], b[1]); return Math.hypot(p[0] - q[0], p[1] - q[1]); }
  function det3(m) { return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); }
  function solve3(m, v) {
    var d = det3(m); if (Math.abs(d) < 1e-9) return null;
    return [0, 1, 2].map(function (c) { var k = m.map(function (row, r) { var x = row.slice(); x[c] = v[r]; return x; }); return det3(k) / d; });
  }
  // Similarity (scale, rotation, shift) by least squares, using complex numbers.
  function fitSimilarity(zs, ws) {
    var n = zs.length, zm = [0, 0], wm = [0, 0];
    zs.forEach(function (z, i) { zm[0] += z[0] / n; zm[1] += z[1] / n; wm[0] += ws[i][0] / n; wm[1] += ws[i][1] / n; });
    var nr = 0, ni = 0, den = 0;
    zs.forEach(function (z, i) {
      var a = z[0] - zm[0], b = z[1] - zm[1], c = ws[i][0] - wm[0], d = ws[i][1] - wm[1];
      nr += c * a + d * b; ni += d * a - c * b; den += a * a + b * b;
    });
    if (den < 400) return null;
    var A = [nr / den, ni / den];
    return { type: "similarity", m: [A[0], -A[1], wm[0] - (A[0] * zm[0] - A[1] * zm[1]), A[1], A[0], wm[1] - (A[0] * zm[1] + A[1] * zm[0])] };
  }
  // Affine (allows the schematic map to be stretched differently across and down) with 4+ points.
  function fitAffine(zs, ws) {
    var S2 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    zs.forEach(function (z, i) {
      var r = [z[0], z[1], 1];
      for (var a = 0; a < 3; a++) { for (var b = 0; b < 3; b++) S2[a][b] += r[a] * r[b]; bx[a] += r[a] * ws[i][0]; by[a] += r[a] * ws[i][1]; }
    });
    var X = solve3(S2, bx), Y = solve3(S2, by);
    if (!X || !Y) return null;
    var f = { type: "affine", m: [X[0], X[1], X[2], Y[0], Y[1], Y[2]] };
    var det = f.m[0] * f.m[4] - f.m[1] * f.m[3], sim = fitSimilarity(zs, ws);
    if (!sim || det <= 0) return null;
    var ss = sim.m[0] * sim.m[4] - sim.m[1] * sim.m[3];
    if (det / ss < 0.6 || det / ss > 1.6) return null; // nearly in a line: the stretch can't be trusted
    return f;
  }
  function applyFit(f, z) { return [f.m[0] * z[0] + f.m[1] * z[1] + f.m[2], f.m[3] * z[0] + f.m[4] * z[1] + f.m[5]]; }
  function fitGeo() {
    FIT = null;
    var pts = calibPoints();
    if (pts.length < 2) return;
    var zs = pts.map(function (p) { return toLocal(p.lat, p.lon); }), ws = pts.map(function (p) { return p.map; });
    var f = (pts.length >= 4 && fitAffine(zs, ws)) || fitSimilarity(zs, ws);
    if (!f) return;
    f.mpu = 1 / Math.sqrt(Math.abs(f.m[0] * f.m[4] - f.m[1] * f.m[3]));
    f.res = {}; f.err = 0; f.max = 0; f.worst = null; f.n = pts.length;
    pts.forEach(function (p, i) {
      var m = applyFit(f, zs[i]), r = Math.hypot(m[0] - ws[i][0], m[1] - ws[i][1]) * f.mpu;
      f.res[p.id] = r; f.err += r / pts.length;
      if (r > f.max) { f.max = r; f.worst = p.id; }
    });
    FIT = f;
  }
  function geoToMap(lat, lon) { return FIT ? applyFit(FIT, toLocal(lat, lon)) : null; }
  function mpu() { return FIT ? FIT.mpu : (GEO.metresPerUnit || 0.17); }
  function insideCampus(pt) {
    var b = C.boundary;
    return pt[0] >= b.x - 90 && pt[0] <= b.x + b.w + 90 && pt[1] >= b.y - 90 && pt[1] <= b.y + b.h + 90;
  }
  fitGeo();

  /* ------------------------------------------------------------------ */
  /* Directions                                                          */
  /* ------------------------------------------------------------------ */
  function origins() {
    if (S.from === "none") return []; // the visitor turned walking routes off
    if (S.from === "me" && ME.map) return [{ pt: ME.map, label: "where you are", kind: "me" }];
    if (S.from === "spot" && S.spot) return [{ pt: S.spot, label: "your spot", kind: "spot" }];
    var hs = (C.hostels || []).filter(function (h) { return h.id === S.from; });
    if (hs.length) return [{ pt: hs[0].node, label: hs[0].name, kind: "hostel" }];
    var gs = /^g\d$/.test(S.from) ? C.gates.filter(function (g) { return g.id === S.from; }) : C.gates;
    return gs.map(function (g) { return { pt: g.at, label: g.name, kind: "gate", gate: g }; });
  }
  function routeFrom(o, dest) {
    if (GRAPH.nodes[GRAPH.key(o.pt)]) return shortest(o.pt, dest);
    var n = GRAPH.nearest(o.pt), r = n && shortest(n, dest);
    if (!r) return null;
    return { pts: [o.pt].concat(r.pts), len: r.len + Math.hypot(n[0] - o.pt[0], n[1] - o.pt[1]) };
  }
  function bestRoute(dests) {
    var best = null;
    origins().forEach(function (o) {
      dests.forEach(function (d) {
        var r = routeFrom(o, d);
        if (r && (!best || r.len < best.len)) { best = r; best.origin = o; }
      });
    });
    return best;
  }
  function routeTo(venue) {
    if (!venue || !venue.node || venue.unmapped) return null;
    var stepFree = !!(S.access && venue.access && venue.access.length);
    var r = bestRoute(stepFree ? venue.access : [venue.node]);
    if (r) r.stepFree = stepFree;
    return r;
  }
  function walkMin(len) { return Math.max(1, Math.round(len * mpu() / (GEO.walkMetresPerMinute || 65))); }
  function fromText(r) {
    if (!r) return "";
    if (r.origin.kind === "gate") return r.origin.label + (/^g\d$/.test(S.from) ? "" : ", the closest gate");
    return r.origin.label;
  }

  /* ------------------------------------------------------------------ */
  /* Map                                                                 */
  /* ------------------------------------------------------------------ */
  var svg = $("#mapSvg"), labelsEl = $("#mapLabels"), mapwrap = $("#mapwrap");
  var VB = C.viewBox; // [x, y, w, h]
  var view = { k: 1, tx: 0, ty: 0 };
  var meEls = {};
  var world, routeLayer, venueEls = {}, labelEls = {}, gateLabels = [], amenEls = [], scalables = [];
  // Markers keep a steady on-screen size while the map zooms (they grow a little, not 4x).
  function scalable(el, x, y, rot) { var o = { el: el, x: x, y: y, rot: rot || 0 }; el._sc = o; scalables.push(o); return el; }
  function updateScalables() {
    var ms = Math.pow(view.k, -0.62);
    for (var i = 0; i < scalables.length; i++) {
      var o = scalables[i];
      o.el.setAttribute("transform", "translate(" + o.x + " " + o.y + ") scale(" + ms.toFixed(4) + ")" + (o.rot ? " rotate(" + o.rot + ")" : ""));
    }
  }
  function frame() {
    world.setAttribute("transform", "translate(" + view.tx.toFixed(2) + " " + view.ty.toFixed(2) + ") scale(" + view.k.toFixed(4) + ")");
    updateScalables();
    placeLabels();
    drawScale();
  }
  // Scale bar: the longest round distance that fits in about 110 px at the current zoom (map units are metres).
  var SCALE_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  function drawScale() {
    var el = document.getElementById("scale2d"); if (!el) return;
    var pxPerM = metrics.s * view.k * (C.geo && C.geo.metresPerUnit ? 1 / C.geo.metresPerUnit : 1), m = SCALE_STEPS[0];
    for (var i = 0; i < SCALE_STEPS.length; i++) if (SCALE_STEPS[i] * pxPerM <= 110) m = SCALE_STEPS[i];
    el.firstChild.style.width = Math.round(m * pxPerM) + "px";
    el.lastChild.textContent = m >= 1000 ? (m / 1000) + " km" : m + " m";
    el.style.bottom = (12 + (typeof mapInsetBottom === "function" ? mapInsetBottom() : 0)) + "px";
  }

  function sv(tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }
  function polyD(pts, close) { return "M" + pts.map(function (p) { return p[0] + " " + p[1]; }).join("L") + (close ? "Z" : ""); }
  function bbox(pts) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return [x0, y0, x1, y1];
  }

  function buildMap() {
    svg.setAttribute("viewBox", VB.join(" "));
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    var defs = sv("defs", null, svg);
    var sym = sv("symbol", { id: "sym-access", viewBox: "-17 -17 34 34" }, defs);
    sv("circle", { class: "m-access-bg", r: 15.5 }, sym);
    sv("circle", { class: "m-access-head", cx: 1.5, cy: -8.5, r: 2.6 }, sym);
    sv("path", { class: "m-access-fg", d: "M0 -4.5v8h7.5l3.6 7.5M-4.6 -0.2a7.8 7.8 0 1 0 10.6 10" }, sym);

    world = sv("g", { id: "world" }, svg);
    var b = C.boundary;

    sv("rect", { class: "m-outside", x: VB[0] - 2000, y: VB[1] - 2000, width: VB[2] + 4000, height: VB[3] + 4000 }, world);
    if (C.campus) {
      sv("path", { class: "m-ground m-campus", d: polyD(C.campus, true) }, world);
      (C.campusExtra || []).forEach(function (pts) { sv("path", { class: "m-ground m-campus", d: polyD(pts, true) }, world); });
      // Static layers are drawn as one path each (not hundreds), so pan, zoom and repaints stay cheap on phones.
      sv("path", { class: "m-green", d: (C.grounds || []).map(function (pts) { return polyD(pts, true); }).join("") }, world);
      var byW = {};
      (C.roads || []).forEach(function (r) { var w = Math.max(5, Math.min(12, Math.round(r.w || 8))); (byW[w] = byW[w] || []).push(polyD(r.pts)); });
      Object.keys(byW).forEach(function (w) { sv("path", { class: "m-road", d: byW[w].join(""), "stroke-width": w }, world); });
    }
    if (C.labels && C.labels.sea) sv("rect", { class: "m-sea", x: VB[0] - 2000, y: VB[1] - 2000, width: VB[2] + 4000, height: 2000 + (b.y - VB[1]) }, world);
    for (var wi = 0; C.labels && C.labels.sea && wi < 3; wi++) {
      var y = -30 + wi * 26, d = "M" + (VB[0] - 40) + " " + y;
      for (var x = VB[0] - 40; x < VB[0] + VB[2] + 40; x += 60) d += " q15 -9 30 0 t30 0";
      sv("path", { class: "m-wave", d: d, opacity: 0.55 - wi * 0.12 }, world);
    }
    if (!C.campus) sv("rect", { class: "m-ground", x: b.x, y: b.y, width: b.w, height: b.h, rx: b.r }, world);

    C.parking.forEach(function (p) { sv("rect", { class: "m-parking", x: p[0], y: p[1], width: p[2], height: p[3], rx: 4 }, world); });
    sv("path", { class: "m-building", d: C.buildings.map(function (pts) { return polyD(pts, true); }).join("") }, world);
    sv("path", { class: "m-path", d: C.paths.filter(function (p) { return !p.hidden; }).map(function (p) { return polyD(p.pts); }).join("") }, world);

    if (C.labels && C.labels.title) {
      var tt = sv("text", { class: "m-title", x: C.labels.title.at[0], y: C.labels.title.at[1] }, world);
      tt.textContent = C.labels.title.text;
    }

    var hg = sv("g", { id: "hostels" }, world);
    (C.hostels || []).forEach(function (h) {
      var g = scalable(sv("g", { class: "m-hostel" }, hg), h.at[0], h.at[1]);
      var tx = sv("text", { "text-anchor": "middle", y: 5 }, g); tx.textContent = h.short;
    });
    var vg = sv("g", { id: "venues" }, world);
    C.venues.forEach(function (v) {
      if (v.unmapped) return;
      var g = sv("g", { class: "venue", "data-id": v.id, "data-type": v.type, tabindex: 0, role: "button", "aria-label": v.name }, vg);
      sv("path", { class: "v-shape", d: polyD(v.shape, true) }, g);
      sv("path", { class: "v-ring", d: polyD(v.shape, true) }, g);
      venueEls[v.id] = g;
    });

    var eg = sv("g", { id: "entries" }, world);
    C.venues.forEach(function (v) {
      (v.entries || []).forEach(function (e) {
        scalable(sv("path", { class: "m-entry", "data-venue": v.id, d: "M-34 -7H-15V-14L0 0-15 14V7H-34Z" }, eg), e.at[0], e.at[1], e.dir);
      });
    });

    var ag = sv("g", { class: "layer-access" + (S.access ? "" : " off"), id: "layerAccessG" }, world);
    C.venues.forEach(function (v) {
      (v.access || []).forEach(function (a) {
        var g = scalable(sv("g", null, ag), a[0], a[1]);
        sv("use", { href: "#sym-access", x: -17, y: -17, width: 34, height: 34 }, g);
      });
    });

    var mg = sv("g", { class: "layer-amenities" + (S.amen ? "" : " off"), id: "layerAmenG" }, world);
    Object.keys(C.amenities).forEach(function (n) {
      C.amenities[n].at.forEach(function (p) {
        var g = scalable(sv("g", { class: "m-amenity", "data-n": n }, mg), p[0], p[1]);
        var t = sv("title", null, g); t.textContent = n + ". " + C.amenities[n].name;
        sv("circle", { r: 15 }, g);
        var tx = sv("text", { y: 1 }, g); tx.textContent = n;
        amenEls.push(g);
      });
    });

    var gg = sv("g", { id: "gates" }, world);
    C.gates.forEach(function (g) {
      var t = scalable(sv("g", null, gg), g.at[0], g.at[1], g.side === "right" ? 90 : 0);
      sv("rect", { class: "m-gate", x: -26, y: -15, width: 52, height: 30, rx: 8 }, t);
      [-12, 0, 12].forEach(function (x) { sv("line", { class: "m-gate-bar", x1: x, y1: -8, x2: x, y2: 8 }, t); });
    });

    if (C.campus) sv("path", { class: "m-wall", d: polyD(C.campus, true) }, world);
    else sv("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: b.r, class: "m-wall" }, world);
    (C.campusExtra || []).forEach(function (pts) { sv("path", { class: "m-wall", d: polyD(pts, true) }, world); });

    if (C.labels && C.labels.sea) {
      var st = sv("text", { class: "m-sea-label", x: C.labels.sea.at[0], y: C.labels.sea.at[1], "text-anchor": "middle" }, world);
      st.textContent = C.labels.sea.text;
    }
    if (C.labels && C.labels.side) {
      var sd = sv("text", { class: "m-edge-label", "text-anchor": "middle", transform: "translate(" + C.labels.side.at[0] + " " + C.labels.side.at[1] + ") rotate(90)" }, world);
      sd.textContent = C.labels.side.text;
    }

    routeLayer = sv("g", { id: "route" }, world);

    var meLayer = sv("g", { id: "me" }, world);
    meEls.acc = sv("circle", { class: "me-acc", r: 0, cx: 0, cy: 0 }, meLayer);
    meEls.dot = scalable(sv("g", { class: "me-dot" }, meLayer), 0, 0);
    sv("circle", { class: "me-halo", r: 24 }, meEls.dot);
    sv("circle", { class: "me-core", r: 12 }, meEls.dot);
    meEls.spot = scalable(sv("g", { class: "spot-pin" }, meLayer), 0, 0);
    sv("path", { class: "spot-body", d: "M0 0C-4-9-15-15-15-27a15 15 0 0 1 30 0C15-15 4-9 0 0Z" }, meEls.spot);
    sv("circle", { class: "spot-eye", cy: -27, r: 6 }, meEls.spot);
    meEls.dot.style.display = "none"; meEls.spot.style.display = "none"; meEls.acc.style.display = "none";
    meEls.setup = sv("g", { id: "setupLayer" }, world);
    meEls.target = scalable(sv("g", { class: "setup-target" }, world), 0, 0);
    sv("circle", { class: "st-pulse", r: 30 }, meEls.target);
    sv("circle", { class: "st-ring", r: 18 }, meEls.target);
    sv("circle", { class: "st-core", r: 5 }, meEls.target);
    meEls.target.style.display = "none";

    // HTML labels
    C.venues.forEach(function (v) {
      if (v.unmapped) return;
      var el = document.createElement("div");
      el.className = "mlabel";
      el.setAttribute("data-id", v.id);
      el.setAttribute("data-type", v.type);
      el.innerHTML = '<span class="n"></span><span class="st" hidden></span>';
      el.addEventListener("click", function () { selectVenue(v.id, true); });
      labelsEl.appendChild(el);
      labelEls[v.id] = { el: el, n: el.firstChild, st: el.lastChild, v: v };
      el.insertAdjacentHTML("afterbegin", '<span class="spk" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'); // glitter while a show is on
    });
    C.gates.forEach(function (g) {
      var el = document.createElement("div");
      el.className = "mlabel gate";
      el.innerHTML = '<span class="n">' + esc(g.name) + "</span>";
      labelsEl.appendChild(el);
      var off = g.side === "right" ? [0, 52] : g.side === "bottom" ? [0, 36] : [0, 34];
      gateLabels.push({ el: el, at: [g.at[0] + off[0], g.at[1] + off[1]] });
    });
  }

  // Coordinate transforms
  var metrics = { w: 1, h: 1, s: 1, ox: 0, oy: 0 };
  function measure() {
    var r = svg.getBoundingClientRect();
    metrics.w = r.width || 1; metrics.h = r.height || 1;
    metrics.s = Math.min(metrics.w / VB[2], metrics.h / VB[3]);
    metrics.ox = (metrics.w - VB[2] * metrics.s) / 2;
    metrics.oy = (metrics.h - VB[3] * metrics.s) / 2;
    metrics.left = r.left; metrics.top = r.top;
  }
  function toScreen(wx, wy) {
    return [metrics.ox + (view.k * wx + view.tx - VB[0]) * metrics.s, metrics.oy + (view.k * wy + view.ty - VB[1]) * metrics.s];
  }
  function toUser(px, py) { return [VB[0] + (px - metrics.ox) / metrics.s, VB[1] + (py - metrics.oy) / metrics.s]; }
  var KMIN = 1, KMAX = 4.5;
  function clampView(v) {
    v.k = clamp(v.k, KMIN, KMAX);
    // How much of the pane lies outside the viewBox (letterboxing), in user units; allow panning into it when zoomed.
    var exX = Math.max(0, (metrics.w / metrics.s - VB[2]) / 2), exY = Math.max(0, (metrics.h / metrics.s - VB[3]) / 2) + (typeof mapInsetBottom === "function" ? mapInsetBottom() / metrics.s : 0);
    var x0 = VB[0], x1 = VB[0] + VB[2], y0 = VB[1], y1 = VB[1] + VB[3];
    var loX = x1 + exX - v.k * x1, hiX = x0 - exX - v.k * x0;
    var loY = y1 + exY - v.k * y1, hiY = y0 - exY - v.k * y0;
    // When the map is smaller than the pane, let it sit anywhere inside (fitBox decides); otherwise keep it covering the pane.
    v.tx = loX > hiX ? clamp(v.tx, hiX, loX) : clamp(v.tx, loX, hiX);
    v.ty = loY > hiY ? clamp(v.ty, hiY, loY) : clamp(v.ty, loY, hiY);
    return v;
  }
  var viewQueued = false;
  function applyView() {
    if (viewQueued) return;
    viewQueued = true;
    requestAnimationFrame(function () {
      viewQueued = false;
      frame();
    });
  }
  function zoomAt(px, py, f) {
    var u = toUser(px, py), wx = (u[0] - view.tx) / view.k, wy = (u[1] - view.ty) / view.k;
    var k = clamp(view.k * f, KMIN, KMAX);
    view.k = k; view.tx = u[0] - k * wx; view.ty = u[1] - k * wy;
    clampView(view); applyView();
  }
  var anim = null;
  function animateTo(target, ms) {
    if (anim) cancelAnimationFrame(anim.raf);
    clampView(target);
    if (reduceMotion || !ms) { view.k = target.k; view.tx = target.tx; view.ty = target.ty; applyView(); return; }
    var from = { k: view.k, tx: view.tx, ty: view.ty }, t0 = performance.now();
    anim = {};
    (function step(t) {
      var p = Math.min(1, (t - t0) / ms), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      view.k = from.k + (target.k - from.k) * e;
      view.tx = from.tx + (target.tx - from.tx) * e;
      view.ty = from.ty + (target.ty - from.ty) * e;
      frame();
      if (p < 1) anim.raf = requestAnimationFrame(step); else anim = null;
    })(t0);
  }
  function fitBox(bb, opts) {
    opts = opts || {};
    measure();
    var padX = opts.pad || 0.18, padY = opts.pad || 0.18;
    var mn = opts.min || 160, bw = Math.max(bb[2] - bb[0], mn), bh = Math.max(bb[3] - bb[1], mn);
    var inset = opts.noInset ? 0 : (typeof mapInsetBottom === "function" ? mapInsetBottom() : 0), vh = Math.max(120, metrics.h - inset);
    var k = Math.min(metrics.w * (1 - padX) / (bw * metrics.s), vh * (1 - padY) / (bh * metrics.s));
    k = clamp(k, opts.minK || KMIN, opts.maxK || 2.6);
    var cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    var uc = toUser(metrics.w / 2, vh / 2);
    animateTo({ k: k, tx: uc[0] - k * cx, ty: uc[1] - k * cy }, opts.instant ? 0 : 520);
  }
  function home(instant) {
    if (C.home) { fitBox(C.home, { pad: 0.03, instant: instant, maxK: 3, minK: 1 }); return; }
    if (typeof isPhone === "function" && isPhone()) { fitBox([60, 40, 1200, 1105], { pad: 0.04, instant: instant, maxK: 1.6, minK: 1 }); return; }
    fitBox([C.boundary.x, C.boundary.y - 30, C.boundary.x + C.boundary.w + 60, C.boundary.y + C.boundary.h], { pad: 0.02, instant: instant, maxK: 1 });
  }

  // Labels: positioned in screen pixels so text stays crisp and readable at any zoom; overlaps are hidden by priority.
  var PRIORITY = { live: 4, soon: 3, open: 2, idle: 1, none: 1 };
  function placeLabels() {
    var placed = [], scale = metrics.s * view.k, full = scale > 0.62;
    var items = Object.keys(labelEls).map(function (id) { return labelEls[id]; });
    items.forEach(function (L) {
      var p = toScreen(L.v.label[0], L.v.label[1]);
      L.x = p[0]; L.y = p[1];
      var name = full ? L.v.name : L.v.short;
      if (L.name !== name) { L.n.textContent = name; L.name = name; L.w = null; }
      L.el.style.transform = "translate(" + L.x.toFixed(1) + "px," + L.y.toFixed(1) + "px) translate(-50%,-50%)";
    });
    items.sort(function (a, b) { return (b.pri || 0) - (a.pri || 0); });
    items.forEach(function (L) {
      if (L.w == null || L.dirty) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; L.dirty = false; }
      // Try the venue's own spot first, then nudge below, above, right and left before giving up.
      var cands = [[0, 0], [0, L.h * 0.62 + 4], [0, -(L.h * 0.62 + 4)], [L.w / 2 + 18, 0], [-(L.w / 2 + 18), 0], [0, L.h + 10]];
      var chosen = null;
      for (var i = 0; i < cands.length; i++) {
        var x = L.x + cands[i][0], y = L.y + cands[i][1];
        var box = [x - L.w / 2 - 3, y - L.h / 2 - 2, x + L.w / 2 + 3, y + L.h / 2 + 2];
        if (box[0] < 2 || box[1] < 2 || box[2] > metrics.w - 2 || box[3] > metrics.h - 2) continue;
        var hit = placed.some(function (q) { return box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]; });
        if (!hit || (i === 0 && L.sel)) { chosen = { x: x, y: y, box: box }; break; }
      }
      if (!chosen && L.sel) {
        var cx = clamp(L.x, L.w / 2 + 6, metrics.w - L.w / 2 - 6), cy = clamp(L.y, L.h / 2 + 6, metrics.h - L.h / 2 - 6);
        chosen = { x: cx, y: cy, box: [cx - L.w / 2, cy - L.h / 2, cx + L.w / 2, cy + L.h / 2] };
      }
      L.el.classList.toggle("hidden", !chosen);
      if (chosen) {
        placed.push(chosen.box);
        L.el.style.transform = "translate(" + chosen.x.toFixed(1) + "px," + chosen.y.toFixed(1) + "px) translate(-50%,-50%)";
      }
    });
    gateLabels.forEach(function (G) {
      var p = toScreen(G.at[0], G.at[1]);
      G.el.style.transform = "translate(" + p[0].toFixed(1) + "px," + p[1].toFixed(1) + "px) translate(-50%,-50%)";
    });
  }

  function renderMapState() {
    var t = S.t, sel = S.selected ? D().byId[S.selected] : null, focusVenue = sel ? sel.venue : S.venue;
    C.venues.forEach(function (v) {
      if (v.unmapped) return;
      var st = venueStatus(v.id, t), g = venueEls[v.id], L = labelEls[v.id];
      var vis = v.type === "hub" ? "open" : (st.state === "none" ? "idle" : st.state);
      g.setAttribute("data-state", vis);
      g.classList.toggle("is-selected", focusVenue === v.id);
      var label = v.name;
      var text = "", cls = "";
      if (st.state === "live") { text = st.session.title; cls = "live"; label += ", on now: " + st.session.title; }
      else if (st.state === "soon") { text = st.session.title.length > 22 ? relIn(st.session.s - t) : st.session.title + ", " + relIn(st.session.s - t); cls = "soon"; label += ", next " + fmt(st.session.s); }
      else if (st.state === "open") { text = "Next " + fmt(st.session.s); cls = "soon"; label += ", next " + fmt(st.session.s); }
      else if (st.state === "idle") { text = "Done for today"; cls = "done"; }
      g.setAttribute("aria-label", label);
      L.el.classList.toggle("live-now", st.state === "live");
      if (L.st.textContent !== text || L.cls !== cls) {
        L.st.textContent = text; L.st.className = "st " + cls; L.st.hidden = !text; L.cls = cls; L.dirty = true;
      }
      L.pri = (focusVenue === v.id ? 10 : 0) + (PRIORITY[st.state] || 1) + (v.type === "hub" ? -0.5 : 0);
      L.sel = focusVenue === v.id;
      L.el.classList.toggle("sel", L.sel);
    });
    $$(".m-entry", svg).forEach(function (e) { e.classList.toggle("dim", !!focusVenue && e.getAttribute("data-venue") !== focusVenue); });
    placeLabels();
    if (M3) M3.update();
  }

  var lastRoute = null, routeTarget = null;
  function drawRoute(venue, fly) { routeTarget = venue ? { venue: venue } : null; return paintRoute(fly); }
  function routeAmenity(n, fly) { routeTarget = { amenity: String(n) }; return paintRoute(fly); }
  function paintRoute(fly) {
    while (routeLayer.firstChild) routeLayer.removeChild(routeLayer.firstChild);
    scalables = scalables.filter(function (o) { return document.documentElement.contains(o.el) || o.el.ownerSVGElement; });
    scalables = scalables.filter(function (o) { var p = o.el.parentNode; return p && p !== routeLayer && (!p.parentNode || p.parentNode !== routeLayer); });
    lastRoute = null;
    if (!routeTarget) return null;
    var r, extra;
    if (routeTarget.venue) { r = routeTo(routeTarget.venue); extra = routeTarget.venue.shape; }
    else { var am = C.amenities[routeTarget.amenity]; r = am ? bestRoute(am.at) : null; extra = r ? [r.pts[r.pts.length - 1]] : []; }
    if (!r) return null;
    lastRoute = r;
    var d = polyD(r.pts);
    sv("path", { class: "route-casing", d: d }, routeLayer);
    sv("path", { class: "route-line" + (reduceMotion ? "" : " flow"), d: d }, routeLayer);
    var end = r.pts[r.pts.length - 1];
    if (r.origin.kind === "gate" || r.origin.kind === "hostel") sv("circle", { class: "route-start", r: 11 }, scalable(sv("g", null, routeLayer), r.pts[0][0], r.pts[0][1]));
    sv("circle", { class: "route-end", r: 10 }, scalable(sv("g", null, routeLayer), end[0], end[1]));
    updateScalables();
    if (M3) { M3.update(); if (fly && routeTarget.venue) M3.fly(routeTarget.venue.label); }
    if (fly) fitBox(bbox(r.pts.concat(extra)), { pad: 0.14, min: 520, maxK: 2 });
    return r;
  }
  function refreshRoute(fly) { if (routeTarget) paintRoute(fly); }

  /* Crowd caution: venues that are on now or start within 30 min, close to the route (within 70 m)
     or to the destination. Two or more of them together make a crowded stretch. */
  var CROWD_NEAR = 70, CROWD_SOON = 30;
  function busyVenues(t) {
    return C.venues.filter(function (v) {
      if (v.unmapped || !v.label) return false;
      var st = venueStatus(v.id, t);
      return st.state === "live" || (st.state === "soon" && st.session && st.session.s - t <= CROWD_SOON);
    }).map(function (v) { var st = venueStatus(v.id, t); return { v: v, st: st, live: st.state === "live" }; });
  }
  function crowdOnRoute(r, destId) {
    if (!r || !r.pts || r.pts.length < 2) return null;
    var near = busyVenues(S.t).filter(function (b) {
      for (var i = 0; i < r.pts.length; i++) if (Math.hypot(r.pts[i][0] - b.v.label[0], r.pts[i][1] - b.v.label[1]) <= CROWD_NEAR) return true;
      return b.v.id === destId;
    });
    if (!near.length) return null;
    var dest = near.filter(function (b) { return b.v.id === destId; })[0];
    if (near.length === 1 && !(dest && dest.live)) return null; // one quiet "soon" spot is not a crowd
    var names = near.map(function (b) { return b.v.short || b.v.name; });
    var list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
    var text = near.length > 1
      ? "Crowded stretch: " + list + " have shows on or starting soon along this route. Expect crowds and allow about " + Math.min(15, 5 * near.length) + " extra minutes."
      : list + " has a show on now, so expect a crowd at the entrance. Allow about 5 extra minutes.";
    return { venues: near.map(function (b) { return { id: b.v.id, at: b.v.label, live: b.live }; }), text: text };
  }
  function walk3d() {
    var r = lastRoute; if (!r) return;
    revealMap();
    var go = function () { if (M3 && M3.walk) M3.walk(r.pts); else setTimeout(go, 250); };
    if (!mapwrap.classList.contains("is-3d")) set3d(true);
    go();
  }

  // Pointer interaction: pan, pinch, wheel, tap
  var pointers = {}, gesture = null;
  function pcount() { return Object.keys(pointers).length; }
  function rel(e) { return [e.clientX - metrics.left, e.clientY - metrics.top]; }
  function bindMapInput() {
    svg.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button > 0) return;
      measure();
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
      pointers[e.pointerId] = rel(e);
      if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
      if (pcount() === 1) {
        var vt = e.target.closest ? e.target.closest(".venue") : null;
        gesture = { type: "pan", start: rel(e), tx: view.tx, ty: view.ty, moved: false, venue: vt && vt.getAttribute("data-id") };
      } else if (pcount() === 2) {
        var ps = Object.keys(pointers).map(function (k) { return pointers[k]; });
        var mid = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2];
        var u = toUser(mid[0], mid[1]);
        gesture = { type: "pinch", d0: Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]) || 1, k0: view.k, w: [(u[0] - view.tx) / view.k, (u[1] - view.ty) / view.k], moved: true };
      }
    });
    svg.addEventListener("pointermove", function (e) {
      if (!pointers[e.pointerId] || !gesture) return;
      pointers[e.pointerId] = rel(e);
      if (gesture.type === "pan") {
        var p = pointers[e.pointerId], dx = p[0] - gesture.start[0], dy = p[1] - gesture.start[1];
        if (!gesture.moved && Math.hypot(dx, dy) > 6) { gesture.moved = true; svg.classList.add("dragging"); }
        if (gesture.moved) {
          view.tx = gesture.tx + dx / metrics.s; view.ty = gesture.ty + dy / metrics.s;
          clampView(view); applyView();
        }
      } else if (gesture.type === "pinch" && pcount() >= 2) {
        var ps = Object.keys(pointers).map(function (k) { return pointers[k]; });
        var mid = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2];
        var d = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]);
        var k = clamp(gesture.k0 * d / gesture.d0, KMIN, KMAX), u = toUser(mid[0], mid[1]);
        view.k = k; view.tx = u[0] - k * gesture.w[0]; view.ty = u[1] - k * gesture.w[1];
        clampView(view); applyView();
      }
    });
    function end(e) {
      if (!pointers[e.pointerId]) return;
      delete pointers[e.pointerId];
      svg.classList.remove("dragging");
      if (gesture && gesture.type === "pan" && !gesture.moved && e.type === "pointerup") {
        if (SETUP.picking) {
          var sp = rel(e), su = toUser(sp[0], sp[1]);
          setupPick([Math.round((su[0] - view.tx) / view.k), Math.round((su[1] - view.ty) / view.k)]);
        } else if (S.picking) {
          var pp = rel(e), u = toUser(pp[0], pp[1]);
          setSpot([Math.round((u[0] - view.tx) / view.k), Math.round((u[1] - view.ty) / view.k)]);
        } else if (gesture.venue) selectVenue(gesture.venue, true);
      }
      if (pcount() === 1) {
        var id = Object.keys(pointers)[0];
        gesture = { type: "pan", start: pointers[id], tx: view.tx, ty: view.ty, moved: true };
      } else if (!pcount()) gesture = null;
    }
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", end);
    svg.addEventListener("wheel", function (e) {
      e.preventDefault(); measure();
      var dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      var p = rel(e);
      zoomAt(p[0], p[1], Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)));
    }, { passive: false });
    svg.addEventListener("dblclick", function (e) { measure(); var p = rel(e); zoomAt(p[0], p[1], 1.7); });
    svg.addEventListener("keydown", function (e) {
      var g = e.target.closest && e.target.closest(".venue");
      if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); selectVenue(g.getAttribute("data-id"), true); }
    });
    $("#zoomIn").addEventListener("click", function () { measure(); zoomAt(metrics.w / 2, metrics.h / 2, 1.5); });
    $("#zoomOut").addEventListener("click", function () { measure(); zoomAt(metrics.w / 2, metrics.h / 2, 1 / 1.5); });
    $("#zoomReset").addEventListener("click", function () { home(false); });
    $("#view3d").addEventListener("click", function () { var on = !mapwrap.classList.contains("is-3d"); store("mi-3d", on ? "1" : "0"); set3d(on, true); });
    // 3D is the default view (Somdeep, 23 Dec); the flat map stays one tap away and is remembered.
    // Without WebGL the app stays on the flat map.
    (function () {
      var gl = false; try { var cv = document.createElement("canvas"); gl = !!(cv.getContext("webgl2") || cv.getContext("webgl")); } catch (e) {}
      if (gl && store("mi-3d") !== "0" && !SETUP.on) setTimeout(function () { set3d(true); }, 0);
    })();
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); clampView(view); applyView(); }).observe(svg);
    else window.addEventListener("resize", function () { measure(); applyView(); });
  }

  /* ------------------------------------------------------------------ */
  /* Live location and "my spot" (UI)                                    */
  /* ------------------------------------------------------------------ */
  function startLocate() {
    if (!navigator.geolocation) { ME.on = false; ME.msg = "This browser can't share its location. Tap Set my spot instead."; renderGeo(); return; }
    ME.on = true; ME.pending = true; ME.msg = "";
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); }
    try {
      ME.watch = navigator.geolocation.watchPosition(onPos, onPosErr, { enableHighAccuracy: true, maximumAge: SETUP.on ? 0 : 10000, timeout: 25000 });
    } catch (e) { onPosErr({ code: 0 }); }
  }
  function goToMe() {
    ME.wantGo = false;
    if (!ME.map) { renderGeo(); return; } // off campus or no exact spot: the chip already says why
    fitBox([ME.map[0] - 160, ME.map[1] - 160, ME.map[0] + 160, ME.map[1] + 160], { pad: 0.05, maxK: 3 });
    if (M3) M3.fly(ME.map);
  }
  function stopLocate(silent) {
    if (ME.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(ME.watch);
    ME = { on: false, watch: null, pending: false, fix: null, map: null, onCampus: false, msg: "" };
    if (S.from === "me") S.from = store("mi-from") === "me" ? "g2" : (store("mi-from") || "g2");
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); } refreshRoute(false);
    if (!silent) render(true);
  }
  var lastGeoRender = null;
  function onPos(p) {
    var c = p.coords;
    ME.pending = false;
    ME.fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy || 50, t: Date.now() };
    if (SETUP.cap && !p.synthetic && ME.fix.acc <= 30) SETUP.cap.samples.push({ lat: ME.fix.lat, lon: ME.fix.lon, acc: ME.fix.acc });
    if (SETUP.on) updateSetupLive();
    var m = geoToMap(c.latitude, c.longitude);
    if (m) ME.onCampus = insideCampus(m); // calibrated: use the real campus outline
    else ME.onCampus = metresBetween([c.latitude, c.longitude], GEO.centre || [c.latitude, c.longitude]) <= (GEO.campusRadius || 230);
    ME.map = m && ME.onCampus ? [Math.round(m[0]), Math.round(m[1])] : null;
    if (ME.map && S.from !== "spot" && S.from !== "none" && !ME.autoFrom) {
      S.from = "me"; ME.autoFrom = true;
      // First fix on campus: show the visitor where they are.
      if (!routeTarget) fitBox([ME.map[0] - 220, ME.map[1] - 220, ME.map[0] + 220, ME.map[1] + 220], { pad: 0.05, maxK: 2.4 });
    }
    ME.msg = "";
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); }
    var moved = !lastGeoRender || !ME.map || Math.hypot(ME.map[0] - lastGeoRender[0], ME.map[1] - lastGeoRender[1]) > 12;
    if (moved) { lastGeoRender = ME.map; if (S.from === "me") refreshRoute(false); render(true); }
    if (M3) M3.update();
    if (ME.wantGo) goToMe();
  }
  function onPosErr(e) {
    ME.pending = false;
    if (e && e.code === 1) { ME.on = false; ME.msg = ME.auto ? "" : "Location access is off for this site. Tap Set my spot to start routes from where you are."; if (ME.auto) store("mi-geo", "0"); }
    else if (e && e.code === 3) ME.msg = "Still looking for GPS. Indoors it can take a while.";
    else ME.msg = "Your location isn't available right now. Tap Set my spot instead.";
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); }
  }
  function setSpot(pt) {
    var b = C.boundary;
    pt = [clamp(pt[0], b.x + 10, b.x + b.w - 10), clamp(pt[1], b.y + 10, b.y + b.h - 10)];
    S.spot = pt; S.from = "spot"; S.picking = false;
    store("mi-spot", JSON.stringify(pt)); store("mi-from", "spot");
    mapwrap.classList.remove("picking");
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); } refreshRoute(!!routeTarget); render(true);
    toast("Routes now start from your spot");
  }
  function clearSpot() {
    S.spot = null; store("mi-spot", null);
    if (S.from === "spot") { S.from = ME.map ? "me" : "g2"; store("mi-from", S.from); }
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); } refreshRoute(false); render(true);
  }
  /* 3D view (MapLibre, loaded on first use; see assets/js/map3d.js) */
  var M3 = null, M3loading = false;
  function loadOnce(tag, attrs) {
    return new Promise(function (ok, no) {
      var el = document.createElement(tag); Object.keys(attrs).forEach(function (k) { el[k] = attrs[k]; });
      el.onload = ok; el.onerror = no; document.head.appendChild(el);
    });
  }
  function m3status(id) {
    var st = venueStatus(id, S.t), t = S.t, text = "", cls = "";
    if (st.state === "live") { text = st.session.title; cls = "live"; }
    else if (st.state === "soon") { text = st.session.title.length > 22 ? relIn(st.session.s - t) : st.session.title + ", " + relIn(st.session.s - t); cls = "soon"; }
    else if (st.state === "open") { text = "Next " + fmt(st.session.s); cls = "soon"; }
    else { text = "Done for today"; cls = "done"; }
    return { state: st.state, text: text, cls: cls };
  }
  // The 2D and 3D views share one place: centre (map metres) and the width shown (metres).
  function view2d() {
    measure();
    var inset = typeof mapInsetBottom === "function" ? mapInsetBottom() : 0, vh = Math.max(120, metrics.h - inset);
    var uc = toUser(metrics.w / 2, vh / 2);
    return { c: [(uc[0] - view.tx) / view.k, (uc[1] - view.ty) / view.k], span: metrics.w / (metrics.s * view.k) };
  }
  function setView2d(v) {
    measure();
    var inset = typeof mapInsetBottom === "function" ? mapInsetBottom() : 0, vh = Math.max(120, metrics.h - inset);
    var k = clamp(metrics.w / (metrics.s * v.span), KMIN, KMAX), uc = toUser(metrics.w / 2, vh / 2);
    animateTo({ k: k, tx: uc[0] - k * v.c[0], ty: uc[1] - k * v.c[1] }, 0);
  }
  function set3d(on, byUser) {
    on = !!on;
    var was3d = mapwrap.classList.contains("is-3d"), from3d = was3d && !on && M3 && M3.view ? M3.view() : null, from2d = !was3d && on ? view2d() : null;
    $("#view3d").setAttribute("aria-pressed", String(on));
    $("#view3d").textContent = on ? "2D" : "3D";
    mapwrap.classList.toggle("is-3d", on);
    // once the 3D map exists it is only made invisible, so coming back needs no resize or redraw of the whole canvas
    if (M3) { $("#map3d").hidden = false; $("#map3d").classList.toggle("off", !on); } else $("#map3d").hidden = !on;
    if (!on) { if (from3d) setView2d(from3d); return; }
    if (M3) { M3.resize(); M3.update(); if (from2d && M3.setView) M3.setView(from2d); return; }
    if (M3loading) return;
    M3loading = true;
    Promise.all([
      loadOnce("link", { rel: "stylesheet", href: "vendor/maplibre/maplibre-gl.css" }),
      loadOnce("script", { src: "vendor/maplibre/maplibre-gl-csp.js" }),
      loadOnce("script", { src: "vendor/pmtiles/pmtiles.js" }),
      loadOnce("script", { src: "basemap/paper-layers.js?v=" + VERSION })
    ]).then(function () { return loadOnce("script", { src: "assets/js/map3d.js?v=" + VERSION }); }).then(function () {
      M3 = window.MoodIndigo3D({
        C: C, base: "",
        inset: function () { return (typeof mapInsetBottom === "function" ? mapInsetBottom() : 0) + (isPhone() ? 70 : 0); },
        status: m3status,
        selected: function () { var sel = S.selected ? D().byId[S.selected] : null; return sel ? sel.venue : S.venue; },
        route: function () { return lastRoute; },
        theme: effectiveTheme,
        crowd: function () { var sel = S.selected ? D().byId[S.selected] : null; var vid = sel ? sel.venue : (routeTarget && routeTarget.venue ? routeTarget.venue.id : null); return lastRoute ? crowdOnRoute(lastRoute, vid) : null; },
        me: function () { return ME.on && ME.map ? ME.map : null; },
        focus: function () { var v = S.venue && VENUES[S.venue]; return v ? v.label : ((ME.on && ME.map) || null); },
        openVenue: function (id) { if (S.venue !== id || S.selected) selectVenue(id, true); }
      });
      try { M3.open("map3d"); if (from2d && byUser) M3.setView(from2d); } catch (e) { M3 = null; toast("3D doesn't work on this device. Showing the flat map."); set3d(false); }
    }).catch(function () { toast("Couldn't load the 3D map. Showing the flat map."); set3d(false); }).then(function () { M3loading = false; });
  }

  function renderGeo() {
    // marker layer
    var showDot = !!(ME.on && ME.map);
    meEls.dot.style.display = showDot ? "" : "none";
    meEls.acc.style.display = showDot ? "" : "none";
    if (showDot) {
      meEls.dot._sc.x = ME.map[0]; meEls.dot._sc.y = ME.map[1];
      meEls.acc.setAttribute("cx", ME.map[0]); meEls.acc.setAttribute("cy", ME.map[1]);
      meEls.acc.setAttribute("r", Math.min(400, ME.fix.acc / mpu()));
    }
    meEls.spot.style.display = S.spot ? "" : "none";
    if (S.spot) { meEls.spot._sc.x = S.spot[0]; meEls.spot._sc.y = S.spot[1]; }
    meEls.spot.classList.toggle("active", S.from === "spot");
    updateScalables();
    // buttons
    var lb = $("#locateBtn");
    lb.setAttribute("aria-pressed", String(ME.on));
    lb.classList.toggle("busy", ME.pending);
    $("#spotBtn").setAttribute("aria-pressed", String(S.picking));
    // the "from" picker
    var nar = narrowShelf();
    var sel = $("#fromSel"), opts = [].concat(C.gates.map(function (g) { return [g.id, nar ? g.name : "From " + g.name]; })).concat((C.hostels || []).map(function (h) { var nm = h.name + (h.nick ? " (" + h.nick + ")" : ""); return [h.id, nar ? nm : "From " + nm]; }));
    if (ME.map) opts.unshift(["me", nar ? "Where I am" : "From where I am"]);
    opts.push(["none", nar ? "No route" : "Don't show a route"]);
    var html = opts.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + "</option>"; }).join("");
    if (sel.innerHTML !== html) sel.innerHTML = html;
    if (S.from === "me" && !ME.map) { /* fall back silently */ sel.value = "g2"; } else sel.value = S.from;
    // status chip
    var chip = $("#geoChip"), txt = "", acts = "", here = null;
    if (S.picking) { txt = "Tap the map where you are standing."; acts = '<button type="button" data-geo="cancel">Cancel</button>'; }
    else if (ME.pending) txt = "Finding your location…";
    else if (ME.msg) { txt = ME.msg; acts = '<button type="button" data-geo="pick">Set my spot</button><button type="button" class="x" data-geo="dismiss" aria-label="Dismiss">' + icon("close") + "</button>"; }
    else if (ME.on && ME.fix && !ME.onCampus) { txt = "You don't seem to be at IIT Bombay right now. Routes start from " + (C.gateNote || "the closest gate") + "."; acts = '<button type="button" class="x" data-geo="stop" aria-label="Stop using location">' + icon("close") + "</button>"; }
    else if (ME.on && ME.fix && !ME.map) { txt = "You're at IIT Bombay. Your exact spot isn't available yet, so tap Set my spot to route from where you are."; acts = '<button type="button" data-geo="pick">Set my spot</button><button type="button" class="x" data-geo="stop" aria-label="Stop using location">' + icon("close") + "</button>"; }
    else if (ME.on && ME.map && (here = hereNow()) && here.txt) {
      txt = here.txt;
      acts = '<button type="button" data-geo="here" data-v="' + esc(here.v.id) + '">Show</button><button type="button" class="x" data-geo="stop" aria-label="Stop using location">' + icon("close") + "</button>";
    }
    else if (ME.on && ME.map) {
      var acc = Math.round(ME.fix.acc);
      txt = acc > 35 ? "GPS is weak here (about ±" + acc + " m). If the blue dot looks wrong, tap Set my spot." : "Showing where you are, to within about " + acc + " m.";
      acts = (acc > 35 ? '<button type="button" data-geo="pick">Set my spot</button>' : "") + '<button type="button" class="x" data-geo="stop" aria-label="Stop using location">' + icon("close") + "</button>";
    }
    chip.hidden = !txt;
    if (txt) chip.innerHTML = '<span class="g-ic">' + icon(S.picking ? "spot" : "locate") + "</span><span class=\"g-tx\">" + esc(txt) + "</span>" + acts;
  }

  /* ------------------------------------------------------------------ */
  /* Reminders                                                           */
  /* ------------------------------------------------------------------ */
  var REM = { on: store("mi-remind") === "1", lead: +(store("mi-lead") || 10) };
  function firedKey() { return "mi-fired-" + D().date; }
  function firedMap() { try { return JSON.parse(store(firedKey()) || "{}") || {}; } catch (e) { return {}; } }
  function travelFor(s) {
    var r = routeTo(s.v), mins = r ? walkMin(r.len) : 3;
    return { mins: mins, text: "about " + mins + " min walk from " + (r ? fromText(r) : "the gate") };
  }
  function remindAt(s) {
    var t = travelFor(s);
    return { at: s.s - P.arriveBeforeMinutes - t.mins - REM.lead, travel: t };
  }
  function notifPermission() { return "Notification" in window ? Notification.permission : "unsupported"; }
  function setReminders(on) {
    REM.on = on; store("mi-remind", on ? "1" : "0");
    if (on && notifPermission() === "default") {
      try {
        var pr = Notification.requestPermission(function () { render(true); });
        if (pr && pr.then) pr.then(function () { render(true); });
      } catch (e) {}
    }
    toast(on ? "Reminders on" : "Reminders off");
    render(true);
  }
  function reminderText(s, r) {
    return {
      title: "Head to " + s.v.short + " now",
      body: s.title + " starts at " + fmt(s.s) + ". Arrive by " + fmt(s.s - P.arriveBeforeMinutes) + " to keep your seat; it's " + r.travel.text + "."
    };
  }
  function fireReminder(s, r, test) {
    var m = reminderText(s, r);
    if (test) m.title = "Test: " + m.title;
    var shown = false;
    if (notifPermission() === "granted") {
      var opts = { body: m.body, tag: "mi-" + s.id, icon: "assets/icons/icon-192.png", badge: "assets/icons/icon-192.png", data: { id: s.id }, renotify: true };
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(m.title, opts); }).catch(function () { try { new Notification(m.title, opts); } catch (e) {} });
        } else new Notification(m.title, opts);
        shown = true;
      } catch (e) { shown = false; }
    }
    showBanner(m.title, m.body, s.id);
    if (navigator.vibrate) { try { navigator.vibrate([120, 60, 120]); } catch (e) {} }
    return shown;
  }
  function checkReminders() {
    if (!REM.on || !isFestivalDay()) return;
    var n = now().min, fired = firedMap(), changed = false;
    planList().forEach(function (s) {
      if (fired[s.id]) return;
      var r = remindAt(s);
      if (n >= r.at && n < s.s - 2) { fireReminder(s, r); fired[s.id] = Math.round(n); changed = true; }
    });
    if (changed) store(firedKey(), JSON.stringify(fired));
  }
  function showBanner(title, body, id) {
    var b = $("#remindBanner");
    $(".rb-t", b).textContent = title;
    $(".rb-b", b).textContent = body;
    b.setAttribute("data-id", id);
    b.hidden = false;
    requestAnimationFrame(function () { b.classList.add("show"); });
  }
  function hideBanner() { var b = $("#remindBanner"); b.classList.remove("show"); setTimeout(function () { b.hidden = true; }, 220); }

  /* ------------------------------------------------------------------ */
  /* Phone bottom sheet: map behind, timeline and list in a sheet         */
  /* ------------------------------------------------------------------ */
  var SHEET = { state: "peek", y: 0 };
  function isPhone() { return narrowShelf(); }
  function sheetPositions() {
    var st = $("#stage"), h = st.clientHeight, sheet = $("#sheet");
    var low = $("#grabber").offsetHeight + $("#shelf").offsetHeight + 2;
    return { h: h, full: 10, peek: Math.round(h * 0.48), low: Math.max(10, sheet.offsetHeight - low + 10) };
  }
  function setSheet(state, instant) {
    if (!isPhone()) return;
    SHEET.state = state;
    var pos = sheetPositions(), y = pos[state];
    placeSheet(y, instant);
    $("#grabber").setAttribute("aria-label", state === "full" ? "Show the map" : "Show more of the list");
  }
  function placeSheet(y, instant) {
    var sheet = $("#sheet"), pos = sheetPositions();
    SHEET.y = y;
    sheet.classList.toggle("dragging", !!instant);
    sheet.style.setProperty("--sheet-y", y + "px");
    $("#stage").style.setProperty("--sheet-vis", Math.max(0, pos.h - y) + "px");
    if (!instant) setTimeout(function () { measure(); placeLabels(); }, 360); else placeLabels();
  }
  function mapInsetBottom() {
    if (!isPhone()) return 0;
    var pos = sheetPositions();
    return Math.max(0, pos.h - SHEET.y);
  }
  function bindSheet() {
    var drag = null, sheet = $("#sheet");
    function start(e) {
      if (!isPhone()) return;
      if (e.target.closest("select, button:not(#grabber), input, .track, label")) return;
      drag = { y0: e.clientY, s0: SHEET.y, t0: performance.now(), moved: false, id: e.pointerId, el: e.currentTarget };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {}
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dy = e.clientY - drag.y0;
      if (!drag.moved && Math.abs(dy) < 5) return;
      drag.moved = true;
      var pos = sheetPositions();
      placeSheet(clamp(drag.s0 + dy, pos.full, pos.low), true);
    }
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      sheet.classList.remove("dragging");
      var pos = sheetPositions();
      if (!d.moved) { setSheet(SHEET.state === "full" ? "peek" : SHEET.state === "peek" ? "full" : "peek"); return; }
      var v = (SHEET.y - d.s0) / Math.max(1, performance.now() - d.t0); // px per ms
      var target;
      if (v > 0.5) target = SHEET.y > pos.peek ? "low" : "peek";
      else if (v < -0.5) target = SHEET.y < pos.peek ? "full" : "peek";
      else target = ["full", "peek", "low"].sort(function (a, b) { return Math.abs(pos[a] - SHEET.y) - Math.abs(pos[b] - SHEET.y); })[0];
      setSheet(target);
    }
    [$("#grabber"), $(".shelf-head")].forEach(function (el) {
      el.addEventListener("pointerdown", start);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
    });
    $("#grabber").addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSheet(SHEET.state === "full" ? "peek" : "full"); }
    });
    // Scrolling the list to the very top and pulling down hands control back to the sheet.
    var pull = null;
    scroller.addEventListener("touchstart", function (e) { if (isPhone() && SHEET.state === "full" && scroller.scrollTop <= 0) pull = e.touches[0].clientY; else pull = null; }, { passive: true });
    scroller.addEventListener("touchmove", function (e) { if (pull != null && e.touches[0].clientY - pull > 70) { pull = null; setSheet("peek"); } }, { passive: true });
    scroller.addEventListener("focusin", function (e) { if (e.target.id === "q" && SHEET.state !== "full") setSheet("full"); });
    window.addEventListener("resize", function () { if (isPhone()) setSheet(SHEET.state, true); });
  }
  function revealMap() { if (isPhone() && SHEET.state === "full") setSheet("peek"); }

  /* ------------------------------------------------------------------ */
  /* Shelf: the day timeline                                             */
  /* ------------------------------------------------------------------ */
  var track = $("#track"), playheadEl, nowEl, spineEls = {};
  function narrowShelf() { return window.matchMedia && window.matchMedia("(max-width: 820px)").matches; }
  // The timeline can be zoomed (pinch, wheel) to a window [a, b] of the day; null = the whole day.
  var TZ = null;
  function win() { var d = D(); return TZ && TZ.day === S.day ? TZ : { a: d.w0, b: d.w1 }; }
  function pct(m) { var w = win(); return ((m - w.a) / (w.b - w.a)) * 100; }
  function setZoom(a, b) {
    var d = D(), full = d.w1 - d.w0, span = clamp(b - a, Math.min(60, full), full);
    if (span >= full - 0.5) TZ = null;
    else { a = clamp(a, d.w0, d.w1 - span); TZ = { a: a, b: a + span, day: S.day }; }
    buildShelf(); renderShelf();
  }
  function buildShelf() {
    var d = D();
    track.innerHTML = "";
    $("#laneNames").innerHTML = d.lanes.map(function (id) {
      var v = VENUES[id];
      return '<span title="' + esc(v.name) + '"><i class="' + (v.type === "indoor" ? "indoor" : "outdoor") + '"></i>' + esc(narrowShelf() ? (v.lane || v.short) : v.short) + "</span>";
    }).join("");
    track.style.setProperty("--lanes", d.lanes.length);
    track.style.height = "calc(18px + " + d.lanes.length + " * var(--lane-h) + " + (d.lanes.length - 1) + " * var(--lane-gap))";
    var w = win(), zoomed = !!(TZ && TZ.day === S.day);
    var pxHour = (track.clientWidth || 300) * 60 / (w.b - w.a), every = pxHour >= 34 ? 1 : 2;
    var tstep = pxHour >= 160 ? 15 : 30, firstLbl = true;
    track.classList.toggle("zoomed", zoomed);
    $("#tzReset").hidden = !zoomed;
    for (var m = d.w0; m <= d.w1; m += tstep) {
      if (m < w.a - 0.5 || m > w.b + 0.5) continue;
      var tk = document.createElement("div");
      tk.className = "tick" + (m % 60 ? " half" : "");
      tk.style.left = pct(m) + "%";
      if (m % 60 === 0 && ((m - d.w0) / 60) % every === 0) {
        var h = m / 60, hh = h % 24;
        var lbl = (hh % 12 || 12) + (hh === 12 || m === d.w0 || m === d.w1 || (zoomed && firstLbl) ? (hh >= 12 ? " pm" : " am") : "");
        tk.innerHTML = "<b>" + lbl + "</b>";
        if (m >= w.b - (w.b - w.a) * 0.04) tk.querySelector("b").style.transform = "translateX(-100%)";
        else if (m <= w.a + (w.b - w.a) * 0.04) tk.querySelector("b").style.transform = "none";
        firstLbl = false;
      }
      track.appendChild(tk);
    }
    spineEls = {};
    d.lanes.forEach(function (vid, i) {
      var lane = document.createElement("div");
      lane.className = "lane";
      lane.style.top = "calc(18px + " + i + " * (var(--lane-h) + var(--lane-gap)))";
      d.sessions.filter(function (s) { return s.venue === vid; }).forEach(function (s, j, arr) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "spine";
        b.tabIndex = -1;
        b.setAttribute("data-id", s.id);
        b.setAttribute("data-type", VENUES[vid].type === "indoor" ? "indoor" : "outdoor");
        b.setAttribute("aria-label", s.title + ", " + fmtRange(s.s, s.e) + ", " + VENUES[vid].name);
        b.title = s.title + "\n" + fmtRange(s.s, s.e);
        // Overlapping sessions in one venue (Poetry Garden) share the lane: stack the shorter one as a thinner bar.
        var overlaps = arr.some(function (o) { return o !== s && o.s < s.e && s.s < o.e && (o.e - o.s) > (s.e - s.s); });
        b.style.left = pct(s.s) + "%";
        b.style.width = "calc(" + (pct(s.e) - pct(s.s)) + "% - 2px)";
        if (overlaps) { b.classList.add("inner"); }
        lane.appendChild(b);
        spineEls[s.id] = b;
      });
      track.appendChild(lane);
    });
    nowEl = document.createElement("div"); nowEl.className = "nowmark"; nowEl.hidden = true; track.appendChild(nowEl);
    playheadEl = document.createElement("div"); playheadEl.className = "playhead"; track.appendChild(playheadEl);
    track.setAttribute("aria-valuemin", d.w0); track.setAttribute("aria-valuemax", d.w1);
  }
  function renderShelf() {
    var d = D(), t = S.t;
    if (TZ && TZ.day === S.day && (t < TZ.a || t > TZ.b) && t >= d.w0 && t <= d.w1) {
      var sp = TZ.b - TZ.a, a = clamp(t - sp / 2, d.w0, d.w1 - sp); TZ = { a: a, b: a + sp, day: S.day }; buildShelf();
    }
    playheadEl.style.left = pct(clamp(t, d.w0, d.w1)) + "%";
    track.setAttribute("aria-valuenow", Math.round(t));
    track.setAttribute("aria-valuetext", fmt(t));
    var fest = isFestivalDay(), nm = now().min;
    nowEl.hidden = !(fest && !S.follow && nm >= d.w0 && nm <= d.w1);
    if (!nowEl.hidden) nowEl.style.left = pct(nm) + "%";
    var filt = filteredIds();
    d.sessions.forEach(function (s) {
      var b = spineEls[s.id]; if (!b) return;
      b.setAttribute("data-state", stateAt(s, t));
      b.classList.toggle("sel", S.selected === s.id);
      b.classList.toggle("planned", !!S.plan[s.id]);
      b.classList.toggle("dim", !filt[s.id]);
    });
    var tl = $("#shelfTime");
    var first = d.sessions[0], sub;
    if (S.follow && t < d.w0) sub = "Now. Opens at " + fmt(first.s);
    else if (S.follow && t > d.w1) sub = "Now. That's a wrap";
    else sub = S.follow ? "Now" : (fest ? "Preview. Tap Now to go back" : "Preview of " + d.short);
    tl.innerHTML = "<b>" + esc(fmt(t)) + "</b><small>" + esc(sub) + "</small>";
    $("#nowBtn").hidden = !fest || S.follow;
  }
  function bindShelf() {
    var drag = null;
    function minuteAt(clientX) {
      var r = track.getBoundingClientRect(), d = D(), w = win();
      var m = w.a + clamp((clientX - r.left) / r.width, 0, 1) * (w.b - w.a);
      return clamp(Math.round(m / SNAP) * SNAP, d.w0, d.w1);
    }
    function rawMinute(clientX) { var r = track.getBoundingClientRect(), w = win(); return w.a + ((clientX - r.left) / r.width) * (w.b - w.a); }
    // Two fingers on the timeline: pinch to zoom, slide to pan.
    var pts = {}, pinch = null, zraf = 0, zwant = null;
    function zoomSoon(a, b) { zwant = [a, b]; if (!zraf) zraf = requestAnimationFrame(function () { zraf = 0; if (zwant) setZoom(zwant[0], zwant[1]); zwant = null; }); }
    function twoPts() { var k = Object.keys(pts); return k.length >= 2 ? [pts[k[0]], pts[k[1]]] : null; }
    track.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button > 0) return;
      try { track.setPointerCapture(e.pointerId); } catch (x) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var two = twoPts();
      if (two) {
        var w = win(), mid = (two[0].x + two[1].x) / 2;
        pinch = { d0: Math.max(20, Math.abs(two[0].x - two[1].x)), span0: w.b - w.a, anchor: rawMinute(mid) };
        drag = null; if (SCRUB) { SCRUB = false; render(); }
        return;
      }
      if (pinch) return;
      var sp = e.target.closest && e.target.closest(".spine");
      // Set the time on lift or drag, not on touch-down, so a pinch never makes the time jump.
      drag = { x: e.clientX, moved: false, spine: sp && sp.getAttribute("data-id") };
    });
    track.addEventListener("pointermove", function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch) {
        var two = twoPts(); if (!two) return;
        var r = track.getBoundingClientRect(), mid = (two[0].x + two[1].x) / 2;
        var span = pinch.span0 * pinch.d0 / Math.max(20, Math.abs(two[0].x - two[1].x));
        var dd = D(); span = clamp(span, Math.min(60, dd.w1 - dd.w0), dd.w1 - dd.w0);
        var a = pinch.anchor - ((mid - r.left) / r.width) * span;
        zoomSoon(a, a + span);
        return;
      }
      if (!drag) return;
      if (!drag.moved && Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
      if (drag.moved) {
        SCRUB = true;
        // Zoomed in: scrubbing into either edge slides the window along.
        if (TZ && TZ.day === S.day) {
          var rr = track.getBoundingClientRect(), f = (e.clientX - rr.left) / rr.width, sp = TZ.b - TZ.a;
          if (f < 0.06) setZoom(TZ.a - sp * 0.04, TZ.b - sp * 0.04);
          else if (f > 0.94) setZoom(TZ.a + sp * 0.04, TZ.b + sp * 0.04);
        }
        setTime(minuteAt(e.clientX), true);
      }
    });
    function up(e) {
      delete pts[e.pointerId];
      if (pinch) { if (!twoPts()) pinch = null; drag = null; return; }
      if (!drag) return;
      if (!drag.moved && !drag.spine && e.type === "pointerup") setTime(minuteAt(e.clientX), true);
      if (!drag.moved && drag.spine && e.type === "pointerup") {
        var s = D().byId[drag.spine];
        if (S.selected !== s.id) setTime(clamp(Math.max(S.t, s.s), s.s, s.e - SNAP), true);
        selectSession(drag.spine, { fly: true, scroll: true, toggle: true });
      }
      drag = null;
      if (SCRUB) { SCRUB = false; render(); }
      scheduleListScroll();
    }
    track.addEventListener("pointerup", up);
    // Mouse wheel / trackpad: wheel zooms around the pointer, sideways scroll pans.
    track.addEventListener("wheel", function (e) {
      var w = win(), span = w.b - w.a;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        if (!TZ) return;
        e.preventDefault(); var sh = e.deltaX / (track.clientWidth || 300) * span; zoomSoon(w.a + sh, w.b + sh); return;
      }
      e.preventDefault();
      var k = Math.exp(clamp(e.deltaY, -120, 120) * 0.004), at = rawMinute(e.clientX), ns = span * k;
      var r = track.getBoundingClientRect(), a = at - ((e.clientX - r.left) / r.width) * ns;
      zoomSoon(a, a + ns);
    }, { passive: false });
    $("#tzReset").addEventListener("click", function () { TZ = null; buildShelf(); renderShelf(); });
    track.addEventListener("pointercancel", up);
    track.addEventListener("keydown", function (e) {
      var step = e.shiftKey ? 30 : SNAP, d = D(), m = null;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") m = S.t + step;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") m = S.t - step;
      else if (e.key === "Home") m = d.w0;
      else if (e.key === "End") m = d.w1;
      else if (e.key === "PageUp") m = S.t + 60;
      else if (e.key === "PageDown") m = S.t - 60;
      if (m === null) return;
      e.preventDefault();
      setTime(clamp(Math.round(m / SNAP) * SNAP, d.w0, d.w1), true);
      scheduleListScroll();
    });
    $("#nowBtn").addEventListener("click", backToNow);
    $("#backToNow").addEventListener("click", backToNow);
  }
  function backToNow() { S.follow = true; S.t = liveMinute(); render(); scheduleListScroll(true); }
  function setTime(m, user) {
    if (user) {
      S.follow = false;
      if (isFestivalDay() && Math.abs(m - now().min) < SNAP / 2 + 0.01) S.follow = true;
    }
    if (m === S.t) { if (user) renderShelf(); return; }
    S.t = m;
    render();
  }

  /* ------------------------------------------------------------------ */
  /* Panel: programme list, plan, around the campus                       */
  /* ------------------------------------------------------------------ */
  var scroller = $("#panelScroll");
  function filteredIds() {
    var out = {}, q = norm(S.q).trim(), terms = q ? q.split(/\s+/) : [];
    D().sessions.forEach(function (s) {
      if (S.venue && s.venue !== S.venue) return;
      if (S.cat && (s.categories || []).indexOf(S.cat) < 0) return;
      if (S.isl && !s.isl) return;
      if (terms.length && !terms.every(function (t) { return s.hay.indexOf(t) >= 0; })) return;
      out[s.id] = true;
    });
    return out;
  }

  function badgeFor(s, t) {
    var st = stateAt(s, t);
    if (st === "live") return '<span class="badge live">On now</span>';
    if (st === "soon") return '<span class="badge soon">Starts ' + esc(relIn(s.s - t)) + "</span>";
    if (st === "done") return '<span class="badge done">Ended</span>';
    return "";
  }

  function sessionCard(s, t) {
    var st = stateAt(s, t), sel = S.selected === s.id, inPlan = !!S.plan[s.id], v = s.v;
    var h = '<li class="s' + (sel ? " sel" : "") + '" data-id="' + esc(s.id) + '" data-state="' + st + '" data-cat="' + esc((s.categories || [])[0] || "") + '">';
    h += '<button class="s-main" type="button" data-act="toggle" data-fk="m-' + esc(s.id) + '" aria-expanded="' + sel + '">';
    h += '<span class="s-time"><b>' + esc(fmt(s.s).replace(" ", "\u202f")) + "</b><span>to " + esc(fmt(s.e).replace(" ", "\u202f")) + "<br>" + esc(dur(s.e - s.s)) + "</span></span>";
    h += '<span class="s-body">';
    h += '<span class="s-meta"><span class="vdot ' + (v.type === "indoor" ? "indoor" : "outdoor") + '"></span>' + esc(s.room ? v.short + " \u00b7 " + s.room : v.name) + (s.kind ? ' <span class="badge kind">' + esc(s.kind) + "</span>" : "") + " " + badgeFor(s, t) + "</span>";
    if (s.overline) h += '<span class="s-over">' + esc(s.overline) + "</span>";
    h += '<span class="s-title">' + esc(s.title) + "</span>";
    if (s.subtitle) h += '<span class="s-sub">' + esc(s.subtitle) + "</span>";
    if (s.people) h += '<span class="s-people">' + esc(s.people) + "</span>";
    h += "</span></button>";
    h += '<button class="save" type="button" data-act="plan" data-fk="p-' + esc(s.id) + '" aria-pressed="' + inPlan + '" aria-label="' + (inPlan ? "Remove " : "Add ") + esc(s.title) + (inPlan ? " from" : " to") + ' my plan">' + icon("bookmark") + "</button>";
    if (sel) h += detail(s);
    h += "</li>";
    return h;
  }

  function detail(s) {
    var v = s.v, r = lastRoute && S.selected === s.id ? lastRoute : routeTo(v);
    var h = '<div class="s-more">';
    h += '<dl class="facts">';
    h += "<dt>When</dt><dd class=\"tnum\">" + esc(fmtRange(s.s, s.e)) + "</dd>";
    h += "<dt>Where</dt><dd>" + (s.room ? esc(s.room) + ", " : "") + esc(v.name) + (v.place ? ", " + esc(v.place) : "") + "</dd>";
    if (s.status) h += "<dt>Status</dt><dd>" + esc(s.status) + "</dd>";
    if (s.chair) h += "<dt>Chair</dt><dd>" + esc(s.chair) + "</dd>";
    h += '<dt>Arrive by</dt><dd class="tnum">' + esc(fmt(s.s - P.arriveBeforeMinutes)) + "</dd>";
    if (s.isl) h += "<dt>Access</dt><dd>Indian Sign Language interpretation</dd>";
    h += "</dl>";
    var cats = (s.categories || []).map(function (c) { return '<span class="tag">' + esc(P.categories[c] || c) + "</span>"; }).join("");
    if (s.isl) cats = '<span class="tag isl">ISL interpreted</span>' + cats;
    if (cats) h += '<div class="tags">' + cats + "</div>";
    if (s.about) h += '<p class="about-s">' + esc(s.about) + "</p>";
    if (v.unmapped) h += '<p class="note">' + icon("pin") + "<span>" + esc(v.note || "This venue isn't on the map yet.") + "</span></p>";
    if (r) {
      h += '<p class="note">' + icon("walk") + "<span>About " + walkMin(r.len) + " min walk from " + esc(fromText(r)) + " to the " + (r.stepFree ? "step-free entrance of " + esc(v.short) : esc(v.short) + " entrance") + ". The route is on the map." + (v.note ? " " + esc(v.note) : "") + ' <button class="link" type="button" data-act="walk3d">Walk it in 3D</button></span></p>';
      var cr = crowdOnRoute(r, v.id);
      if (cr) h += '<p class="note crowd">' + icon("alert") + "<span>" + esc(cr.text) + "</span></p>";
    }
    if (v.access && v.access.length) {
      if (!S.access) h += '<p class="note">' + icon("access") + '<span>This venue has a marked step-free entrance. <button class="link" type="button" data-act="stepfree">Route me there</button></span></p>';
    }
    if (S.plan[s.id]) {
      var rm = remindAt(s);
      h += '<p class="note">' + icon("bell") + "<span>" + (REM.on ? "Reminder at " + esc(fmt(rm.at)) + ", time to walk over and arrive " + P.arriveBeforeMinutes + " min early." : 'Want a nudge when it\u2019s time to leave? <button class="link" type="button" data-act="remindon">Turn on reminders</button>') + "</span></p>";
    }
    var inPlan = !!S.plan[s.id];
    h += '<div class="actions">';
    h += '<button class="btn' + (inPlan ? "" : " primary") + '" type="button" data-act="plan" data-fk="b-' + esc(s.id) + '">' + icon(inPlan ? "check" : "bookmark") + (inPlan ? "In my plan" : "Add to my plan") + "</button>";
    if (ENV === "web") h += '<button class="btn" type="button" data-act="link">' + icon("link") + "Copy link</button>";
    h += "</div></div>";
    return h;
  }

  var listSig = "";
  function renderPanel(force) {
    var t = S.t, d = D();
    var sig = [S.tab, SETUP.on && S.tab === "setup" ? [SETUP.target, !!SETUP.cap, SETUP.picking, String(SETUP.pick), ME.on, !!ME.fix, ME.fix ? gpsQuality(ME.fix.acc) : "", calibPoints().length, localPoints().map(function (p) { return p.id + p.t; }).join()].join("/") : "", S.selected, S.venue, S.q, S.cat, S.isl, S.from, S.access, String(S.spot), String(lastGeoRender), REM.on, REM.lead, notifPermission(), String(FIT && FIT.n), Object.keys(S.plan).sort().join(","),
      d.sessions.map(function (s) { var st = stateAt(s, t); return st === "soon" ? "s" + Math.round(s.s - t) : st[0]; }).join("")].join("|");
    if (!force && sig === listSig) return;
    listSig = sig;
    var fk = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-fk");
    var searchFocused = document.activeElement && document.activeElement.id === "q";
    var caret = searchFocused ? document.activeElement.selectionStart : 0;

    $("#countProg").textContent = d.sessions.length;
    $("#countPlan").textContent = planList().length;
    $$(".tab").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === S.tab)); });
    scroller.setAttribute("aria-labelledby", "tab-" + S.tab);

    if (S.tab === "programme") renderProgramme(t);
    else if (S.tab === "plan") renderPlan(t);
    else if (S.tab === "setup") renderSetup();
    else renderInfo();

    if (fk) { var el = scroller.querySelector('[data-fk="' + fk + '"]'); if (el) el.focus({ preventScroll: true }); }
    if (searchFocused) { var q = $("#q"); if (q) { q.focus({ preventScroll: true }); try { q.setSelectionRange(caret, caret); } catch (e) {} } }
    var f = $(".filters", scroller);
    scroller.style.setProperty("--filters-h", (f ? f.offsetHeight : 0) + "px");
  }

  function renderProgramme(t) {
    var d = D(), ids = filteredIds();
    var cats = {};
    d.sessions.forEach(function (s) { (s.categories || []).forEach(function (c) { cats[c] = (cats[c] || 0) + 1; }); });
    var catList = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a] || a.localeCompare(b); });
    var islCount = d.sessions.filter(function (s) { return s.isl; }).length;

    var h = '<div class="filters">';
    h += '<div class="search">' + icon("search") + '<input id="q" type="search" placeholder="Search artists, events, venues" autocomplete="off" value="' + esc(S.q) + '" aria-label="Search the programme">' + (S.q ? '<button class="clear" type="button" data-act="clearq" aria-label="Clear search">' + icon("close") + "</button>" : "") + "</div>";
    h += '<div class="chips" role="group" aria-label="Filter by topic">';
    h += '<button class="chip" type="button" data-act="cat" data-cat="" aria-pressed="' + (!S.cat) + '">All</button>';
    if (islCount) h += '<button class="chip" type="button" data-act="isl" aria-pressed="' + S.isl + '">ISL interpreted <span class="n">' + islCount + "</span></button>";
    catList.forEach(function (c) {
      h += '<button class="chip" type="button" data-act="cat" data-cat="' + esc(c) + '" aria-pressed="' + (S.cat === c) + '">' + esc(P.categories[c] || c) + ' <span class="n">' + cats[c] + "</span></button>";
    });
    h += "</div></div>";

    if (S.venue) {
      var v = VENUES[S.venue], vs = venueStatus(v.id, t), line = v.note || "";
      if (vs.state === "live") line = "On now: " + vs.session.title + ". " + line;
      else if (vs.state === "soon" || vs.state === "open") line = "Next: " + vs.session.title + " at " + fmt(vs.session.s) + ". " + line;
      else if (vs.state === "idle") line = "No more sessions here today. " + line;
      h += '<div class="venue-card"><div class="vc-main"><h3>' + esc(v.name) + "</h3><p>" + esc(line.trim()) + '</p></div><button class="icon-btn" type="button" data-act="clearvenue" aria-label="Show all venues">' + icon("close") + "</button></div>";
    }

    var shown = d.sessions.filter(function (s) { return ids[s.id]; });
    if (!shown.length) {
      if (S.venue && VENUES[S.venue].type === "hub") {
        h += '<div class="empty"><h3>No sessions at the Festival Hub</h3><p>It has the bookstore, book swap, book signing, food and the festival desk.</p><button class="btn" type="button" data-act="tab" data-tab="around">See what\u2019s around the campus</button></div>';
      } else {
        h += '<div class="empty"><h3>No sessions match</h3><p>Try another word, or clear the filters to see the whole day.</p><button class="btn" type="button" data-act="reset">Clear filters</button></div>';
      }
    } else {
      var groups = [];
      shown.forEach(function (s) {
        var g = groups[groups.length - 1];
        if (!g || g.s !== s.s) groups.push(g = { s: s.s, items: [] });
        g.items.push(s);
      });
      h += '<ul class="groups">';
      groups.forEach(function (g) {
        var anyLive = g.items.some(function (s) { return stateAt(s, t) === "live"; });
        var allDone = g.items.every(function (s) { return stateAt(s, t) === "done"; });
        var relTxt = anyLive ? "On now" : allDone ? "" : (g.s > t && g.s - t <= 180 ? relIn(g.s - t) : "");
        h += '<li data-start="' + g.s + '"><div class="group-h' + (anyLive ? " now" : "") + '">' + esc(fmt(g.s)) + (relTxt ? ' <span class="rel">' + esc(relTxt) + "</span>" : "") + "</div>";
        h += '<ul class="sessions">' + g.items.map(function (s) { return sessionCard(s, t); }).join("") + "</ul></li>";
      });
      h += "</ul>";
    }
    h += footer();
    scroller.innerHTML = h;
  }

  function clashesFor(list) {
    var notes = {};
    list.forEach(function (a, i) {
      list.forEach(function (b, j) {
        if (i === j) return;
        if (a.s < b.e && b.s < a.e) (notes[a.id] = notes[a.id] || []).push({ type: "clash", other: b });
      });
      var prev = list[i - 1];
      if (prev && !(prev.s < a.e && a.s < prev.e) && prev.venue !== a.venue) {
        var gap = a.s - prev.e;
        if (gap < P.arriveBeforeMinutes) (notes[a.id] = notes[a.id] || []).push({ type: "tight", other: prev, gap: gap });
      }
    });
    return notes;
  }

  function renderPlan(t) {
    var list = planList();
    var h = "";
    if (!list.length) {
      h += '<div class="empty"><h3>Your plan is empty</h3><p>Tap the bookmark on any session to add it. Your plan stays on this device, and clashes are flagged here.</p><button class="btn" type="button" data-act="tab" data-tab="programme">Browse the programme</button></div>';
      h += footer();
      scroller.innerHTML = h;
      return;
    }
    var notes = clashesFor(list), nClash = Object.keys(notes).filter(function (k) { return notes[k].some(function (n) { return n.type === "clash"; }); }).length;
    var first = list[0];
    h += '<div class="plan-head"><h2>Your ' + esc(D().label.split(" ")[0]) + "</h2>";
    h += "<p>" + list.length + (list.length === 1 ? " session" : " sessions") + ", starting " + esc(fmt(first.s)) + ". Booked seats are released 15 minutes before the start, so arrive by " + esc(fmt(first.s - P.arriveBeforeMinutes)) + "." + (nClash ? ' <span class="warn">' + nClash + " overlap.</span>" : "") + "</p>";
    h += '<div class="actions">';
    if (ENV !== "artifact") h += '<button class="btn primary" type="button" data-act="ics">' + icon("calendar") + "Add to calendar</button>";
    h += '<span id="clearSlot"><button class="btn danger" type="button" data-act="clearplan">Clear plan</button></span>';
    h += "</div>";
    h += remindCard();
    h += "</div>";
    h += '<ol class="itin">';
    list.forEach(function (s) {
      var st = stateAt(s, t);
      h += "<li>";
      h += '<span class="stop ' + (st === "live" ? "live" : st === "done" ? "done" : "") + '"></span>';
      h += '<div class="arrive">' + icon("door") + "Arrive by " + esc(fmt(s.s - P.arriveBeforeMinutes)) + " at " + esc(s.v.name) + "</div>";
      var rm = remindAt(s);
      h += '<button class="card" type="button" data-act="plansel" data-id="' + esc(s.id) + '"><span class="t">' + esc(s.title) + '</span><span class="m">' + esc(fmtRange(s.s, s.e)) + " " + badgeFor(s, t) + "</span>" +
        (REM.on && st !== "done" ? '<span class="m rm">' + icon("bell") + "Reminder " + esc(fmt(rm.at)) + ", " + esc(rm.travel.text) + "</span>" : "") + "</button>";
      (notes[s.id] || []).forEach(function (n) {
        if (n.type === "clash") h += '<div class="clash">' + icon("alert") + "<span>Overlaps with " + esc(n.other.title) + " (" + esc(fmtRange(n.other.s, n.other.e)) + ")</span></div>";
        else h += '<div class="clash">' + icon("clock") + "<span>Tight change: " + (n.gap <= 0 ? "starts as " : "only " + n.gap + " min after ") + esc(n.other.title) + (n.gap <= 0 ? " ends" : " ends") + ", at a different venue.</span></div>";
      });
      h += "</li>";
    });
    h += "</ol>";
    h += footer();
    scroller.innerHTML = h;
  }

  function remindCard() {
    var perm = notifPermission(), h = '<div class="remind-card">';
    h += '<div class="rc-row"><span class="rc-ic">' + icon("bell") + '</span><div class="rc-main"><b>Leave-now reminders</b><span>Timed from your walk to each venue, so you arrive ' + P.arriveBeforeMinutes + " minutes early.</span></div>";
    h += '<label class="switch"><input type="checkbox" id="remindToggle" data-act="remindtoggle"' + (REM.on ? " checked" : "") + '><span class="track-s"></span><span class="sr-only">Reminders</span></label></div>';
    if (REM.on) {
      h += '<div class="rc-row rc-lead"><label for="leadSel">Extra time before I leave</label><select id="leadSel">' +
        [0, 5, 10, 15, 30].map(function (m) { return '<option value="' + m + '"' + (m === REM.lead ? " selected" : "") + ">" + (m ? m + " min" : "None") + "</option>"; }).join("") + "</select></div>";
      var msg;
      if (perm === "granted") msg = "Notifications are on. Keep this app open or in the background on your phone.";
      else if (perm === "denied") msg = "Notifications are blocked for this site, so reminders will pop up inside the app while it's open.";
      else if (perm === "unsupported") msg = "This browser can't show notifications. Reminders will pop up inside the app while it's open. On iPhone, add the app to your Home Screen first.";
      else msg = "Allow notifications when asked, so reminders reach you even with the screen on another app.";
      h += '<p class="rc-note">' + esc(msg) + (ENV !== "artifact" ? " For an alert even when the app is closed, also add your plan to your calendar." : "") + "</p>";
      h += '<button class="btn" type="button" data-act="testremind">' + icon("bell") + "Send a test reminder</button>";
    }
    return h + "</div>";
  }

  function renderInfo() {
    var I = P.info || {};
    var h = "";
    (I.sections || []).forEach(function (sec) {
      h += '<section class="info"><h2>' + esc(sec.title) + "</h2>";
      if (sec.intro) h += '<p class="info-intro">' + esc(sec.intro) + "</p>";
      h += '<ul class="info-list">';
      (sec.items || []).forEach(function (n) {
        h += '<li><span class="info-ic">' + icon(n.icon || "info") + '</span><span><span class="t">' + esc(n.title) + '</span><span class="d">' + esc(n.text) + "</span>" +
          (n.marker ? '<button class="link" type="button" data-act="amenroute" data-n="' + esc(n.marker) + '">Show me the way</button>' : "") +
          (n.href ? '<a class="link" href="' + esc(n.href) + '" target="_blank" rel="noopener">' + esc(n.linkText || n.href) + "</a>" : "") + "</span></li>";
      });
      h += "</ul></section>";
    });
    var un = C.venues.filter(function (v) { return v.unmapped; });
    if (un.length) h += '<section class="info"><h2>Venues not on the map yet</h2><p class="info-intro">moodi.org lists events at ' + esc(un.map(function (v) { return v.name; }).join(", ")) + " but doesn\u2019t say where they are. Their events are in the programme without a route.</p></section>";
    h += footer();
    scroller.innerHTML = h;
  }

  /* ------------------------------------------------------------------ */
  /* Live-location setup (organisers): record GPS at known map places     */
  /* ------------------------------------------------------------------ */
  var SETUP = { on: /[?&](setup|calibrate)\b/.test(location.search || ""), target: null, cap: null, picking: false, pick: null, timer: null };
  // "You're at …": the venue the GPS dot is in or right beside (within ~35 m), with what is on there now.
  function distToShape(pt, sh) {
    var best = Infinity;
    for (var i = 0, j = sh.length - 1; i < sh.length; j = i++) {
      var ax = sh[j][0], ay = sh[j][1], bx = sh[i][0], by = sh[i][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      var u = L ? clamp(((pt[0] - ax) * dx + (pt[1] - ay) * dy) / L, 0, 1) : 0;
      best = Math.min(best, Math.hypot(pt[0] - ax - u * dx, pt[1] - ay - u * dy));
    }
    return best;
  }
  function hereNow() {
    if (!ME.map || !ME.fix || ME.fix.acc > 60) return null;
    var pt = ME.map, v = venueAt(pt), m = mpu ? mpu() : 1;
    if (!v) {
      var bestD = Infinity;
      C.venues.forEach(function (x) { if (x.unmapped || !(x.shape || []).length) return; var d = distToShape(pt, x.shape) * m; if (d < bestD) { bestD = d; v = x; } });
      if (bestD > 35) v = null;
    }
    if (!v) return null;
    var t = isFestivalDay() ? liveMinute() : S.t, list = D().sessions.filter(function (s) { return s.venue === v.id; });
    var on = list.filter(function (s) { return s.s <= t && t < s.e; })[0], next = list.filter(function (s) { return s.s > t; })[0];
    var txt = "You're at " + v.short + ". ";
    if (on) txt += "On now: " + on.title + ", till " + fmt(on.e) + ".";
    else if (next) txt += "Next here: " + next.title + " at " + fmt(next.s) + ".";
    else txt += "Nothing more here today.";
    return { v: v, txt: txt };
  }
  function venueAt(pt) {
    var hit = null;
    C.venues.forEach(function (v) {
      var inside = false, sh = v.shape || [];
      for (var i = 0, j = sh.length - 1; i < sh.length; j = i++) {
        if (((sh[i][1] > pt[1]) !== (sh[j][1] > pt[1])) && (pt[0] < (sh[j][0] - sh[i][0]) * (pt[1] - sh[i][1]) / (sh[j][1] - sh[i][1]) + sh[i][0])) inside = !inside;
      }
      if (inside && !hit) hit = v;
    });
    return hit;
  }
  var SETUP_TARGETS = (function () {
    var t = [];
    C.gates.forEach(function (g) { t.push({ id: g.id, group: "gates", label: g.name, hint: g.hint, map: g.at }); });
    C.venues.forEach(function (v) { if (v.type !== "hub" && v.entries && v.entries[0]) t.push({ id: "e-" + v.id, group: "doors", label: v.short + " entrance", hint: "Stand at the door marked with the red arrow", map: v.entries[0].at }); });
    Object.keys(C.amenities).forEach(function (n) {
      C.amenities[n].at.forEach(function (pt, i) {
        var v = venueAt(pt);
        t.push({ id: "a" + n + "-" + i, group: "inside", label: C.amenities[n].name, hint: "Marker " + n + (v ? ", " + v.short : ""), map: pt });
      });
    });
    return t;
  })();
  function allTargets() {
    var t = SETUP_TARGETS.slice();
    calibPoints().forEach(function (p) { if (/^c-/.test(p.id)) t.push({ id: p.id, group: "custom", label: p.label || "Spot on the map", hint: "Tapped on the map", map: p.map }); });
    return t;
  }
  function targetById(id) { return allTargets().filter(function (t) { return t.id === id; })[0] || (SETUP.pick && id === "c-new" ? { id: "c-new", group: "custom", label: "Spot on the map", map: SETUP.pick } : null); }
  function enableSetup() {
    SETUP.on = true;
    if (!$("#tab-setup")) {
      var b = document.createElement("button");
      b.className = "tab"; b.type = "button"; b.id = "tab-setup";
      b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "panelScroll"); b.setAttribute("data-tab", "setup");
      b.innerHTML = icon("locate") + "Setup";
      b.addEventListener("click", function () { setTab("setup"); });
      $(".tabs").appendChild(b);
    }
  }
  function gpsQuality(acc) { return acc <= 10 ? "good" : acc <= 20 ? "ok" : "weak"; }
  function updateSetupLive() {
    var el = $("#gpsLive");
    if (el && ME.fix) {
      var q = gpsQuality(ME.fix.acc);
      el.className = "gps-card q-" + q;
      $(".big", el).textContent = "±" + Math.round(ME.fix.acc) + " m";
      $(".lbl", el).textContent = q === "good" ? "Good. Ready to record." : q === "ok" ? "Okay. Better if you wait a few seconds in the open." : "Weak. Step away from buildings and trees.";
    }
    var cap = $("#capCount");
    if (cap && SETUP.cap) cap.textContent = SETUP.cap.samples.length + " good readings";
  }
  function showTarget(id, fly) {
    SETUP.target = id;
    var t = targetById(id);
    if (t) {
      meEls.target._sc.x = t.map[0]; meEls.target._sc.y = t.map[1];
      meEls.target.style.display = "";
      updateScalables();
      if (fly) { revealMap(); fitBox([t.map[0] - 160, t.map[1] - 160, t.map[0] + 160, t.map[1] + 160], { pad: 0.1, maxK: 2.2 }); }
    } else meEls.target.style.display = "none";
  }
  function drawSetupDots() {
    var g = meEls.setup;
    while (g.firstChild) g.removeChild(g.firstChild);
    if (!SETUP.on) return;
    calibPoints().forEach(function (p) {
      var r = FIT && FIT.res ? FIT.res[p.id] : null;
      var cls = r == null ? "" : r <= 8 ? " good" : r <= 15 ? " ok" : " bad";
      var d = scalable(sv("g", { class: "setup-dot" + cls }, g), p.map[0], p.map[1]);
      sv("circle", { r: 9 }, d);
    });
    scalables = scalables.filter(function (o) { return o.el.parentNode; });
    updateScalables();
  }
  function startCapture(id) {
    var t = targetById(id);
    if (!t) return;
    if (!ME.on) startLocate();
    if (SETUP.cap) stopCapture(true);
    showTarget(id, false);
    SETUP.cap = { id: id, label: t.label, map: t.map, t0: Date.now(), dur: 10000, samples: [] };
    SETUP.timer = setInterval(captureTick, 200);
    render(true);
  }
  function stopCapture(silent) {
    clearInterval(SETUP.timer); SETUP.timer = null; SETUP.cap = null;
    if (!silent) render(true);
  }
  function captureTick() {
    var c = SETUP.cap; if (!c) return;
    var el = Date.now() - c.t0;
    // On phones that report slowly, keep listening (up to 25 s) until there are enough good readings.
    if (el >= c.dur && c.samples.length < 4 && el < 25000) c.dur = Math.min(25000, c.dur + 2000);
    var bar = $("#capBar"), txt = $("#capText");
    if (bar) bar.style.width = Math.min(100, el / c.dur * 100) + "%";
    if (txt) txt.textContent = "Hold still at " + c.label + ", " + Math.max(0, Math.ceil((c.dur - el) / 1000)) + " s";
    if (el >= c.dur) finishCapture();
  }
  function finishCapture() {
    var c = SETUP.cap; stopCapture(true);
    var sm = c.samples;
    if (sm.length < 3) { toast("Not enough good GPS readings. Step into the open and try again."); render(true); return; }
    var W = 0, lat = 0, lon = 0;
    sm.forEach(function (x) { var w = 1 / (x.acc * x.acc); W += w; lat += x.lat * w; lon += x.lon * w; });
    lat /= W; lon /= W;
    var spread = Math.sqrt(sm.reduce(function (a, x) { var d = metresBetween([x.lat, x.lon], [lat, lon]); return a + d * d; }, 0) / sm.length);
    var acc = Math.round(Math.max(Math.sqrt(1 / W), spread) * 10) / 10;
    var id = c.id === "c-new" ? "c-" + Date.now().toString(36) : c.id;
    var pts = localPoints().filter(function (p) { return p.id !== id; });
    var rec = { id: id, map: c.map, lat: +lat.toFixed(7), lon: +lon.toFixed(7), acc: acc, n: sm.length, t: new Date().toISOString() };
    if (/^c-/.test(id)) rec.label = "Spot " + (pts.filter(function (p) { return /^c-/.test(p.id); }).length + 1);
    pts.push(rec);
    store(CAL_KEY, JSON.stringify(pts));
    if (c.id === "c-new") SETUP.pick = null;
    fitGeo();
    if (ME.fix) onPos({ coords: { latitude: ME.fix.lat, longitude: ME.fix.lon, accuracy: ME.fix.acc }, synthetic: true });
    toast("Recorded " + c.label + ", ±" + Math.round(acc) + " m from " + sm.length + " readings");
    var next = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0];
    showTarget(next ? next.id : null, false);
    drawSetupDots();
    render(true);
  }
  function deletePoint(id) {
    store(CAL_KEY, JSON.stringify(localPoints().filter(function (p) { return p.id !== id; })));
    fitGeo(); drawSetupDots();
    if (ME.fix) onPos({ coords: { latitude: ME.fix.lat, longitude: ME.fix.lon, accuracy: ME.fix.acc }, synthetic: true });
    render(true);
  }
  function setupPick(pt) {
    SETUP.picking = false; mapwrap.classList.remove("picking");
    SETUP.pick = pt;
    showTarget("c-new", false);
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); } render(true);
    if (S.tab !== "setup") setTab("setup");
  }
  function calibJSON() {
    return JSON.stringify(calibPoints().map(function (p) {
      var o = { id: p.id, map: p.map, lat: p.lat, lon: p.lon, acc: p.acc };
      if (p.label) o.label = p.label;
      return o;
    }));
  }
  function setupRow(t) {
    var p = calibPoints().filter(function (x) { return x.id === t.id; })[0], cap = SETUP.cap && SETUP.cap.id === t.id;
    var res = p && FIT && FIT.res ? FIT.res[p.id] : null;
    var status = p ? "±" + Math.round(p.acc) + " m" + (p.n ? ", " + p.n + " readings" : "") + (res != null && FIT.n >= 3 ? ", fits within " + Math.round(res) + " m" : "") : (t.hint || "Not recorded");
    var cls = "trow" + (p ? " done" : "") + (SETUP.target === t.id ? " sel" : "") + (res != null && FIT.n >= 3 && res > 15 ? " bad" : "");
    var h = '<li class="' + cls + '"><button class="tname" type="button" data-act="tshow" data-id="' + esc(t.id) + '"><span class="tdot"></span><span><b>' + esc(t.label) + "</b><small>" + esc(res != null && FIT.n >= 3 && res > 15 ? "Off by " + Math.round(res) + " m. Redo this one." : status) + "</small></span></button>";
    if (cap) h += '<button class="btn sm" type="button" data-act="tcancel">Cancel</button>';
    else h += '<button class="btn sm' + (p ? "" : " primary") + '" type="button" data-act="trec" data-id="' + esc(t.id) + '"' + (SETUP.cap ? " disabled" : "") + ">" + (p ? "Redo" : "Record") + "</button>";
    if (p && localPoints().some(function (x) { return x.id === t.id; })) h += '<button class="icon-btn sm" type="button" data-act="tdel" data-id="' + esc(t.id) + '" aria-label="Delete ' + esc(t.label) + '">' + icon("close") + "</button>";
    return h + "</li>";
  }
  function renderSetup() {
    var pts = calibPoints(), n = pts.length, targets = allTargets();
    var h = '<section class="info setup2"><h2>Live location setup</h2>';
    h += '<p class="info-intro">Stand at a place you can find on the map, hold still, and record. Each recording averages about 10 seconds of GPS. Start with the three gates, then add doors and spots inside. Four or more places spread across the campus give the most accurate dot.</p>';
    h += '<div class="setup-sticky">';
    if (!ME.on) h += '<button class="btn primary big" type="button" data-act="setupgps">' + icon("locate") + "Start GPS</button>";
    else if (!ME.fix) h += '<div class="gps-card q-weak" id="gpsLive"><span class="big">…</span><span class="lbl">Waiting for GPS. Stay outdoors.</span></div>';
    else { var q = gpsQuality(ME.fix.acc); h += '<div class="gps-card q-' + q + '" id="gpsLive"><span class="big">±' + Math.round(ME.fix.acc) + ' m</span><span class="lbl">' + (q === "good" ? "Good. Ready to record." : q === "ok" ? "Okay. Better if you wait a few seconds in the open." : "Weak. Step away from buildings and trees.") + "</span></div>"; }
    if (SETUP.cap) {
      h += '<div class="cap-card"><div class="cap-top"><span id="capText">Hold still at ' + esc(SETUP.cap.label) + '</span><span id="capCount">' + SETUP.cap.samples.length + ' good readings</span></div><div class="cap-track"><span id="capBar"></span></div></div>';
    }
    h += "</div>";
    var verdict, vcls;
    if (n < 2 || !FIT) { verdict = n ? "Record one more place, far from the first" : "Nothing recorded yet"; vcls = "wait"; }
    else if (n < 3) { verdict = "Live dot is on. Add a third place so the app can check its accuracy"; vcls = "ok"; }
    else if (FIT.err <= 8 && FIT.max <= 15) { verdict = "Ready to publish. Average error " + Math.round(FIT.err) + " m, worst " + Math.round(FIT.max) + " m"; vcls = "good"; }
    else { var w = targetById(FIT.worst); verdict = "Average error " + Math.round(FIT.err) + " m. Redo " + (w ? w.label : "the worst place") + " (off by " + Math.round(FIT.max) + " m)"; vcls = "ok"; }
    h += '<div class="fit-card f-' + vcls + '"><b>' + n + (n === 1 ? " place" : " places") + " recorded</b><span>" + esc(verdict) + "." + (FIT ? " " + (FIT.type === "affine" ? "Using the precise fit (4+ places)." : "Using the basic fit; 4+ places switch to the precise one.") : "") + "</span></div>";
    var groups = [["gates", "1. Gates", "Start here. Gate 1 and Gate 3 are the furthest apart."], ["doors", "2. Venue doors", "The red arrows on the map."], ["inside", "3. Spots inside", "Numbered markers. Use the ones you can stand right next to."], ["custom", "4. Anywhere else", "Tap the exact spot on the map where you're standing, then record it."]];
    groups.forEach(function (g) {
      var list = targets.filter(function (t) { return t.group === g[0]; });
      h += "<h3>" + esc(g[1]) + '</h3><p class="grp-hint">' + esc(g[2]) + "</p>";
      if (g[0] === "custom") {
        h += '<div class="actions"><button class="btn" type="button" data-act="tpick">' + icon("spot") + (SETUP.picking ? "Now tap the map…" : "Tap the map where I am") + "</button></div>";
        if (SETUP.pick) list = list.concat([{ id: "c-new", group: "custom", label: "New spot", hint: "Tapped on the map. Record it while you stand there", map: SETUP.pick }]);
      }
      if (list.length) h += '<ul class="trows">' + list.map(setupRow).join("") + "</ul>";
    });
    if (n) {
      h += '<h3>Send it</h3><p class="grp-hint">Copy this and send it to the developer, or paste it as <code>points</code> in data/campus.js. Then everyone gets the live dot.</p>';
      h += '<pre class="code" id="calibOut">' + esc(calibJSON()) + "</pre>";
      h += '<div class="actions"><button class="btn primary" type="button" data-act="copycalib">' + icon("link") + "Copy</button>";
      if (navigator.share) h += '<button class="btn" type="button" data-act="sharecalib">Share</button>';
      if (ENV !== "artifact") h += '<button class="btn" type="button" data-act="dlcalib">Download</button>';
      h += '<button class="btn danger" type="button" data-act="clearcalib">Clear all</button></div>';
    }
    h += "</section>" + footer();
    scroller.innerHTML = h;
  }

  function footer() {
    return '<div class="foot"><span>Unofficial companion. Programme from <a href="' + esc(P.officialSite) + '" target="_blank" rel="noopener">moodi.org/schedule</a>' + (P.source && P.source.updatedAt ? " (updated " + esc(P.source.updatedAt.slice(0, 10)) + ")" : "") + '. Map from iitbmap and OpenStreetMap contributors. Check moodi.org for changes.</span><span>Developed by Somdeep Kundu. <button class="link" type="button" data-act="about">About this app</button></span></div>';
  }

  var listScrollTimer = null;
  function scheduleListScroll(force) {
    clearTimeout(listScrollTimer);
    listScrollTimer = setTimeout(function () {
      if (S.tab !== "programme" || (S.selected && !force)) return;
      var t = S.t, target = null;
      $$(".groups > li", scroller).some(function (li) {
        var ok = $$(".s", li).some(function (s) { var st = s.getAttribute("data-state"); return st !== "done"; });
        if (ok) { target = li; return true; }
        return false;
      });
      if (!target) return;
      var f = $(".filters", scroller), off = f ? f.offsetHeight : 0;
      scroller.scrollTo({ top: Math.max(0, target.offsetTop - off - 2), behavior: reduceMotion ? "auto" : "smooth" });
      void t;
    }, 160);
  }

  function bindPanel() {
    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
      b.addEventListener("keydown", function (e) {
        var tabs = $$(".tab"), i = tabs.indexOf(b);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          var n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          n.focus(); setTab(n.getAttribute("data-tab"));
        }
      });
    });
    scroller.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var act = b.getAttribute("data-act"), li = b.closest(".s"), id = li && li.getAttribute("data-id");
      if (act === "toggle") selectSession(id, { fly: true, toggle: true });
      else if (act === "plan") togglePlan(id || b.getAttribute("data-id"));
      else if (act === "cat") { S.cat = b.getAttribute("data-cat") || null; render(true); }
      else if (act === "isl") { S.isl = !S.isl; render(true); }
      else if (act === "clearq") { S.q = ""; render(true); var q = $("#q"); if (q) q.focus(); }
      else if (act === "clearvenue") { S.venue = null; if (!S.selected) drawRoute(null); render(true); home(false); }
      else if (act === "reset") { S.q = ""; S.cat = null; S.isl = false; S.venue = null; render(true); }
      else if (act === "tab") setTab(b.getAttribute("data-tab"));
      else if (act === "plansel") { selectSession(b.getAttribute("data-id"), { fly: true }); }
      else if (act === "ics") downloadIcs();
      else if (act === "clearplan") {
        $("#clearSlot").innerHTML = '<span class="confirm">Clear all ' + planList().length + '? <button class="btn danger" type="button" data-act="clearyes">Clear</button><button class="btn" type="button" data-act="clearno">Keep</button></span>';
      }
      else if (act === "clearyes") { S.plan = {}; savePlan(); toast("Plan cleared"); render(true); }
      else if (act === "clearno") render(true);
      else if (act === "amen") flashAmenity(b.getAttribute("data-n"));
      else if (act === "amenroute") { var an = b.getAttribute("data-n"); revealMap(); flashAmenity(an, true); routeAmenity(an, true); }
      else if (act === "stepfree" || act === "stepfreetoggle") { setAccess(act === "stepfree" ? true : b.checked); }
      else if (act === "walk3d") walk3d();
      else if (act === "remindon") setReminders(true);
      else if (act === "remindtoggle") setReminders(b.checked);
      else if (act === "testremind") { var ps = planList()[0]; if (ps) fireReminder(ps, remindAt(ps), true); }
      else if (act === "islfilter") { S.isl = true; S.tab = "programme"; render(true); scroller.scrollTop = 0; }
      else if (act === "venueaccess") { revealMap(); setAccess(true, true); var vv = VENUES[b.getAttribute("data-id")]; if (vv.access && vv.access.length) fitBox(bbox(vv.access.concat(vv.shape)), { pad: 0.2, min: 420, maxK: 2 }); }
      else if (act === "setupgps") startLocate();
      else if (act === "opensetup") { enableSetup(); setTab("setup"); }
      else if (act === "tshow") { showTarget(b.getAttribute("data-id"), true); render(true); }
      else if (act === "trec") startCapture(b.getAttribute("data-id"));
      else if (act === "tcancel") stopCapture();
      else if (act === "tdel") deletePoint(b.getAttribute("data-id"));
      else if (act === "tpick") { SETUP.picking = !SETUP.picking; mapwrap.classList.toggle("picking", SETUP.picking); if (SETUP.picking) { revealMap(); toast("Tap the map where you are standing"); } render(true); }
      else if (act === "copycalib") { var tx = calibJSON(); try { navigator.clipboard.writeText(tx).then(function () { toast("Copied. Paste it in WhatsApp or email."); }, function () { selectText($("#calibOut")); }); } catch (e) { selectText($("#calibOut")); } }
      else if (act === "sharecalib") { try { navigator.share({ title: "Mood Indigo live-location setup", text: calibJSON() }).catch(function () {}); } catch (e) {} }
      else if (act === "dlcalib") { try { var bl = new Blob([JSON.stringify(JSON.parse(calibJSON()), null, 2)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "litfest-calibration.json"; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {} }
      else if (act === "clearcalib") {
        if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Tap again to clear all"; return; }
        store(CAL_KEY, null); fitGeo(); drawSetupDots(); if (ME.fix) onPos({ coords: { latitude: ME.fix.lat, longitude: ME.fix.lon, accuracy: ME.fix.acc }, synthetic: true }); render(true);
      }
      else if (act === "about") openAbout();
      else if (act === "link") copyLink(S.selected);
    });
    scroller.addEventListener("input", function (e) {
      if (e.target.id === "q") { S.q = e.target.value; render(true); }
    });
    scroller.addEventListener("change", function (e) {
      if (e.target.id === "leadSel") { REM.lead = +e.target.value; store("mi-lead", String(REM.lead)); render(true); }
    });
    scroller.addEventListener("keydown", function (e) {
      if (e.target.id === "q" && e.key === "Escape") { S.q = ""; render(true); }
    });
  }

  function setTab(tab) {
    if (S.tab === tab) return;
    S.tab = tab;
    render(true);
    scroller.scrollTop = 0;
    if (tab === "programme") scheduleListScroll();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */
  function selectSession(id, opts) {
    opts = opts || {};
    if (!id || !D().byId[id]) return;
    if (opts.toggle && S.selected === id) {
      S.selected = null;
      drawRoute(S.venue ? VENUES[S.venue] : null, false);
      setHash("");
      render(true);
      return;
    }
    S.selected = id;
    var s = D().byId[id];
    if (opts.fly !== false) revealMap();
    drawRoute(s.v, opts.fly !== false);
    setHash(id);
    if (S.tab === "around") S.tab = "programme";
    render(true);
    if (opts.scroll || S.tab === "programme") {
      requestAnimationFrame(function () {
        var el = scroller.querySelector('.s[data-id="' + id + '"]');
        if (!el) return;
        var f = $(".filters", scroller), off = (f ? f.offsetHeight : 0) + 34;
        var top = el.offsetTop, st = scroller.scrollTop;
        var parentTop = el.offsetParent === scroller ? 0 : 0;
        void parentTop;
        var rect = el.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
        if (rect.top < sr.top + off || rect.bottom > sr.bottom) scroller.scrollTo({ top: st + (rect.top - sr.top) - off, behavior: reduceMotion ? "auto" : "smooth" });
        void top;
      });
    }
  }
  function selectVenue(id, fly) {
    if (S.venue === id && !S.selected) { S.venue = null; drawRoute(null); render(true); home(false); return; }
    S.venue = id;
    S.selected = null;
    setHash("");
    S.tab = "programme";
    drawRoute(VENUES[id], !!fly);
    render(true);
    scroller.scrollTop = 0;
  }
  function togglePlan(id) {
    if (!id) return;
    var s = D().byId[id];
    if (S.plan[id]) { delete S.plan[id]; toast("Removed from your plan"); }
    else {
      S.plan[id] = true;
      var clash = planList().filter(function (o) { return o.id !== id && o.s < s.e && s.s < o.e; })[0];
      toast(clash ? "Added. It overlaps with " + clash.title : "Added to your plan");
    }
    savePlan();
    render(true);
  }
  function flashAmenity(n, noFit) {
    if (!S.amen) { S.amen = true; store("mi-amen", "1"); syncLayers(); }
    var pts = C.amenities[n] ? C.amenities[n].at : [];
    amenEls.forEach(function (g) { g.classList.remove("flash"); });
    void svg.getBoundingClientRect();
    amenEls.forEach(function (g) { if (g.getAttribute("data-n") === String(n)) g.classList.add("flash"); });
    if (pts.length && !noFit) fitBox(bbox(pts), { pad: 0.2, min: 420, maxK: 2 });
    clearTimeout(flashAmenity.t);
    flashAmenity.t = setTimeout(function () { amenEls.forEach(function (g) { g.classList.remove("flash"); }); }, 4000);
  }
  function setAccess(on, quiet) {
    S.access = on; store("mi-access", on ? "1" : "0");
    syncLayers(); refreshRoute(false); render(true);
    if (!quiet) toast(on ? "Step-free routes on" : "Step-free routes off");
  }
  function selectText(el) { try { var r = document.createRange(); r.selectNodeContents(el); var sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast("Selected. Copy it from here."); } catch (e) {} }
  function syncLayers() {
    $("#layerAmenG").classList.toggle("off", !S.amen);
    $("#layerAccessG").classList.toggle("off", !S.access);
    $("#layerAmen").setAttribute("aria-pressed", String(S.amen));
    $("#layerAccess").setAttribute("aria-pressed", String(S.access));
  }
  function setHash(id) {
    if (ENV === "artifact") return;
    try { history.replaceState(null, "", id ? "#" + id : location.pathname + location.search); } catch (e) {}
  }
  function copyLink(id) {
    var url = location.href.split("#")[0] + (id ? "#" + id : "");
    var done = function () { toast("Link copied"); };
    try {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt && done(); });
    } catch (e) { toast(url); }
  }
  var toastTimer;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  function icsDate(day, m) {
    // IST is UTC+5:30 all year; convert to UTC so every calendar app reads it the same way.
    var parts = day.split("-").map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 0, 0, 0) + (m - 330) * 60000);
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + "00Z";
  }
  function icsText(s) { return String(s || "").replace(/\r\n?/g, "\n").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  function fold(line) { var out = [], i = 0; while (line.length - i > 74) { out.push((i ? " " : "") + line.slice(i, i + 74)); i += 74; } out.push((i ? " " : "") + line.slice(i)); return out.join("\r\n"); }
  function downloadIcs() {
    var list = planList(), d = D();
    if (!list.length) return;
    var stamp = icsDate(d.date, 0).slice(0, 8) + "T000000Z";
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mood Indigo Companion//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Mood Indigo " + d.short];
    list.forEach(function (s) {
      L.push("BEGIN:VEVENT");
      L.push("UID:" + d.date + "-" + s.id + "@moodi-companion");
      L.push("DTSTAMP:" + stamp);
      L.push("DTSTART:" + icsDate(d.date, s.s));
      L.push("DTEND:" + icsDate(d.date, s.e));
      L.push(fold("SUMMARY:" + icsText(s.title)));
      L.push(fold("LOCATION:" + icsText((s.room ? s.room + ", " : "") + s.v.name + ", " + P.venue)));
      L.push(fold("DESCRIPTION:" + icsText([s.subtitle, s.people, s.about, s.chair ? "Chair: " + s.chair : "", "Arrive by " + fmt(s.s - P.arriveBeforeMinutes) + ".", "Check " + P.officialSite + " for changes."].filter(Boolean).join("\n"))));
      L.push("BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT" + (P.arriveBeforeMinutes + 15) + "M", fold("DESCRIPTION:" + icsText("Head to " + s.v.name + " for " + s.title)), "END:VALARM");
      L.push("END:VEVENT");
    });
    L.push("END:VCALENDAR");
    try {
      var blob = new Blob([L.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "moodi-" + d.date + "-my-plan.ics";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast("Calendar file saved. Open it to add your plan.");
    } catch (e) { toast("This browser can't save the calendar file."); }
  }

  /* ------------------------------------------------------------------ */
  /* Header, theme, about                                                */
  /* ------------------------------------------------------------------ */
  function effectiveTheme() {
    var a = document.documentElement.getAttribute("data-theme");
    if (a) return a;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function renderThemeBtn() {
    var dark = effectiveTheme() === "dark", b = $("#themeBtn");
    b.innerHTML = icon(dark ? "sun" : "moon");
    b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", dark ? "#191623" : "#4B2C86");
  }
  /* After the last show: a "That's a wrap" popup whose main button starts the how-to tour. Closing it keeps it closed on this
     device. ?wrap shows it any time (for testing). */
  function festOver() {
    var n = now(), last = DAYS[DAYS.length - 1];
    return n.date > last.date || (n.date === last.date && n.min > last.w1);
  }
  function initWrap() {
    var d = $("#wrapUp"); if (!d) return;
    $("#wrapClose").innerHTML = icon("close");
    var close = function () { store("mi-wrap-2026", "seen"); if (d.close) d.close(); else d.removeAttribute("open"); };
    $("#wrapClose").addEventListener("click", close);
    $("#wrapLook").addEventListener("click", close);
    $("#wrapTour").addEventListener("click", function () { close(); startTour(); });
    d.addEventListener("click", function (e) { if (e.target === d) close(); });
    d.addEventListener("cancel", function () { store("mi-wrap-2026", "seen"); });
    var force = /[?&]wrap\b/.test(location.search);
    if (!force && (!festOver() || store("mi-wrap-2026") === "seen")) return;
    setTimeout(function () { if (d.showModal) { try { d.showModal(); return; } catch (e) {} } d.setAttribute("open", ""); }, 600);
  }
  /* How-to tour: a spotlight on each real control with a short card, Back/Next/Skip, arrow keys and Esc.
     Opens by itself on a first visit during the fest; the ? button and the wrap-up popup bring it back. */
  var TOUR = [
    [null, "Welcome to the Mood Indigo Companion", "What's on now, where it is, and how to walk there. A one-minute look at how it works."],
    ["#days", "Pick a day", "Day 0 to Day 4, 20 to 24 December. On a festival day the app opens on today."],
    ["#mapwrap", "Tap a venue", "Every stage is on a map of the whole campus. Tap one to see what's on there and the walking route. Venues with a show on now sparkle."],
    ["#view3d", "3D or flat map", "Switch between the 3D campus and the flat map. You stay on the same spot at the same zoom."],
    ["#locateBtn", "Where am I?", "Shows your blue dot and takes the map to you. Routes can then start from where you are."],
    [".map-ctrl.tl .select-wrap", "Where your walk starts", "The Main Gate for day visitors, your hostel, or your location. Routes warn you about crowded stages on the way."],
    ["#shelf", "Drag through the day", "Drag the timeline to see any hour, and pinch or scroll to zoom it. On the day it follows the clock, and Now brings you back."],
    [".panel .tabs", "Programme and My plan", "Search artists and events, and tap the bookmark to save a show. My plan flags clashes and can remind you when to start walking."],
    ["themehelp", "Light, dark and help", "Switch the theme here. The ? button brings this tour back any time."],
    [null, "Enjoy the fest", "That's it. Tap anywhere on the map to start."]
  ];
  var tour = { on: false, i: 0, back: null, inert: null };
  function tourRect(el, pad) { var r = el.getBoundingClientRect(); return { x: r.left - pad, y: r.top - pad, w: r.width + 2 * pad, h: r.height + 2 * pad, r: 12 }; }
  function tourTarget(key) {
    if (!key) return null;
    if (key === "themehelp") {
      var a = $("#themeBtn").getBoundingClientRect(), b = $("#aboutBtn").getBoundingClientRect();
      return { x: Math.min(a.left, b.left) - 6, y: Math.min(a.top, b.top) - 6, w: Math.max(a.right, b.right) - Math.min(a.left, b.left) + 12, h: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) + 12, r: 14 };
    }
    var el = document.querySelector(key);
    if (!el || el.hidden || !el.getClientRects().length) return null;
    var t = tourRect(el, 6), vw = window.innerWidth, vh = window.innerHeight;
    // keep big areas (the map) inside the screen
    t.x = Math.max(4, t.x); t.y = Math.max(4, t.y); t.w = Math.min(t.w, vw - t.x - 4); t.h = Math.min(t.h, vh - t.y - 4);
    return t.w > 0 && t.h > 0 ? t : null;
  }
  function placeTour(tg) {
    var hole = $("#tourHole"), card = $("#tourCard"), vw = window.innerWidth, vh = window.innerHeight;
    if (tg) { hole.className = "tour-hole"; hole.style.cssText = "left:" + tg.x + "px;top:" + tg.y + "px;width:" + tg.w + "px;height:" + tg.h + "px;border-radius:" + tg.r + "px"; }
    else { hole.className = "tour-hole none"; hole.style.cssText = "left:" + vw / 2 + "px;top:" + vh / 2 + "px;width:0;height:0"; }
    var cw = Math.min(340, vw - 24); card.style.width = cw + "px";
    var ch = card.offsetHeight, x, y;
    if (!tg) { x = (vw - cw) / 2; y = (vh - ch) / 2; }
    else {
      x = Math.max(12, Math.min(vw - cw - 12, tg.x + tg.w / 2 - cw / 2));
      if (tg.y + tg.h + 14 + ch <= vh - 12) y = tg.y + tg.h + 14;
      else if (tg.y - 14 - ch >= 12) y = tg.y - 14 - ch;
      else y = Math.max(12, Math.min(vh - ch - 12, tg.y + tg.h / 2 - ch / 2)); // big target: card sits over it
    }
    card.style.left = x + "px"; card.style.top = y + "px";
  }
  function showTour(i) {
    var n = TOUR.length; tour.i = i;
    $("#tourStep").textContent = "Step " + (i + 1) + " of " + n;
    $("#tourDots").innerHTML = TOUR.map(function (_, k) { return '<i class="' + (k < i ? "is-done" : k === i ? "is-now" : "") + '"></i>'; }).join("");
    $("#tourTitle").textContent = TOUR[i][1]; $("#tourText").textContent = TOUR[i][2];
    $("#tourBack").hidden = i === 0; $("#tourSkip").hidden = i === n - 1;
    $("#tourNext").textContent = i === n - 1 ? "Start exploring" : "Next";
    placeTour(tourTarget(TOUR[i][0]));
    $("#tourNext").focus({ preventScroll: true });
  }
  function startTour() {
    if (tour.on) return;
    ["#about", "#wrapUp"].forEach(function (s) { var d = $(s); if (d && d.open) { if (d.close) d.close(); else d.removeAttribute("open"); } });
    tour.on = true; tour.back = document.activeElement; $("#tour").hidden = false;
    tour.inert = [].filter.call(document.body.children, function (el) { return el.id !== "tour" && !/^(SCRIPT|STYLE)$/.test(el.tagName) && !el.inert; });
    tour.inert.forEach(function (el) { el.inert = true; });
    showTour(0);
  }
  function endTour() {
    if (!tour.on) return;
    tour.on = false; $("#tour").hidden = true;
    (tour.inert || []).forEach(function (el) { el.inert = false; }); tour.inert = null;
    store("mi-tour", "done");
    if (tour.back && tour.back.focus) { try { tour.back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function tourGo(d) { var j = tour.i + d; if (j >= TOUR.length) endTour(); else if (j >= 0) showTour(j); }
  function initTour() {
    $("#tourNext").addEventListener("click", function () { tourGo(1); });
    $("#tourBack").addEventListener("click", function () { tourGo(-1); });
    $("#tourSkip").addEventListener("click", endTour);
    window.addEventListener("keydown", function (e) {
      if (!tour.on) return;
      if (e.key === "Escape") { e.preventDefault(); endTour(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); tourGo(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); tourGo(-1); }
      else if (e.key === "Tab") {
        var bs = ["#tourSkip", "#tourBack", "#tourNext"].map(function (q) { return $(q); }).filter(function (b) { return !b.hidden; }), at = bs.indexOf(document.activeElement);
        e.preventDefault(); bs[(at + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus();
      }
    }, true);
    window.addEventListener("resize", function () { if (tour.on) showTour(tour.i); });
    // first visit during the fest (after it, the wrap-up popup offers the tour instead)
    var force = /[?&]tour\b/.test(location.search);
    if (force || (!festOver() && store("mi-tour") !== "done" && !SETUP.on)) setTimeout(function () { if (!tour.on && !$("#about").open) startTour(); }, force ? 800 : 2400);
  }
  function openAbout() {
    var d = $("#about");
    if (d.showModal) { try { d.showModal(); return; } catch (e) {} }
    d.setAttribute("open", "");
  }
  function renderClock() {
    var n = now(), d = D(), el = $("#clock"), txt = $("#clockText");
    var mode, html;
    if (n.date === d.date) {
      if (n.min < d.w0) { mode = "today"; html = "Opens " + esc(fmt(d.sessions[0].s)); }
      else if (n.min > d.w1) { mode = "over"; html = "That's a wrap"; }
      else { mode = "live"; html = '<span class="k">Live</span> ' + esc(fmt(n.min)); }
    } else if (n.date < d.date) { mode = "preview"; html = esc(d.short); }
    else { mode = "over"; html = "That's a wrap"; }
    if (el.getAttribute("data-mode") !== mode) el.setAttribute("data-mode", mode);
    if (txt.innerHTML !== html) txt.innerHTML = html;
    var pb = $("#previewBar");
    var showBar = n.date === d.date && !S.follow;
    pb.hidden = !showBar;
    if (showBar) $("#previewText").textContent = "Showing " + fmt(S.t) + ", not now";
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */
  var rq = false, rqForce = false;
  var SCRUB = false; // timeline drag in progress: the list waits for the drag to end
  function render(force) {
    if (force) rqForce = true;
    if (rq) return;
    rq = true;
    requestAnimationFrame(function () {
      rq = false;
      var f = rqForce; rqForce = false;
      renderClock();
      renderShelf();
      renderMapState();
      if (!SCRUB || f) renderPanel(f);
    });
  }

  function tick() {
    if (S.follow && isFestivalDay()) {
      var m = liveMinute();
      if (Math.floor(m) !== Math.floor(S.t)) { S.t = Math.floor(m); render(); }
    }
    renderClock();
    renderShelf();
    if (ME.on && ME.map) renderGeo(); // keep "You're at … On now …" current
    checkReminders();
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  function boot() {
    hydrateIcons(document);
    $("#zoomIn").innerHTML = icon("plus");
    $("#zoomOut").innerHTML = icon("minus");
    $("#zoomReset").innerHTML = icon("fit");
    $("#aboutBtn").innerHTML = icon("info");
    $("#aboutClose").innerHTML = icon("close");
    $("#versionLine").textContent = "Version " + VERSION + ". Programme for " + DAYS.map(function (d) { return d.label; }).join(", ") + ".";
    $("#brandSub").textContent = D().label + ", IIT Bombay";
    if (DAYS.length > 1) {
      var days = $("#days");
      days.hidden = false;
      days.innerHTML = DAYS.map(function (d, i) { return '<button class="chip" type="button" data-day="' + i + '" aria-pressed="' + (i === S.day) + '" aria-label="' + esc(d.label) + '">' + (d.tag ? esc(d.tag) + " <small>" + esc(d.dshort || "") + "</small>" : esc(d.short)) + "</button>"; }).join("");
      days.addEventListener("click", function (e) {
        var b = e.target.closest("[data-day]"); if (!b) return;
        S.day = +b.getAttribute("data-day"); S.selected = null; S.venue = null;
        $$("[data-day]", days).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        $("#brandSub").textContent = D().label + ", IIT Bombay";
        loadPlan(); initialTime(); buildShelf(); drawRoute(null); render(true); scheduleListScroll(true);
      });
    }

    buildMap();
    measure();
    if (mapwrap.clientWidth < 900) $("#legend").open = false;
    home(true);
    buildShelf();
    bindMapInput();
    bindShelf();
    bindPanel();
    bindSheet();

    $("#fromSel").addEventListener("change", function (e) {
      S.from = e.target.value; store("mi-from", S.from);
      refreshRoute(true);
      render(true);
    });
    $("#locateBtn").innerHTML = icon("locate");
    // The locate button takes you to where you are (2D and 3D). GPS is turned off from the x on the location chip.
    $("#locateBtn").addEventListener("click", function () { if (ME.on && ME.fix) goToMe(); else { ME.wantGo = true; if (!ME.on) { store("mi-geo", "1"); startLocate(); } } });
    // Use GPS from the start, unless the visitor turned it off or refused it before.
    if (store("mi-geo") !== "0" && navigator.geolocation && ENV === "web") { startLocate(); ME.auto = true; }
    $("#spotBtn").addEventListener("click", function () {
      S.picking = !S.picking;
      mapwrap.classList.toggle("picking", S.picking);
      renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); }
    });
    $("#geoChip").addEventListener("click", function (e) {
      var b = e.target.closest("[data-geo]"); if (!b) return;
      var a = b.getAttribute("data-geo");
      if (a === "cancel") { S.picking = false; mapwrap.classList.remove("picking"); renderGeo(); }
      else if (a === "pick") { S.picking = true; mapwrap.classList.add("picking"); renderGeo(); }
      else if (a === "stop") stopLocate();
      else if (a === "dismiss") { ME.msg = ""; renderGeo(); }
      else if (a === "here") { var hv = VENUES[b.getAttribute("data-v")]; if (hv) selectVenue(hv.id, true); }
    });
    $("#remindBanner").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.getAttribute("data-rb") === "show") { var id = this.getAttribute("data-id"); hideBanner(); if (id) selectSession(id, { fly: true, scroll: true }); }
      else hideBanner();
    });
    $("#rbClose").innerHTML = icon("close");
    renderGeo();
    if (SETUP.on) { enableSetup(); S.tab = "setup"; drawSetupDots(); var firstT = allTargets().filter(function (t) { return !calibPoints().some(function (p) { return p.id === t.id; }); })[0]; showTarget(firstT ? firstT.id : null, false); }
    $("#layerAmen").addEventListener("click", function () { S.amen = !S.amen; store("mi-amen", S.amen ? "1" : "0"); syncLayers(); });
    $("#layerAccess").addEventListener("click", function () { setAccess(!S.access); });
    syncLayers();
    var ctrls = $(".map-ctrl.tl"), shelfHead = $(".shelf-head");
    // The map toolbar lives in the timeline header, so nothing sits on top of the map itself.
    function placeControls() { if (ctrls.parentNode !== shelfHead) shelfHead.insertBefore(ctrls, $("#nowBtn")); }
    placeControls();
    if (isPhone()) { setSheet("peek", true); requestAnimationFrame(function () { setSheet("peek", true); home(true); }); }
    if (window.matchMedia) { var nq = window.matchMedia("(max-width: 820px)"); if (nq.addEventListener) nq.addEventListener("change", function () { placeControls(); buildShelf(); renderGeo(); render(true); if (isPhone()) setSheet(SHEET.state, true); else { $("#stage").style.removeProperty("--sheet-vis"); } setTimeout(function () { measure(); home(true); }, 50); }); }
    $("#themeBtn").addEventListener("click", function () {
      var next = effectiveTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      store("mi-theme", next);
      renderThemeBtn();
      if (M3 && M3.setTheme) M3.setTheme(next);
    });
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (mq.addEventListener) mq.addEventListener("change", renderThemeBtn);
    }
    renderThemeBtn();
    $("#aboutBtn").addEventListener("click", openAbout);
    $("#helpBtn").innerHTML = icon("help");
    $("#helpBtn").addEventListener("click", startTour);
    initTour();
    initWrap();
    $("#aboutClose").addEventListener("click", function () { var d = $("#about"); if (d.close) d.close(); else d.removeAttribute("open"); });
    $("#about").addEventListener("click", function (e) { if (e.target === this && this.close) this.close(); });

    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        if (S.tab !== "programme") setTab("programme");
        requestAnimationFrame(function () { var q = $("#q"); if (q) { e.preventDefault(); q.focus(); } });
      } else if (e.key === "Escape" && !$("#about").open) {
        if (SETUP.picking) { SETUP.picking = false; mapwrap.classList.remove("picking"); render(true); }
        else if (S.picking) { S.picking = false; mapwrap.classList.remove("picking"); renderGeo(); }
        else if (S.selected) selectSession(S.selected, { toggle: true });
        else if (S.venue) { S.venue = null; drawRoute(null); render(true); }
      }
    });

    // Deep link: #session-id opens that session.
    var h = (location.hash || "").replace(/^#/, "");
    if (h && D().byId[h]) { selectSession(h, { fly: false, scroll: true }); setTimeout(function () { drawRoute(D().byId[h].v, true); }, 60); }
    else { render(true); scheduleListScroll(true); }

    setInterval(tick, 15000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); });
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.type === "open-session" && D().byId[e.data.id]) selectSession(e.data.id, { fly: true, scroll: true });
    });
    tick();

    if (ENV === "web" && "serviceWorker" in navigator && /^https?:$/.test(location.protocol) && window.top === window.self) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
    }
    window.LitFest = window.MoodIndigo = { version: VERSION, state: S, setTime: function (m) { setTime(m, true); }, select: selectSession, fix: function (lat, lon, acc) { ME.on = true; ME.pending = false; onPos({ coords: { latitude: lat, longitude: lon, accuracy: acc || 8 } }); }, remind: function () { var ps = planList()[0]; if (ps) fireReminder(ps, remindAt(ps), true); } };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
