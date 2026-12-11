/* Horizon: the shared engine for every page.
   A page describes its own staging in window.SCENE before loading this file:
     base   path prefix to the img/ folder ('' on the home, '../' on inner pages)
     stage  { name: { k: [[section, x vw, 'o'?], ...], show: [from, to], sky: 1?, beam: 1? } }
            for every element carrying data-el="name"
     sink   [[downFrom, downTo, upFrom, upTo], ...]  sections between which the horizon leaves the picture
     sun    { x: vw, path: [[section, y vh], ...] }
     pass   [{ name, sec, from: [x vw, y vh], to: [...], hz?, fade?, a?, b? }]  things crossing the picture
     nightFrom  index of the section where the star field starts to slide
   An hour can say when its light comes: data-lead (how far below the top of the screen it is, in screens, when the
   sky starts to turn; 0.95 by default) and data-set (where it is when its own light is fully there; 0.42 by default).
     hideNavAtEnd  true when the page ends on the contact card */
(function () {
  var S = window.SCENE || {}, BASE = S.base || '';
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function mixc(a, b, p) { return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * p) + ' ' + Math.round(a[1] + (b[1] - a[1]) * p) + ' ' + Math.round(a[2] + (b[2] - a[2]) * p) + ')'; }
  function num(a, b, p) { return a + (b - a) * p; }
  function clamp(v) { return Math.min(1, Math.max(0, v)); }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

  each('.stars', function (box, k) {
    var r = rng(77 + k * 31), n = k ? 46 : 80, s = '';
    for (var i = 0; i < n; i++) { var z = (k ? 1.6 : 1) + r() * (k ? 2.4 : 1.6); s += '<i style="left:' + (r() * 100).toFixed(2) + '%;top:' + (r() * 100).toFixed(2) + '%;width:' + z.toFixed(1) + 'px;height:' + z.toFixed(1) + 'px;opacity:' + (0.35 + r() * 0.65).toFixed(2) + '"></i>'; }
    box.innerHTML = s;
  });

  /* ---------- the hours of the day ---------- */
  var CREAM = [247, 233, 206], NAVY = [22, 38, 100];
  var T = {
    day: { n: 'day', sky: [24, 62, 144], sea: [16, 46, 120], far: [46, 86, 170], fg: CREAM, hot: [244, 190, 140], sunC: [248, 214, 160], sunO: 1, moon: 0, stars: 0, cDay: 1, cB: 1, cS: 0.62, lB: 1, beam: 0 },
    golden: { n: 'golden', sky: [245, 194, 138], sea: [30, 60, 146], far: [150, 150, 198], fg: NAVY, hot: [176, 68, 26], sunC: [232, 112, 50], sunO: 1, moon: 0, stars: 0, cDay: 1, cB: 1, cS: 1, lB: 1, beam: 0 },
    dusk: { n: 'dusk', sky: [58, 44, 112], sea: [22, 24, 84], far: [40, 34, 100], fg: CREAM, hot: [244, 184, 126], sunC: [214, 90, 50], sunO: 1, moon: 0.7, stars: 0.5, cDay: 0, cB: 0.62, cS: 0.62, lB: 0.56, beam: 1 },
    night: { n: 'night', sky: [11, 20, 60], sea: [6, 12, 42], far: [9, 16, 50], fg: [240, 230, 210], hot: [244, 200, 146], sunC: [214, 90, 50], sunO: 0, moon: 1, stars: 1, cDay: 0, cB: 0.34, cS: 0.62, lB: 0.34, beam: 0 },
    dawn: { n: 'dawn', sky: [247, 228, 202], sea: [52, 84, 166], far: [160, 172, 216], fg: NAVY, hot: [186, 76, 32], sunC: [240, 150, 104], sunO: 0, moon: 0, stars: 0, cDay: 1, cB: 1, cS: 0.7, lB: 1, beam: 0 }
  };
  var LATE = { golden: { sky: [242, 170, 116], sunC: [224, 96, 48], lB: 0.82, beam: 0.9 } };
  var k0;
  for (k0 in (S.states || {})) { T[k0] = T[k0] || { n: k0 }; for (var f0 in S.states[k0]) T[k0][f0] = S.states[k0][f0]; }
  for (k0 in (S.late || {})) LATE[k0] = S.late[k0];
  function late(name) { var o = {}, k; for (k in T[name]) o[k] = T[name][k]; for (k in (LATE[name] || {})) o[k] = LATE[name][k]; return o; }
  /* the sky passes through a real colour between two hours, never through grey */
  var VIA = { 'day>golden': [176, 110, 138], 'golden>night': [96, 52, 104], 'golden>dusk': [150, 86, 112], 'night>dawn': [150, 108, 142], 'dusk>dawn': [150, 108, 142], 'dawn>day': [150, 172, 218], 'dawn>golden': [248, 210, 168] };

  var SUN = S.sun && S.sun.path, SUNX = S.sun ? S.sun.x : 91;
  var PASS = S.pass || [];
  PASS.forEach(function (P) { P.el = document.querySelector('[data-pass="' + P.name + '"]'); });
  var STAGE = S.stage || {}, SINK = S.sink || [];

  var SC = [];
  each('[data-el]', function (n) { var d = STAGE[n.dataset.el]; if (d) SC.push({ el: n, k: d.k, show: d.show || [-1, 99], sky: d.sky, beam: d.beam }); });
  function xAt(k, c) {
    if (c <= k[0][0]) return k[0][1];
    for (var i = 1; i < k.length; i++) if (c < k[i][0]) {
      var t = (c - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
      if (k[i][2] === 'o') t = 1 - Math.pow(1 - t, 3);
      return num(k[i - 1][1], k[i][1], t);
    }
    return k[k.length - 1][1];
  }
  /* the horizon can leave the picture (we look up into the sky) and come back */
  function sinkAt(c) {
    var t = 0;
    for (var i = 0; i < SINK.length; i++) {
      var r = SINK[i];
      if (c >= r[0] && c <= r[3]) { t = c < r[1] ? (c - r[0]) / (r[1] - r[0]) : c < r[2] ? 1 : 1 - (c - r[2]) / (r[3] - r[2]); break; }
    }
    return t * t * (3 - 2 * t);
  }

  var el = {
    sun: document.querySelector('.sun'), moon: document.querySelector('.moon'),
    beam: document.querySelector('.beam'), lamp: document.querySelector('.lamp'), front: document.querySelector('.front'), ghost: document.querySelector('.ghost'),
    starsA: document.querySelectorAll('.stars'),
    footer: document.querySelector('footer'), nav: document.querySelector('.nav'), topfade: document.querySelector('.topfade')
  };
  var JOIN = [], FOLLOW = [];
  var kf = [], secs = [], vh = 0, vw = 0, maxY = 1, footTop = 0, lastY = -1, cache = {};
  function set(k, v, fn) { if (cache[k] !== v) { cache[k] = v; fn(v); } }

  function build() {
    vh = window.innerHeight; vw = window.innerWidth;
    /* guard: whatever the screen, the whole hero stays above the sea */
    var hi = document.querySelector('.hero-in');
    if (hi) {
      hi.style.zoom = 1;
      var hr = hi.getBoundingClientRect(), room = vh * 0.86 - (hr.top + window.scrollY);
      if (hr.height > room) hi.style.zoom = Math.max(0.55, room / hr.height).toFixed(3);
    }
    var sy = window.scrollY, hours = Array.prototype.slice.call(document.querySelectorAll('.hour'));
    maxY = Math.max(1, document.documentElement.scrollHeight - vh);
    kf = [];
    hours.forEach(function (h, i) {
      var top = h.getBoundingClientRect().top + sy, name = h.dataset.time, next = hours[i + 1];
      var a = i === 0 ? 0 : top - vh * +(h.dataset.set || 0.42);
      var b = next ? next.getBoundingClientRect().top + sy - vh * +(next.dataset.lead || 0.95) : maxY;
      kf.push({ y: a, s: T[name], id: i }); kf.push({ y: Math.max(b, a + 1), s: late(name), id: i });
    });
    if (!kf.length) { kf.push({ y: 0, s: T.day, id: 0 }); kf.push({ y: 1, s: T.day, id: 0 }); }
    secs = Array.prototype.map.call(document.querySelectorAll('main section'), function (s, i) {
      var top = s.getBoundingClientRect().top + sy; return { top: top, at: i === 0 ? 0 : top - vh * 0.2 };
    });
    PASS.forEach(function (P) {
      var s = secs[P.sec]; if (!s) return;
      if (P.a !== undefined) { P.y0 = s.top + vh * P.a; P.y1 = s.top + vh * P.b; } else { P.y0 = s.top - vh * 1.6; P.y1 = s.top + vh * 0.1; }
    });
    SC.forEach(function (s) { s.w = s.el.offsetWidth; s.on = null; });
    /* groups joined by a line traced with the scroll (data-join="selector of the points", data-curve for a soft course).
       data-light="selector": each point's item lights up when the line reaches it. Such a group is paced on its points:
       the line starts when the highest one is at data-from of the screen height (0.66) and is complete when the lowest
       one is at data-to (0.78), so it is never drawn out of sight.
       data-dust: a scatter of small stars along the line, denser near it. */
    JOIN = []; FOLLOW = [];
    each('[data-join]', function (g, gi) {
      var dots = g.querySelectorAll(g.dataset.join), box = g.getBoundingClientRect(), pts = Array.prototype.map.call(dots, function (o) {
        var x = o.offsetWidth / 2, y2 = o.offsetHeight / 2, n = o;   /* layout position, unaffected by the reveal animation */
        while (n && n !== g) { x += n.offsetLeft; y2 += n.offsetTop; n = n.offsetParent; }
        return [x, y2];
      });
      var old = g.querySelector('.constel'); if (old) old.remove();
      if (pts.length < 2) return;
      /* which points are joined: one after the other by default; data-links="1-3 1-2 3-5 ..." draws a real constellation,
         each line leaving when the drawing reaches its first point (only when the group is laid across the page) */
      var chain = pts.map(function (q, n) { return [n - 1, n]; }).slice(1), pairs = chain;
      if (g.dataset.links && box.width > box.height) {
        var want = g.dataset.links.trim().split(/\s+/).map(function (w) { var p2 = w.split('-'); return [p2[0] - 1, p2[1] - 1]; }).filter(function (p2) { return pts[p2[0]] && pts[p2[1]]; });
        if (want.length) pairs = want;
      }
      function far(p2) { return Math.sqrt(Math.pow(pts[p2[1]][0] - pts[p2[0]][0], 2) + Math.pow(pts[p2[1]][1] - pts[p2[0]][1], 2)); }
      var j = { top: box.top + sy, rider: g.querySelector('[data-rider]'), from: 0.6, den: Math.max(box.height, vh * +(g.dataset.span || 0.3)) };
      var reach = [], total = 0;   /* reach[n]: how much line has been drawn when point n is reached */
      if (pairs !== chain) {
        var lines = '';
        reach[pairs[0][0]] = 0;
        j.edges = pairs.map(function (p2) {
          var l = far(p2), t0 = reach[p2[0]] === undefined ? total : reach[p2[0]];
          if (reach[p2[1]] === undefined || reach[p2[1]] > t0 + l) reach[p2[1]] = t0 + l;
          total = Math.max(total, t0 + l);
          lines += '<path class="shown" d="M' + pts[p2[0]][0].toFixed(0) + ' ' + pts[p2[0]][1].toFixed(0) + 'L' + pts[p2[1]][0].toFixed(0) + ' ' + pts[p2[1]][1].toFixed(0) + '" style="stroke-dasharray:' + l.toFixed(1) + ';stroke-dashoffset:' + l.toFixed(1) + '"/>';
          return { len: l, t0: t0 };
        });
        g.insertAdjacentHTML('afterbegin', '<svg class="constel" aria-hidden="true">' + lines + '</svg>');
        var drawn = g.querySelectorAll('.constel path');
        j.edges.forEach(function (e2, n) { e2.el = drawn[n]; e2.t0 /= total; e2.dur = e2.len / total; });
      } else {
        var d = 'M' + pts[0][0].toFixed(0) + ' ' + pts[0][1].toFixed(0), across = Math.abs(pts[1][0] - pts[0][0]) > Math.abs(pts[1][1] - pts[0][1]);
        reach[0] = 0;
        for (var i = 1; i < pts.length; i++) {
          var a = pts[i - 1], b = pts[i];
          reach[i] = reach[i - 1] + far([i - 1, i]);
          if (g.hasAttribute('data-curve') && across) {        /* a gentle swell between waypoints set in a row */
            var q = (b[0] - a[0]) / 4, lift = (i % 2 ? -1 : 1) * 16;
            d += 'C' + (a[0] + q).toFixed(0) + ' ' + (a[1] + lift).toFixed(0) + ' ' + (b[0] - q).toFixed(0) + ' ' + (b[1] + lift).toFixed(0) + ' ' + b[0].toFixed(0) + ' ' + b[1].toFixed(0);
          } else d += 'L' + b[0].toFixed(0) + ' ' + b[1].toFixed(0);
        }
        total = reach[reach.length - 1];
        g.insertAdjacentHTML('afterbegin', '<svg class="constel" aria-hidden="true"><defs><mask id="jm' + gi + '" maskUnits="userSpaceOnUse" x="-50" y="-50" width="' + (box.width + 100).toFixed(0) + '" height="' + (box.height + 100).toFixed(0) + '"><path d="' + d + '" stroke="#fff" stroke-width="8"/></mask></defs><path class="shown" d="' + d + '" mask="url(#jm' + gi + ')"/></svg>');
        j.m = g.querySelector('mask path'); j.len = j.m.getTotalLength();
        j.m.style.strokeDasharray = j.len;
      }
      if (g.dataset.light) {
        j.items = Array.prototype.map.call(dots, function (o, n) { var it = o.closest(g.dataset.light) || o; return { el: it, at: reach[n] === undefined ? 1 : reach[n] / total, on: it.classList.contains('lit') }; });
        g.classList.add('lights');
        var lo = Math.min.apply(null, pts.map(function (q2) { return q2[1]; })), hi = Math.max.apply(null, pts.map(function (q2) { return q2[1]; }));
        j.from = +(g.dataset.from || 0.66); j.top += lo; j.den = Math.max(vh * 0.28, hi - lo + (j.from - +(g.dataset.to || 0.78)) * vh);
      }
      var dust = g.querySelector('.dust'); if (dust) dust.remove();
      if (g.hasAttribute('data-dust')) {
        var r = rng(911), ds = '', spread = Math.min(170, box.width * 0.2);
        for (var n2 = 0; n2 < 120; n2++) {
          var pr = pairs[Math.floor(r() * pairs.length)], u2 = r(), z = 0.8 + r() * r() * 2.2;
          var dx = num(pts[pr[0]][0], pts[pr[1]][0], u2) + (r() + r() + r() - 1.5) * spread, dy = num(pts[pr[0]][1], pts[pr[1]][1], u2) + (r() + r() + r() - 1.5) * spread;
          ds += '<i style="left:' + dx.toFixed(0) + 'px;top:' + dy.toFixed(0) + 'px;width:' + z.toFixed(1) + 'px;height:' + z.toFixed(1) + 'px;opacity:' + (0.18 + r() * 0.6).toFixed(2) + '"></i>';
        }
        g.insertAdjacentHTML('afterbegin', '<div class="dust" aria-hidden="true">' + ds + '</div>');
      }
      JOIN.push(j);
    });
    footTop = el.footer ? el.footer.getBoundingClientRect().top + sy : 1e9;
    lastY = -1; cache = {}; render();
  }

  /* how far along the page we are: one unit per section, continuous */
  function camAt(y) {
    var n = secs.length;
    if (n < 2) return 0;
    for (var i = 1; i < n; i++) if (y < secs[i].at) return (i - 1) + (y - secs[i - 1].at) / (secs[i].at - secs[i - 1].at);
    return (n - 1) + (y - secs[n - 1].at) / Math.max(1, secs[n - 1].at - secs[n - 2].at);
  }

  function render() {
    var y = window.scrollY;
    if (y === lastY) return;
    lastY = y;
    var i = 0; while (i < kf.length - 2 && y >= kf[i + 1].y) i++;
    var a = kf[i], b = kf[i + 1], p = clamp((y - a.y) / (b.y - a.y));
    var cross = a.id !== b.id, e = cross ? p * p * (3 - 2 * p) : p, A = a.s, B = b.s, src = cross && p >= 0.5 ? B : A;
    var cam = camAt(y), lift = Math.max(0, y + vh - footTop), sink = sinkAt(cam) * 1.12 * vh, fy = sink - lift;

    var via = cross ? VIA[A.n + '>' + B.n] : null;
    set('sky', via ? (e < 0.5 ? mixc(A.sky, via, e * 2) : mixc(via, B.sky, e * 2 - 1)) : mixc(A.sky, B.sky, e), function (v) { root.style.setProperty('--sky', v); });
    set('sea', mixc(A.sea, B.sea, e), function (v) { root.style.setProperty('--sea', v); });
    set('far', mixc(A.far, B.far, e), function (v) { root.style.setProperty('--far', v); });
    set('fg', mixc(src.fg, src.fg, 0), function (v) { root.style.setProperty('--fg', v); });
    set('hot', mixc(src.hot, src.hot, 0), function (v) { root.style.setProperty('--hot', v); });

    if (el.sun) {
      if (SUN) {
        var sy = SUN[SUN.length - 1][1];
        if (cam <= SUN[0][0]) sy = SUN[0][1];
        else for (var q = 1; q < SUN.length; q++) if (cam < SUN[q][0]) { sy = num(SUN[q - 1][1], SUN[q][1], (cam - SUN[q - 1][0]) / (SUN[q][0] - SUN[q - 1][0])); break; }
        el.sun.style.transform = 'translate3d(' + (SUNX * vw / 100).toFixed(1) + 'px,' + (sy * vh / 100 + sink).toFixed(1) + 'px,0)';
        var sunIn = clamp((sy - 6) / 26);   /* it fades in as it comes down, clear of the menu */
        set('sunO', (num(A.sunO, B.sunO, e) * sunIn).toFixed(3), function (v) { el.sun.style.opacity = v; });
        set('sunC', mixc(A.sunC, B.sunC, e), function (v) { el.sun.style.backgroundColor = v; });
      } else set('sunO', '0', function (v) { el.sun.style.opacity = v; });
    }
    if (el.moon) set('moon', num(A.moon, B.moon, e).toFixed(3), function (v) { el.moon.style.opacity = v; });
    set('stars', num(A.stars, B.stars, e).toFixed(3), function (v) { Array.prototype.forEach.call(el.starsA, function (n) { n.style.opacity = v; }); });
    set('cDay', num(A.cDay, B.cDay, e).toFixed(3), function (v) {
      each('.set.day', function (n) { n.style.opacity = v; }); each('.set.eve', function (n) { n.style.opacity = (1 - v).toFixed(3); });
    });
    set('cS', num(A.cS, B.cS, e).toFixed(2), function (v) { each('.c-big .set.day', function (n) { n.style.filter = 'saturate(' + v + ') brightness(' + (1.07 - (v - 0.62) * 0.18).toFixed(2) + ')'; }); });
    set('cB', num(A.cB, B.cB, e).toFixed(2), function (v) { each('.set.eve', function (n) { n.style.filter = v === '1.00' ? 'none' : 'brightness(' + v + ')'; }); });
    set('lB', num(A.lB, B.lB, e).toFixed(2), function (v) { each('.dim', function (n) { n.style.filter = v === '1.00' ? 'none' : 'brightness(' + v + ') saturate(.8)'; }); });
    if (el.beam) {
      var beam = num(A.beam, B.beam, e);
      set('beam', beam.toFixed(3), function (v) { el.beam.style.opacity = v; if (el.lamp) el.lamp.style.opacity = v; });
      if (beam > 0) el.beam.style.transform = 'rotate(' + (reduce ? 0 : 5 * Math.sin(y * 0.0016)).toFixed(2) + 'deg)';   /* stays level, sways slowly */
    }

    SC.forEach(function (s) {
      var live = cam >= s.show[0] && cam <= s.show[1];
      var px = xAt(s.k, cam) * vw / 100 - s.w / 2, on = live && px > -s.w - 60 && px < vw + 60;
      if (on !== s.on) { s.on = on; s.el.style.visibility = on ? 'visible' : 'hidden'; }
      if (on) s.el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + (s.sky ? sink.toFixed(1) : 0) + 'px,0)';
      if (s.beam && el.ghost) el.ghost.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + fy.toFixed(1) + 'px,0)';
    });
    if (el.front) set('fy', fy.toFixed(1), function (v) { el.front.style.transform = 'translate3d(0,' + v + 'px,0)'; });
    JOIN.forEach(function (j) {
      var t = clamp((y + vh * j.from - j.top) / j.den);
      if (j.items) j.items.forEach(function (it) { if (!it.on && t > 0.03 + it.at * 0.92) { it.on = 1; it.el.classList.add('lit'); } });
      if (j.edges) { j.edges.forEach(function (e2) { e2.el.style.strokeDashoffset = (e2.len * (1 - clamp((t - e2.t0) / e2.dur))).toFixed(1); }); return; }
      j.m.style.strokeDashoffset = (j.len * (1 - t)).toFixed(1);
      if (j.rider) { var pt = j.m.getPointAtLength(j.len * t); j.rider.style.transform = 'translate3d(' + pt.x.toFixed(1) + 'px,' + pt.y.toFixed(1) + 'px,0)'; }
    });
    var last = secs[secs.length - 1];
    if (S.hideNavAtEnd && last && el.nav) set('nav', (1 - clamp((y - (last.top - vh * 0.62)) / (vh * 0.22))).toFixed(2), function (v) {
      el.nav.style.opacity = v; if (el.topfade) el.topfade.style.opacity = v; el.nav.style.pointerEvents = v < 0.3 ? 'none' : ''; el.nav.style.visibility = +v === 0 ? 'hidden' : '';
    });
    /* the stars slide past at two depths */
    var ns = secs[S.nightFrom || 0];
    if (ns) {
      var into = Math.max(0, y - (ns.top - vh));
      Array.prototype.forEach.call(el.starsA, function (n) { n.style.transform = 'translate3d(0,' + (-into * +n.dataset.depth).toFixed(1) + 'px,0)'; });
    }

    if (!reduce) PASS.forEach(function (P) {
      if (!P.el || P.y0 === undefined) return;
      var t = (y - P.y0) / (P.y1 - P.y0), on = t > 0 && t < 1;
      if (on !== P.on) { P.on = on; P.el.style.visibility = on ? 'visible' : 'hidden'; }
      if (!on) return;
      var x = (num(P.from[0], P.to[0], t) * vw / 100).toFixed(1) + 'px';
      var yy = P.hz ? '0' : (num(P.from[1], P.to[1], t) * vh / 100).toFixed(1) + 'px';
      P.el.style.transform = 'translate3d(' + x + ',' + yy + ',0)';
      if (P.fade) P.el.style.opacity = Math.sin(t * Math.PI).toFixed(2);
    });
  }

  /* every illustration is a PNG in img/, named by its slot (data-img) */
  var slots = {};
  each('[data-img]', function (n) { (slots[n.dataset.img] = slots[n.dataset.img] || []).push(n); });
  function load(name, nodes) {
    var im = new Image();
    im.onload = function () {
      var url = 'url("' + im.src + '")', ratio = im.naturalWidth + ' / ' + im.naturalHeight;
      nodes.forEach(function (n) {
        if (n.classList.contains('far')) {            /* far islands: a flat silhouette that takes the colour of the hour */
          var fm = url + ' 0 100% / contain no-repeat';
          n.style.cssText += ';background:var(--far);-webkit-mask:' + fm + ';mask:' + fm;
          n.style.aspectRatio = ratio; n.style.height = 'auto';
          return;
        }
        if (n.classList.contains('cloud')) {          /* clouds: day print, plus the same silhouette printed in blue for evening */
          var fit = ' no-repeat 50% 100% / contain';
          n.innerHTML = '<div class="set day" style=\'background:' + url + fit + '\'></div><div class="set eve" style=\'isolation:isolate;background:' + url + fit + ',rgb(84 116 232);background-blend-mode:multiply;-webkit-mask:' + url + fit + ';mask:' + url + fit + '\'></div>';
          n.classList.add('has-img'); n.style.aspectRatio = ratio;
          return;
        }
        var centre = n.classList.contains('orb') || n.hasAttribute('data-centre');
        n.innerHTML = '<img alt="" src="' + im.src + '" style="display:block;width:100%;height:100%;object-fit:contain;object-position:50% ' + (centre ? '50%' : '100%') + '">';
        n.classList.add('has-img');
        var host = n.closest('[data-fit]') || (n.classList.contains('pass') || n.classList.contains('boat') ? n : null);
        if (host) { host.style.aspectRatio = ratio; host.classList.add('has-img'); }
        if (name === 'phare' && el.ghost) { el.ghost.style.aspectRatio = ratio; root.style.setProperty('--lx', '42.7%'); root.style.setProperty('--ly', '12.6%'); }
      });
      cache = {}; build(); settle();
    };
    im.onerror = function () {   /* not drawn yet: use the stand-in if the slot names one, otherwise leave the slot out */
      var again = {};
      nodes.forEach(function (n) { var f = n.dataset.fallback; if (f && f !== name) (again[f] = again[f] || []).push(n); else n.classList.add('no-img'); });
      Object.keys(again).forEach(function (f) { load(f, again[f]); });
    };
    im.src = BASE + 'img/' + name + '.png';
  }
  Object.keys(slots).forEach(function (name) { load(name, slots[name]); });

  /* a drawing that arrives late moves the page: the reveal points are measured again */
  var st0;
  function settle() { clearTimeout(st0); st0 = setTimeout(function () { if (window.ScrollTrigger && ScrollTrigger.refresh) ScrollTrigger.refresh(); }, 200); }

  /* first paint: the colours of the opening hour are set at once, without the cross-fade */
  root.style.transition = 'none';
  build();
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.style.transition = ''; }); });
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(build, 180); });
  window.addEventListener('load', build);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);

  /* forms: same Make scenarios and same field names as the previous site */
  var HOOKS = {
    contact: 'https://hook.eu2.make.com/eniercavl9bkj6a6wk2r9nt4v1bv2dl7',
    catalogue: 'https://hook.eu2.make.com/s1y8limio4espkvnnwkdankkrtp4j15k',
    apport: 'https://hook.eu2.make.com/algltvivh3u7br1nbrfubdmn2lm73oj3'
  };
  each('form[data-form]', function (f) {
    var kind = f.dataset.form;
    f.setAttribute('novalidate', '');
    f.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('bad'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      function val(n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; }
      var ok = true;
      Array.prototype.forEach.call(f.querySelectorAll('[required]'), function (el) {
        var v = el.value.trim(), good = !!v && (el.type !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
        el.classList.toggle('bad', !good); if (!good) ok = false;
      });
      if (!ok) { var first = f.querySelector('.bad'); if (first) first.focus(); return; }
      var btn = f.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Envoi en cours...'; }
      var p;
      if (kind === 'catalogue') p = { form: 'catalogue-agents-ia', nom: val('nom'), email: val('email'), telephone: val('tel') };
      else if (kind === 'apport') p = { form: 'apport-affaires', nom: val('nom'), email: val('email'), telephone: val('telephone'), entreprise: val('entreprise'), contact_personne: val('contact_personne'), description: val('description') };
      else p = { nom: val('nom'), prenom: '', email: val('email'), telephone: '', entreprise: '', description: val('projet') };
      var q = new URLSearchParams(window.location.search), w = window.innerWidth;
      p.page = window.location.pathname;
      p.device = w <= 767 ? 'mobile' : w <= 1024 ? 'tablette' : 'desktop';
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (k) { p[k] = q.get(k) || ''; });
      p.timestamp = new Date().toISOString();
      function done() {
        if (kind === 'catalogue') { if (btn) btn.textContent = 'Catalogue envoyé'; }
        else window.location.href = BASE + 'merci/';
      }
      fetch(HOOKS[kind] || HOOKS.contact, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).then(done).catch(done);
    });
  });

  /* sheets that open over the page (data-open="id of the dialog") */
  var lenis = null;
  each('[data-open]', function (b) {
    var dlg = document.getElementById(b.dataset.open);
    if (!dlg) return;
    b.addEventListener('click', function () {
      dlg.showModal(); if (lenis) lenis.stop();
      if (window.gsap && !reduce) gsap.fromTo(dlg, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'expo.out' });
    });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg || ev.target.closest('[data-close]')) dlg.close(); });
    dlg.addEventListener('close', function () { if (lenis) lenis.start(); });
  });

  if (!window.gsap || !window.ScrollTrigger || reduce) { window.addEventListener('scroll', render, { passive: true }); return; }
  gsap.registerPlugin(ScrollTrigger);
  gsap.ticker.add(render);

  if (window.Lenis) {
    lenis = new Lenis({ lerp: 0.18, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  function jumpTo(t, instant) {
    var to = t.id === 'top' ? 0 : Math.max(0, t.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.16);
    function go() { if (lenis) lenis.scrollTo(to, { immediate: true, force: true }); else window.scrollTo(0, to); ScrollTrigger.update(); lastY = -1; render(); }
    if (instant) { go(); return; }
    gsap.timeline()
      .to('.veil', { autoAlpha: 1, duration: 0.32, ease: 'power2.in' })
      .add(go)
      .to('.veil', { autoAlpha: 0, duration: 0.6, ease: 'power2.out' }, '+=0.1');
  }
  /* in-page links cut to their section through a short fade, no racing scroll */
  each('a[href^="#"]', function (a) {
    a.addEventListener('click', function (ev) {
      var t = document.querySelector(a.getAttribute('href'));
      if (!t) return;
      ev.preventDefault(); jumpTo(t);
    });
  });
  /* arriving from another page on a section (…/#contact) */
  if (location.hash.length > 1) window.addEventListener('load', function () {
    var t = document.querySelector(location.hash); if (t) setTimeout(function () { build(); jumpTo(t, true); }, 60);
  });

  function split(node, cls) {
    var out = [];
    (function walk(n0) {
      Array.prototype.slice.call(n0.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = cls;
            var i = document.createElement('span'); i.textContent = part;
            w.appendChild(i); frag.appendChild(w); out.push(i);
          });
          n0.replaceChild(frag, n);
        } else if (n.nodeType === 1) walk(n);
      });
    })(node);
    return out;
  }
  var tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  var lw = document.querySelector('[data-load-words]');
  if (lw) tl.from(split(lw, 'w'), { yPercent: 115, duration: 1.2, stagger: 0.1 }, 0.2);
  if (document.querySelector('[data-load-fade]')) tl.from('[data-load-fade]', { y: 30, autoAlpha: 0, duration: 0.8, stagger: 0.12 }, 0.6);
  tl.from('.nav .brand, .nav li', { y: -20, autoAlpha: 0, duration: 0.5, stagger: 0.05 }, 0.6);

  each('[data-words]', function (n) {
    gsap.from(split(n, 'w'), { yPercent: 115, duration: +(n.dataset.dur || 1.15), ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: n, start: n.dataset.at || 'top 82%' } });   /* data-at, data-dur: an earlier or slower entrance */
  });
  each('[data-fade]', function (n) {
    gsap.from(n, { y: 40, autoAlpha: 0, duration: +(n.dataset.dur || 0.8), ease: 'expo.out', scrollTrigger: { trigger: n, start: n.dataset.at || 'top 86%' } });
  });
  each('[data-seq]', function (n) {   /* one after the other */
    gsap.from(n, { autoAlpha: 0, y: 44, duration: 0.7, ease: 'expo.out', scrollTrigger: { trigger: n, start: 'top 84%' } });
  });
  each('[data-rise]', function (n) {
    gsap.from(n.children, { y: 50, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: n, start: 'top 86%' } });
  });
  each('[data-side]', function (n) {  /* comes in from the left or the right */
    gsap.from(n, { x: n.dataset.side === 'l' ? -50 : 50, autoAlpha: 0, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: n, start: 'top 84%' } });
  });
  /* which chapter are we reading: highlights the matching entry of a side index (data-spy="selector of the links") */
  each('[data-spy]', function (rail) {
    var links = rail.querySelectorAll('a');
    Array.prototype.forEach.call(links, function (a) {
      var t = document.querySelector(a.getAttribute('href')); if (!t) return;
      ScrollTrigger.create({ trigger: t, start: 'top 55%', end: 'bottom 55%', onToggle: function (st) { if (st.isActive) { Array.prototype.forEach.call(links, function (o) { o.classList.toggle('on', o === a); }); } } });
    });
  });
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
})();
