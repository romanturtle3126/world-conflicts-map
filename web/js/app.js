/* World Conflicts Map (Ukraine + Middle East) - vanilla JS, no build step. Runs as a web page (GitHub Pages) and inside the Android app (Capacitor). */
(function () {
  "use strict";

  /* ---------- Data source: live GitHub Pages copy → saved copy → copy bundled in the app ---------- */
  var PAGES = "https://romanturtle3126.github.io/world-conflicts-map/";
  var CAP = window.Capacitor;
  var NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  var params = new URLSearchParams(location.search);
  var REMOTE = NATIVE || params.get("remote") === "1" ? PAGES : "";
  var STALE_MS = 30 * 60 * 1000;

  var STATUS = { CONFIRMED: "CONFIRMED", ONE_PARTY: "ONE PARTY", DISPUTED: "DISPUTED", UNVERIFIED: "UNVERIFIED" };
  var TYPE_NAME = { missile: "missile", drone: "drone", airstrike: "air strike", artillery: "shelling", energy: "energy", "deep-strike": "deep strike", frontline: "front line", claim: "claim", ceasefire: "humanitarian", naval: "naval", ground: "ground fighting", diplomacy: "diplomacy", unrest: "unrest", other: "other" };
  var CATS = { casualties: "CASUALTIES", humanitarian: "DISPLACEMENT & HUMANITARIAN", equipment: "EQUIPMENT", shootdowns: "SHOOTDOWNS", territory: "TERRITORY", diplomacy: "DIPLOMACY", economy: "OIL, SHIPPING & ECONOMY", other: "OTHER" };
  var PREC = { city: "city", approx: "approximate", oblast: "region only" };
  function statusText(k) { return (S.cfg && S.cfg.statusText && S.cfg.statusText[k]) || ""; }
  function hlSet(cfg) { return new Set([].concat(cfg.highlight || [])); }

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : "#"; }
  function badge(st) { return '<span class="badge b-' + esc(st) + '">' + esc(STATUS[st] || st) + "</span>"; }
  function fmtDate(d) { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function fmtStamp(s) { var t = new Date(s); return isNaN(t) ? String(s) : t.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  function fmtMS(sec) { sec = Math.max(0, Math.round(+sec || 0)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function localDay() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  var S = { maps: [], cfg: null, doc: null, from: "", fetchedAt: 0, srcById: {}, groups: new Set(), newIds: new Set(), updIds: new Set(), heads: null, podcast: null, spot: new Set(), loading: false, failed: false };
  var GROUP = {}; // region id -> group
  function groupOf(e) { return GROUP[e.region] || { id: "x", label: e.region, color: "#9ca3af" }; }

  /* ---------- Loading ---------- */
  function fetchJSON(url, opts) {
    var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    return fetch(url, Object.assign({ cache: "no-store", signal: ctl && ctl.signal }, opts || {}))
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .finally(function () { if (t) clearTimeout(t); });
  }
  function laneById(id) { return ((S.doc && S.doc.lanes) || []).filter(function (l) { return l.id === id; })[0]; }
  function looksLikeData(d) { return d && Array.isArray(d.events) && d.events.length && d.meta && d.meta.lastUpdated && Array.isArray(d.sources); }
  function stampOf(d) { var t = Date.parse((d && d.meta && d.meta.lastUpdated) || ""); return isNaN(t) ? 0 : t; }
  function loadOne(path, ok) {
    var key = "cache:" + path;
    var live = fetchJSON(REMOTE + path + (REMOTE ? "?t=" + Date.now() : "")).then(function (d) { if (!ok(d)) throw new Error("bad data"); return d; });
    return live.then(function (d) { store(key, { doc: d, at: Date.now() }); return { doc: d, from: "live" }; }, function () {
      var saved = store(key);
      var bundled = REMOTE ? fetchJSON(path).then(function (d) { return ok(d) ? d : null; }, function () { return null; }) : Promise.resolve(null);
      return bundled.then(function (b) {
        var s = saved && ok(saved.doc) ? saved.doc : null;
        if (s && (!b || stampOf(s) >= stampOf(b))) return { doc: s, from: "saved" };
        if (b) return { doc: b, from: "built-in" };
        throw new Error("No data yet. Connect to the internet and tap ⟳.");
      });
    });
  }

  var SPLASH_T0 = Date.now();
  function boot() {
    initTabs(); initPanZoom(); initSheet(); initStatPage(); initReplay(); initRefresh(); initLinks(); initBack(); initModal(); initSearch();
    fetchJSON("maps.json").then(function (m) {
      S.maps = m.maps;
      var want = params.get("map") || store("map") || S.maps[0].id;
      setCfg(S.maps.filter(function (x) { return x.id === want; })[0] || S.maps[0]);
      var sw = $("#mapswitch");
      if (S.maps.length > 1) {
        sw.hidden = false;
        sw.innerHTML = S.maps.map(function (x) { return '<button role="tab" data-map="' + esc(x.id) + '">' + esc(x.name) + "</button>"; }).join("");
        var mark = function () { $$("#mapswitch button").forEach(function (b) { var on = b.dataset.map === S.cfg.id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); }); };
        mark();
        $$("#mapswitch button").forEach(function (b) {
          b.onclick = function () {
            if (b.dataset.map === S.cfg.id || S.loading) return;
            setCfg(S.maps.filter(function (x) { return x.id === b.dataset.map; })[0]); store("map", S.cfg.id); mark();
            var si = $("#search"); if (si) si.value = ""; var sr = $("#searchresults"); if (sr) { sr.hidden = true; sr.innerHTML = ""; }
            S.doc = null; S.heads = null; S.podcast = null; S.spot = new Set(); S.failed = false; geo = null; vb = null; selId = null; stop();
            if (route().ev) nav(route().tab, null, true);
            refresh(false);
          };
        });
      }
      applyRoute();
      checkUpdate(false);
      return refresh(false);
    }).catch(function (e) { $("#updated").textContent = "Failed to start: " + e.message; });
  }
  function setCfg(cfg) {
    S.cfg = cfg; GROUP = {};
    cfg.groups.forEach(function (g) { g.regions.forEach(function (r) { GROUP[r] = g; }); });
  }

  function refresh(manual) {
    if (S.loading) return Promise.resolve();
    S.loading = true; $("#refresh").classList.add("spin");
    var oldStamp = stampOf(S.doc), first = !S.doc;
    var cfgNow = S.cfg;
    if (cfgNow.feed) loadOne(cfgNow.feed, function (d) { return d && Array.isArray(d.items); }).then(function (r) { if (S.cfg === cfgNow) { S.heads = r.doc; if (S.doc) renderFeed(); } }, function () {});
    loadOne("data/podcast.json", function (d) { return d && Array.isArray(d.episodes); }).then(function (r) { if (S.cfg === cfgNow) { S.podcast = r.doc; if (S.doc) renderFeed(); } }, function () {});
    return Promise.all([loadOne(S.cfg.data, looksLikeData), loadGeo(S.cfg)])
      .then(function (r) {
        S.doc = r[0].doc; S.from = r[0].from; S.fetchedAt = Date.now(); S.failed = r[0].from !== "live" && (!!REMOTE || manual);
        var before = S.newIds.size;
        markNew();
        if (first || manual || stampOf(S.doc) !== oldStamp) renderAll(first);
        else renderUpdated();
        if (manual) {
          var n = S.newIds.size - before;
          toast(S.from === "live" ? (n > 0 ? n + " NEW EVENT" + (n > 1 ? "S" : "") : "UP TO DATE") : "OFFLINE · " + (S.from === "saved" ? "SAVED" : "BUILT-IN") + " COPY");
        }
      })
      .catch(function (e) { $("#updated").textContent = e.message; S.failed = true; renderStale(); if (manual) toast("COULD NOT REFRESH"); })
      .finally(function () { S.loading = false; $("#refresh").classList.remove("spin"); });
  }
  // Events not seen on a previous visit get a NEW tag and a cyan glow for this session.
  // Also remembers a fingerprint of each event so corrected events show as UPDATED.
  function fp(e) { var s = JSON.stringify([e.status, e.title, e.caption, e.lat, e.lon, e.sources.length, e.claims, e.numbers]), h = 0; for (var k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) | 0; return h; }
  function markNew() {
    var key = "seen:" + S.cfg.id, seen = store(key), fkey = "fp:" + S.cfg.id, old = store(fkey), ids = S.doc.events.map(function (e) { return e.id; }), now = {};
    if (Array.isArray(seen)) { var set = new Set(seen); ids.forEach(function (id) { if (!set.has(id)) S.newIds.add(id); }); }
    S.doc.events.forEach(function (e) { now[e.id] = fp(e); if (old && old[e.id] != null && old[e.id] !== now[e.id]) S.updIds.add(e.id); });
    store(key, ids); store(fkey, now);
  }
  function tags(i) {
    return (S.newIds.has(i.id) ? '<span class="new">NEW</span>' : S.updIds.has(i.id) ? '<span class="new upd">UPDATED</span>' : "");
  }
  // Source quality: read in full / snippet only / posted on X or Telegram.
  function isSocial(u) { return /^https?:\/\/(www\.)?(x\.com|twitter\.com|t\.me)\//i.test(u || ""); }
  function quality(i) {
    var soc = i.sources.filter(function (s) { return isSocial((S.srcById[s.id] || s).url); }).length, q = [];
    if (i.read === "full") q.push('<span class="q q-full">READ IN FULL</span>');
    if (i.read === "snippet") q.push('<span class="q q-snip">SNIPPET ONLY</span>');
    if (soc && soc === i.sources.length) q.push('<span class="q q-x">ONLY ON X / TELEGRAM</span>');
    else if (soc) q.push('<span class="q q-x2">ALSO ON X / TELEGRAM</span>');
    return q.length ? '<div class="qrow">' + q.join("") + "</div>" : "";
  }
  function renderStale() {
    var b = $("#stale"); if (!b || !S.cfg) return;
    var msg = "";
    if (S.failed) msg = "Couldn't refresh. " + (S.doc ? "You're seeing the copy saved on this device, last updated " + fmtStamp(S.doc.meta.lastUpdated) + "." : "No data saved yet.");
    else if (S.doc) {
      var h = (Date.now() - stampOf(S.doc)) / 36e5;
      if (h > 36) msg = "Data is " + (h < 72 ? Math.round(h) + " hours" : Math.round(h / 24) + " days") + " old. " + (S.cfg.staleNote || "The daily update may have stopped.");
    }
    b.textContent = msg; b.hidden = !msg;
  }

  function renderAll(first) {
    S.srcById = {};
    S.doc.sources.forEach(function (s) { S.srcById[s.id] = s; });
    S.groups = new Set((store("groups:" + S.cfg.id) || []).filter(function (g) { return S.cfg.groups.some(function (x) { return x.id === g; }); }));
    document.title = S.cfg.title;
    $("#zfit").setAttribute("aria-label", S.cfg.fitLabel || "Fit map");
    renderUpdated(); renderChips(); drawMap(first); renderPresets(); setupReplay(); renderFeed(); renderStats();
    var swait = Math.max(0, 900 - (Date.now() - SPLASH_T0));
    setTimeout(function () { var sp = $("#splash"); if (sp) { sp.classList.add("done"); setTimeout(function () { sp.remove(); }, 500); } }, swait);
    applyRoute();
  }
  function renderUpdated() {
    var tag = S.from === "live" ? "" : ' · <span class="off">OFFLINE</span>';
    var d = new Date(S.doc.meta.lastUpdated);
    var mon = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    var hh = d.getHours(), ap = hh >= 12 ? "PM" : "AM"; hh = hh % 12 || 12;
    var mm = ("0" + d.getMinutes()).slice(-2);
    $("#updated").innerHTML = "Updated " + mon + " " + d.getDate() + ", " + hh + ":" + mm + " " + ap;
    renderStale();
  }
  function toast(msg) {
    var t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; $("#app").appendChild(t); }
    t.textContent = msg; t.classList.add("show"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ---------- Routing (#/map, #/feed, #/stats, #/map/<event id>). Android Back walks this history. ---------- */
  var TABS = ["map", "feed", "stats", "settings"];
  function route() { var m = (location.hash || "").replace(/^#\/?/, "").split("/"); return { tab: TABS.indexOf(m[0]) >= 0 ? m[0] : "map", ev: m[1] ? decodeURIComponent(m[1]) : null }; }
  var flyNext = false;
  function nav(tab, ev, replace, fly) {
    hideClusterPick();
    var h = "#/" + tab + (ev ? "/" + encodeURIComponent(ev) : "");
    flyNext = !!fly;
    if (location.hash === h) return applyRoute();
    var depth = (history.state && history.state.depth) || 0;
    if (replace) history.replaceState({ depth: depth }, "", h); else history.pushState({ depth: depth + 1 }, "", h);
    applyRoute();
  }
  var curTab = null;
  function applyRoute() {
    var r = route();
    $$("#tabs button").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === r.tab); });
    $$(".tab").forEach(function (t) { t.classList.toggle("active", t.id === "tab-" + r.tab); });
    $("#chips").hidden = r.tab === "stats" || r.tab === "settings";
    var sw2 = $("#searchwrap"); if (sw2) sw2.hidden = r.tab === "stats" || r.tab === "settings";
    if (r.tab !== curTab) { curTab = r.tab; if (r.tab === "stats") animateBars(); if (r.tab === "settings") renderSettings(); if (r.tab === "map" && gMk) requestAnimationFrame(function () { if (S.needFit) { vb = boxTarget(HOME); S.needFit = false; } setVB(); }); }
    if (r.ev && S.doc) showIncident(r.ev, flyNext); else hideSheet();
    flyNext = false;
  }
  function initTabs() {
    $$("#tabs button").forEach(function (b) { b.onclick = function () { var r = route(); if (r.tab !== b.dataset.tab || r.ev) nav(b.dataset.tab, null, false); }; });
    window.addEventListener("popstate", applyRoute);
    if (!location.hash) history.replaceState({ depth: 0 }, "", "#/map");
  }
  function initBack() {
    var App = NATIVE && CAP.Plugins && CAP.Plugins.App;
    if (!App) return;
    App.addListener("backButton", function (e) {
      if (!$("#modal").hidden) return closeModal();
      if (e && e.canGoBack) history.back(); else App.exitApp();
    });
    App.addListener("resume", function () { if (Date.now() - S.fetchedAt > STALE_MS) refresh(false); });
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.cfg && Date.now() - S.fetchedAt > STALE_MS) refresh(false); });
  function initLinks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || !/^https?:/i.test(a.getAttribute("href"))) return;
      e.stopPropagation();
      if (!NATIVE) { a.target = "_blank"; a.rel = "noopener"; return; }
      e.preventDefault();
      // Spotify links go to the system (Android hands them to the Spotify app, keeping the
      // timestamp): the Map Room show is library-only on Aaron's account, so Spotify's web
      // player cannot serve it in an in-app browser.
      var W = window.WarUpdate;
      if (W && W.openExternal && /^https:\/\/open\.spotify\.com\//i.test(a.href)) { try { W.openExternal(a.href); return; } catch (err) { /* fall through to the in-app browser */ } }
      var B = CAP.Plugins && CAP.Plugins.Browser;
      if (B && B.open) B.open({ url: a.href, toolbarColor: "#0c0e12" }).catch(function () { location.href = a.href; });
      else location.href = a.href;
    }, true);
  }

  /* ---------- Chips (by front) ---------- */
  function passes(e) { return !S.groups.size || S.groups.has(groupOf(e).id); }
  function renderChips() {
    var h = '<button class="chip' + (S.groups.size ? "" : " on") + '" data-g=""><span class="d"></span>All</button>';
    S.cfg.groups.forEach(function (g) {
      h += '<button class="chip' + (S.groups.has(g.id) ? " on" : "") + '" data-g="' + esc(g.id) + '" style="--c:' + esc(g.color) + '" aria-pressed="' + S.groups.has(g.id) + '"><span class="d"></span>' + esc(g.label) + "</button>";
    });
    var el = $("#chips"), sl = el.scrollLeft;
    el.innerHTML = h; el.scrollLeft = sl; el.classList.toggle("filtered", S.groups.size > 0);
    $$("#chips .chip").forEach(function (c) {
      c.onclick = function () {
        var g = c.dataset.g;
        if (!g) S.groups.clear(); else if (S.groups.has(g)) S.groups.delete(g); else S.groups.add(g);
        if (S.groups.size === S.cfg.groups.length) S.groups.clear();
        store("groups:" + S.cfg.id, Array.from(S.groups));
        clearSpot(); renderChips(); applyDay(true); renderFeed();
      };
    });
  }

  /* ---------- Map ---------- */
  var svg = $("#map"), gMk, gClu, gLbl, geo = null, geoFor = null, vb = null, FULL, HOME, PRJ, marks = [], gridLbls = [], clusters = [], selId = null, lastS = 0, lastPx = 1;
  var NS = "http://www.w3.org/2000/svg";
  function P(lon, lat) { return [(lon - PRJ.lon0) * PRJ.kx, (PRJ.lat0 - lat) * PRJ.ky]; }
  function rect(b) { var a = P(b.minLon, b.maxLat), c = P(b.maxLon, b.minLat); return { x: a[0], y: a[1], w: c[0] - a[0], h: c[1] - a[1] }; }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function loadGeo(cfg) { if (geo && geoFor === cfg.geo) return Promise.resolve(geo); return fetchJSON(cfg.geo, { cache: "default" }).then(function (g) { geo = g; geoFor = cfg.geo; return g; }); }
  function pathOf(rings) { return rings.map(function (r) { return "M" + r.map(function (p) { var q = P(p[0], p[1]); return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join("L") + "Z"; }).join(""); }
  function inRing(pt, ring) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) { var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; }

  function drawMap(first) {
    var cfg = S.cfg; PRJ = cfg.projection; FULL = rect(cfg.bounds); HOME = rect(cfg.home);
    if (!vb) { vb = Object.assign({}, HOME); S.needFit = true; }
    svg.innerHTML = "";
    var defs = el("defs", {}, svg), pat = el("pattern", { id: "hatch", patternUnits: "userSpaceOnUse", width: 1.6, height: 1.6, patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 1.6, height: 1.6, fill: "#0e1626" }, pat); el("line", { x1: 0, y1: 0, x2: 0, y2: 1.6, stroke: "#22324d", "stroke-width": 0.7 }, pat);
    el("rect", { x: FULL.x - 600, y: FULL.y - 600, width: FULL.w + 1200, height: FULL.h + 1200, class: "sea" }, svg);
    // graticule
    var gs = cfg.grid || 3, d = "", lons = [], lats = [];
    for (var lo = Math.ceil((cfg.bounds.minLon - 9) / gs) * gs; lo <= cfg.bounds.maxLon + 9; lo += gs) { var a = P(lo, cfg.bounds.maxLat + 6), b = P(lo, cfg.bounds.minLat - 6); d += "M" + a[0] + "," + a[1] + "V" + b[1]; lons.push(lo); }
    for (var la = Math.ceil((cfg.bounds.minLat - 6) / gs) * gs; la <= cfg.bounds.maxLat + 6; la += gs) { var c1 = P(cfg.bounds.minLon - 9, la), c2 = P(cfg.bounds.maxLon + 9, la); d += "M" + c1[0] + "," + c1[1] + "H" + c2[0]; lats.push(la); }
    el("path", { d: d, class: "grid" }, svg);
    var HL = hlSet(cfg);
    geo.countries.filter(function (c) { return !HL.has(c.a3); }).forEach(function (c) { el("path", { d: pathOf(c.rings), class: "land" }, svg); });
    geo.countries.filter(function (c) { return HL.has(c.a3); }).forEach(function (c) { el("path", { d: pathOf(c.rings), class: "ua" }, svg); });
    (cfg.occupied || []).forEach(function (o) {
      var rings = [];
      if (o.area) (geo.areas || []).forEach(function (a) { if (a.name === o.area) rings = rings.concat(a.rings); });
      else geo.countries.forEach(function (c) { if (HL.has(c.a3)) rings = rings.concat(c.rings.filter(function (r) { return inRing(o.inside, r); })); });
      if (rings.length) el("path", { d: pathOf(rings), class: "occ" }, svg);
    });
    // Lanes (e.g. shipping lanes): animated dashed lines in their status colour; tap for details.
    S.laneEls = [];
    var gLane = el("g", {}, svg);
    ((S.doc && S.doc.lanes) || []).forEach(function (l) {
      var d = "M" + l.points.map(function (p) { var q = P(p[0], p[1]); return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join("L");
      var w = el("g", { class: "lane", "data-id": l.id }, gLane);
      el("path", { d: d, class: "lh" }, w); el("path", { d: d, class: "lv", stroke: l.color }, w);
      el("title", {}, w).textContent = l.name;
      S.laneEls.push(w);
    });
    gLbl = el("g", {}, svg);
    (cfg.countryLabels || []).forEach(function (l) { var p = P(l[1], l[2]); el("text", { x: p[0], y: p[1], class: "clbl" }, gLbl).textContent = l[0]; });
    (cfg.occupied || []).forEach(function (o) { var p = P(o.at[0], o.at[1]); el("text", { x: p[0], y: p[1], class: "olbl" }, gLbl).textContent = o.label; });
    (cfg.seaLabels || []).forEach(function (l) { var p = P(l[1], l[2]); el("text", { x: p[0], y: p[1], class: "slbl" }, gLbl).textContent = l[0]; });
    var gCity = el("g", {}, svg); S.cityEls = [];
    (cfg.cities || []).forEach(function (c) { var p = P(c[1], c[2]); S.cityEls.push({ x: p[0], y: p[1], dot: el("circle", { cx: p[0], cy: p[1], class: "cdot" }, gCity), t: el("text", { class: "cty" }, gCity) }); S.cityEls[S.cityEls.length - 1].t.textContent = c[0]; });
    gridLbls = [];
    lons.forEach(function (lo) { gridLbls.push({ k: "lon", v: P(lo, 0)[0], t: el("text", { class: "glbl", "text-anchor": "middle" }, svg), s: lo + "°E" }); });
    lats.forEach(function (la) { gridLbls.push({ k: "lat", v: P(0, la)[1], t: el("text", { class: "glbl" }, svg), s: la + "°N" }); });
    gridLbls.forEach(function (g) { g.t.textContent = g.s; });

    // Markers: one <g> per event, drawn at a constant on-screen size. Events at (almost) the same spot fan out in a ring.
    gMk = el("g", {}, svg); gClu = el("g", {}, svg); marks = []; clusters = [];
    var groups = {};
    S.doc.events.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (i) { var k = Math.round(i.lat * 20) + "," + Math.round(i.lon * 20); (groups[k] = groups[k] || []).push(i); });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      g.forEach(function (i, n) {
        var p = P(i.lon, i.lat), col = groupOf(i).color, w = el("g", { class: "mk", "data-id": i.id }, gMk);
        el("circle", { r: 16, class: "hit" }, w);
        el("circle", { r: 11, class: "halo", stroke: col }, w);
        el("circle", { r: 6, class: "ring r1", stroke: col }, w);
        el("circle", { r: 6, class: "ring r2", stroke: col }, w);
        if (i.status === "DISPUTED") el("circle", { r: 10, class: "disp" }, w);
        if (S.newIds.has(i.id)) { el("circle", { r: 13, class: "newg" }, w); w.classList.add("isnew"); }
        el("circle", { r: 9.5, class: "sel" }, w);
        var core = el("g", { class: "core" }, w);
        el("circle", { r: 6, class: "dot", fill: col }, core);
        el("title", {}, w).textContent = fmtDate(i.date) + " · " + i.title;
        marks.push({ i: i, g: w, core: core, x: p[0], y: p[1], key: k, n: g.length, k: n, a: g.length > 1 ? (2 * Math.PI * n) / g.length - Math.PI / 2 : 0, shown: false });
      });
    });
    if (S.needFit && wrapRect().width) { vb = boxTarget(HOME); S.needFit = false; }
    setVB();
    if (first) { // markers pop in on first open, oldest first
      marks.forEach(function (m, idx) { m.core.style.animationDelay = Math.min(idx * 7, 700) + "ms"; });
    }
  }

  // The map box on screen. Measured on #mapwrap (not the svg, which gets a CSS transform while moving).
  var wrapEl = $("#mapwrap"), wrapR = null;
  function wrapRect() { return wrapR || (wrapR = wrapEl.getBoundingClientRect()); }
  window.addEventListener("resize", function () { wrapR = null; });
  function viewOf(b) {
    var r = wrapRect(); if (!r.width) { wrapR = null; return { x: b.x, y: b.y, w: b.w, h: b.h, s: 0.2, r: r }; }
    var s = Math.max(b.w / r.width, b.h / r.height), w = r.width * s, h = r.height * s;
    return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w: w, h: h, s: s, r: r };
  }
  function view() { return viewOf(vb); }

  // Smooth zooming: while a finger, wheel or button animation is moving the map, the picture that is already
  // drawn is only slid and stretched with a CSS transform (done by the GPU, nearly free). The full redraw
  // (borders, markers, labels) happens once when the movement ends, or when the stretch gets large.
  var cvb = null, liveT = null;
  function liveVB() {
    if (!gMk) return;
    if (!cvb) return setVB();
    var c = viewOf(cvb), n = viewOf(vb), k = c.s / n.s;
    if (k < 0.6 || k > 3) return setVB(); // stretched too far: redraw for real, then keep going
    if (!wrapEl.classList.contains("moving")) wrapEl.classList.add("moving");
    svg.style.transform = "translate(" + ((c.x - n.x) / n.s).toFixed(2) + "px," + ((c.y - n.y) / n.s).toFixed(2) + "px) scale(" + k.toFixed(5) + ")";
  }
  function endMove() { clearTimeout(liveT); liveT = null; if (wrapEl.classList.contains("moving") || svg.style.transform) setVB(); wrapEl.classList.remove("moving"); }
  function setVB() {
    if (!gMk) return;
    wrapR = null; cvb = Object.assign({}, vb); svg.style.transform = "";
    svg.setAttribute("viewBox", [vb.x, vb.y, vb.w, vb.h].join(" "));
    var v = view(), s = v.s, zoom = HOME.w / vb.w, px = Math.max(0.85, Math.min(1.5, Math.pow(zoom, 0.22)));
    lastS = s; lastPx = px;
    svg.style.setProperty("--u", s + "px");
    marks.forEach(function (m) {
      var ring = m.n > 1 ? 6 * px * Math.max(1.35, m.n * 0.5) : 0;
      m.cx = m.x + Math.cos(m.a) * ring * s; m.cy = m.y + Math.sin(m.a) * ring * s;
      m.g.setAttribute("transform", "translate(" + m.cx.toFixed(3) + " " + m.cy.toFixed(3) + ") scale(" + (s * px).toFixed(4) + ")");
    });
    (S.cityEls || []).forEach(function (c) { c.dot.setAttribute("r", (2.2 * s).toFixed(3)); c.t.setAttribute("x", (c.x + 5 * s).toFixed(2)); c.t.setAttribute("y", (c.y - 4 * s).toFixed(2)); });
    gridLbls.forEach(function (g) {
      if (g.k === "lon") { g.t.setAttribute("x", g.v.toFixed(2)); g.t.setAttribute("y", (v.y + 12 * s).toFixed(2)); }
      else { g.t.setAttribute("x", (v.x + 5 * s).toFixed(2)); g.t.setAttribute("y", (g.v - 3 * s).toFixed(2)); }
    });
    layoutClusters();
    updateOffscreen();
  }

  /* ---------- Marker clustering ----------
     At wide zooms the fixed-size markers overlap into blobs that bury city labels. Shown markers whose
     centres land within ~34 screen px of each other collapse into one count badge; tapping a badge zooms
     in, and the badges dissolve on their own as the view tightens. Events fanned out from one exact spot
     (same rounded position) already spread readably, so a group made only of those is left alone.
     The selected event is never clustered, so its sheet always matches a visible dot.
     Past 16x the grouping distance tapers (34 px down to ~12 px at the 128x zoom cap): badges exist to
     declutter wide views, and at street level two events a kilometre apart should read as two dots at
     their true positions, not one badge — so every badge eventually splits by zooming alone. */
  function layoutClusters() {
    if (!gClu || !lastS) return;
    gClu.innerHTML = ""; clusters = [];
    marks.forEach(function (m) { m.g.classList.remove("clustered"); });
    var T = 34 * Math.max(0.35, Math.min(1, Math.sqrt(vb.w / (HOME.w / 16)))) * lastS, used = {};
    var cand = marks.filter(function (m) { return m.shown && m.i.id !== selId && !S.spot.has(m.i.id); });
    cand.forEach(function (m) {
      if (used[m.i.id]) return;
      var grp = [m]; used[m.i.id] = 1;
      cand.forEach(function (o) {
        if (used[o.i.id] || o === m) return;
        var cx = 0, cy = 0; grp.forEach(function (x) { cx += x.cx; cy += x.cy; }); cx /= grp.length; cy /= grp.length;
        if (Math.hypot(o.cx - cx, o.cy - cy) < T) { grp.push(o); used[o.i.id] = 1; }
      });
      if (grp.length < 2) return;
      var keys = {}; grp.forEach(function (x) { keys[x.key] = 1; });
      if (Object.keys(keys).length < 2) return; // one exact spot: the fan-out already handles it
      var cx = 0, cy = 0, today = false, fresh = false;
      grp.forEach(function (x) { cx += x.cx; cy += x.cy; x.g.classList.add("clustered"); if (x.g.classList.contains("today")) today = true; if (S.newIds.has(x.i.id)) fresh = true; });
      cx /= grp.length; cy /= grp.length;
      var c = { members: grp, cx: cx, cy: cy };
      var w = el("g", { class: "clu" + (today ? " today" : "") + (fresh ? " isnew" : ""), "data-clu": clusters.length }, gClu);
      el("circle", { r: 15, class: "hit" }, w);
      el("circle", { r: 12.5, class: "clu-ring" }, w);
      el("circle", { r: 11, class: "clu-bg" }, w);
      var t = el("text", { class: "clu-n", y: 3.5 }, w); t.textContent = grp.length;
      el("title", {}, w).textContent = grp.length + " events — tap to zoom in";
      w.setAttribute("transform", "translate(" + cx.toFixed(3) + " " + cy.toFixed(3) + ") scale(" + (lastS * lastPx).toFixed(4) + ")");
      c.g = w; clusters.push(c);
    });
  }
  /* At the zoom cap a badge can no longer split by zooming, so tapping it lists its events instead —
     the tap always does something, and every event stays reachable at its true position. */
  var pickShownAt = 0;
  function hideClusterPick() { var p = $("#clupick"); if (p) { p.hidden = true; p.innerHTML = ""; } }
  function showClusterPick(c) {
    var p = $("#clupick"); if (!p) return;
    pickShownAt = Date.now();
    p.innerHTML = "";
    var h = document.createElement("div"); h.className = "cp-h"; h.textContent = c.members.length + " events at this spot — tap one to open it"; p.appendChild(h);
    c.members.slice().sort(function (a, b) { return a.i.date < b.i.date ? 1 : a.i.date > b.i.date ? -1 : 0; }).forEach(function (m) {
      var i = m.i, b = document.createElement("button"); b.className = "sr"; b.type = "button";
      var d = document.createElement("span"); d.className = "d"; d.style.background = groupOf(i).color; b.appendChild(d);
      var t = document.createElement("span"); t.className = "sr-t"; t.textContent = i.title; b.appendChild(t);
      var mt = document.createElement("span"); mt.className = "sr-m"; mt.textContent = fmtDate(i.date) + " · " + i.status; b.appendChild(mt);
      b.onclick = function () {
        // The tap that opened the picker ends with a click at the same screen point, and the picker
        // now sits under that point — without this guard the opening tap would instantly "choose"
        // whichever row it happens to land on.
        if (Date.now() - pickShownAt < 400) return;
        hideClusterPick(); nav("map", i.id, !!route().ev, false);
      };
      p.appendChild(b);
    });
    p.hidden = false;
  }
  function updateOffscreen() {
    var v = view(), out = marks.filter(function (m) { return m.shown && (m.cx < v.x || m.cx > v.x + v.w || m.cy < v.y || m.cy > v.y + v.h); }).length, b = $("#offscreen");
    b.hidden = !out || HOME.w / vb.w > 1.4; b.textContent = "+" + out + " off-map";
  }

  // Smooth camera moves (buttons, FIT, presets, fly-to). Pinch, drag and wheel stay immediate.
  var anim = null;
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function animateTo(t, ms, bump) {
    if (anim) cancelAnimationFrame(anim);
    var f = Object.assign({}, vb), t0 = performance.now(); ms = ms || 450; bump = bump || 0;
    function step(now) {
      var k = Math.min(1, (now - t0) / ms), e = easeInOut(k), cx = f.x + f.w / 2 + (t.x + t.w / 2 - f.x - f.w / 2) * e, cy = f.y + f.h / 2 + (t.y + t.h / 2 - f.y - f.h / 2) * e;
      var w = f.w + (t.w - f.w) * e + bump * Math.sin(Math.PI * k), h = w * (f.h + (t.h - f.h) * e) / (f.w + (t.w - f.w) * e);
      vb = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
      if (k < 1) { liveVB(); anim = requestAnimationFrame(step); } else { anim = null; endMove(); setVB(); }
    }
    anim = requestAnimationFrame(step);
  }
  function clampW(w) { return Math.min(FULL.w * 1.4, Math.max(HOME.w / 128, w)); }
  function zoomTarget(f, cx, cy) {
    var nw = clampW(vb.w / f), nh = vb.h * nw / vb.w;
    if (cx == null) { cx = vb.x + vb.w / 2; cy = vb.y + vb.h / 2; }
    return { x: cx - (cx - vb.x) * nw / vb.w, y: cy - (cy - vb.y) * nh / vb.h, w: nw, h: nh };
  }
  // Fit a map box into the part of the screen not covered by the replay card (bottom ~110px).
  function boxTarget(b, padPx) {
    var r = wrapRect(), pad = padPx || 0, card = 110;
    if (!r.width) return { x: b.x, y: b.y, w: b.w, h: b.h };
    var availW = r.width - 2 * pad, availH = Math.max(80, r.height - card - 2 * pad);
    var sc = Math.max(b.w / availW, b.h / availH), w = r.width * sc, h = r.height * sc;
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    return { x: cx - w / 2, y: cy - h / 2 + (card / 2) * sc, w: w, h: h };
  }
  function flyToMark(m) {
    var v = view(), targetW = Math.min(vb.w, HOME.w / 3.2), sc = targetW / vb.w, h = vb.h * sc;
    var t = { w: targetW, h: h, x: m.x - targetW / 2, y: m.y - h * 0.28 };
    var dist = Math.hypot(m.x - (vb.x + vb.w / 2), m.y - (vb.y + vb.h / 2));
    animateTo(t, 900, Math.min(dist * 0.6, HOME.w * 0.5));
  }
  function ensureVisibleAboveSheet(m) {
    var v = view();
    var topZone = v.y + v.h * 0.36;
    if (m.cy > topZone || m.cx < v.x + v.w * 0.08 || m.cx > v.x + v.w * 0.92) animateTo({ x: m.x - vb.w / 2, y: m.y - vb.h * 0.25, w: vb.w, h: vb.h }, 500);
  }

  function initPanZoom() {
    $("#zin").onclick = function () { animateTo(zoomTarget(1.6), 380); };
    $("#zout").onclick = function () { animateTo(zoomTarget(1 / 1.6), 380); };
    $("#zfit").onclick = function () { animateTo(boxTarget(HOME), 600); };
    $("#offscreen").onclick = function () {
      var vis = marks.filter(function (m) { return m.shown; }); if (!vis.length) return;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      vis.forEach(function (m) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x); y1 = Math.max(y1, m.y); });
      animateTo(boxTarget({ x: x0 - 4, y: y0 - 4, w: x1 - x0 + 8, h: y1 - y0 + 8 }, 20), 700);
    };
    window.addEventListener("resize", function () { wrapR = null; if (gMk) setVB(); });
    // Gestures are read on #mapwrap (the svg may be shifted by the live transform), ignoring the buttons on top of it.
    var onMap = function (e) { return e.target === wrapEl || svg.contains(e.target); };
    wrapEl.addEventListener("wheel", function (e) {
      if (!onMap(e)) return;
      e.preventDefault(); if (anim) { cancelAnimationFrame(anim); anim = null; }
      var p = toSvg(e.clientX, e.clientY); vb = zoomTarget(e.deltaY < 0 ? 1.2 : 1 / 1.2, p[0], p[1]); liveVB();
      clearTimeout(liveT); liveT = setTimeout(endMove, 180);
    }, { passive: false });
    var pts = {}, pinch = null, start = null;
    wrapEl.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest("#clupick")) return; // taps on the picker are not map taps
      hideClusterPick();
      if (!onMap(e)) return;
      if (anim) { cancelAnimationFrame(anim); anim = null; endMove(); }
      var g = e.target.closest && (e.target.closest("g.mk") || e.target.closest("g.lane") || e.target.closest("g.clu"));
      start = Object.keys(pts).length ? null : { x: e.clientX, y: e.clientY, id: g && g.getAttribute("data-id"), clu: g && g.getAttribute("data-clu"), moved: false };
      pts[e.pointerId] = [e.clientX, e.clientY]; svg.classList.add("drag");
      try { wrapEl.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone: still handle the gesture */ }
    });
    wrapEl.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return; var prev = pts[e.pointerId]; pts[e.pointerId] = [e.clientX, e.clientY]; var ids = Object.keys(pts);
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) start.moved = true;
      if (ids.length === 2) {
        if (start) start.moved = true;
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) { var m = toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); vb = zoomTarget(d / pinch, m[0], m[1]); liveVB(); } pinch = d; return;
      }
      var s = view().s; vb.x -= (e.clientX - prev[0]) * s; vb.y -= (e.clientY - prev[1]) * s; liveVB();
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId]; pinch = null;
      if (!Object.keys(pts).length) {
        svg.classList.remove("drag"); endMove();
        if (e.type === "pointerup" && start && !start.moved) {
          if (start.clu != null && clusters[+start.clu]) {
            var c = clusters[+start.clu], t = zoomTarget(2.4, c.cx, c.cy);
            if (t.w >= vb.w * 0.99) showClusterPick(c); else animateTo(t, 450);
          }
          else if (start.id) nav("map", start.id, !!route().ev, false);
          else { clearSpot(); if (route().ev) closeSheet(); }
        }
        start = null;
      }
    }
    wrapEl.addEventListener("pointerup", up); wrapEl.addEventListener("pointercancel", up);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hideClusterPick(); });
  }
  function renderPresets() {
    var box = $("#presets"); box.innerHTML = "";
    (S.cfg.presets || []).forEach(function (p) {
      var b = document.createElement("button"); b.textContent = p.label; b.setAttribute("aria-label", "Zoom to " + p.label.toLowerCase());
      b.onclick = function () { animateTo(boxTarget(rect(p.box)), 700); };
      box.appendChild(b);
    });
  }
  function toSvg(px, py) { var v = view(); return [v.x + (px - v.r.left) * v.s, v.y + (py - v.r.top) * v.s]; }

  /* ---------- Replay ---------- */
  var days = [], timer = null, dayOnly = !!store("dayOnly");
  function initReplay() {
    var s = $("#day");
    // "Only this day": show just the events dated on the slider's day instead of everything up to it.
    var dob = $("#dayonly");
    function markDayOnly() { dob.classList.toggle("on", dayOnly); dob.setAttribute("aria-pressed", dayOnly); }
    markDayOnly();
    dob.onclick = function () { dayOnly = !dayOnly; store("dayOnly", dayOnly); markDayOnly(); applyDay(false); toast(dayOnly ? "SHOWING ONLY THIS DAY" : "SHOWING ALL DAYS UP TO THIS ONE"); };
    s.oninput = function () { stop(); clearSpot(); applyDay(false); };
    $("#play").onclick = function () {
      if (timer) { stop(); return; }
      if (+s.value >= days.length - 1) { s.value = 0; marks.forEach(function (m) { m.shown = false; }); }
      $("#play").classList.add("on"); $("#play").innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'; $("#play").setAttribute("aria-label", "Pause replay");
      applyDay(false);
      timer = setInterval(function () { if (+s.value >= days.length - 1) { stop(); return; } s.value = +s.value + 1; applyDay(false); }, 1100);
    };
  }
  function setupReplay() {
    stop();
    days = Array.from(new Set(S.doc.events.map(function (i) { return i.date; }))).sort();
    var s = $("#day"); s.max = days.length - 1; s.value = days.length - 1;
    $("#dayfirst").textContent = fmtDate(days[0]).replace(/, \d{4}$/, "").toUpperCase();
    $("#daylast").textContent = fmtDate(days[days.length - 1]).replace(/, \d{4}$/, "").toUpperCase();
    applyDay(true);
  }
  function stop() { clearInterval(timer); timer = null; var p = $("#play"); p.classList.remove("on"); p.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; p.setAttribute("aria-label", "Play replay"); }
  function applyDay(quiet) {
    if (!gMk || !days.length) return;
    hideClusterPick();
    var s = $("#day"), d = days[+s.value], onDay = 0, shown = 0, last = +s.value === days.length - 1;
    s.style.setProperty("--p", (days.length > 1 ? (100 * s.value) / (days.length - 1) : 100) + "%");
    $("#daylabel").textContent = fmtDate(d).toUpperCase() + (last ? (d === localDay() ? " · TODAY" : " · LATEST") : "");
    marks.forEach(function (m) {
      var show = passes(m.i) && (dayOnly ? m.i.date === d : m.i.date <= d), today = show && m.i.date === d;
      if (show && !m.shown) { m.g.classList.remove("pop"); void m.g.getBoundingClientRect(); m.g.classList.add("pop"); }
      m.shown = show; m.g.classList.toggle("gone", !show); m.g.classList.toggle("today", today);
      if (show) shown++; if (today) onDay++;
    });
    $("#daycount").textContent = dayOnly ? onDay + " event" + (onDay === 1 ? "" : "s") + " this day" : onDay + " on day · " + shown + " shown";
    layoutClusters();
    updateOffscreen();
  }

  /* ---------- Detail sheet ---------- */
  function srcList(list) { return '<ul class="srcs">' + list.map(function (s) { s = S.srcById[s.id] || s; return '<li><a href="' + esc(safeUrl(s.url)) + '">' + esc(s.title) + "</a></li>"; }).join("") + "</ul>"; }
  function srcLink(id) { if (!id || !S.srcById[id]) return ""; return ' · <a href="' + esc(safeUrl(S.srcById[id].url)) + '">source</a>'; }
  function claimsBlock(n, ind) {
    var h = '<div class="claims"><div class="claim ua"><div class="who">UKRAINE SAYS</div>' + esc(n.ukraine.value) + srcLink(n.ukraine.source) + "</div>" +
      '<div class="claim ru"><div class="who">RUSSIA SAYS</div>' + esc(n.russia.value) + srcLink(n.russia.source) + "</div>";
    (ind || []).forEach(function (x) { h += '<div class="claim ind"><div class="who">INDEPENDENT</div>' + esc(x.value) + srcLink(x.source) + "</div>"; });
    return h + "</div>";
  }
  // Multi-party "who says what": one box per party, side by side.
  function partyBlock(list) {
    return '<div class="claims' + (list.length > 2 ? " many" : "") + '">' + list.map(function (c, n) {
      return '<div class="claim p' + (n % 4) + '"><div class="who">' + esc(String(c.who).toUpperCase()) + "</div>" + esc(c.says != null ? c.says : c.value) + srcLink(c.source) + "</div>";
    }).join("") + "</div>";
  }
  function dateText(i) { return i.dateNote ? i.dateNote : fmtDate(i.date); }
  function showLane(l) {
    selId = l.id;
    marks.forEach(function (x) { x.g.classList.remove("selected"); });
    (S.laneEls || []).forEach(function (w) { w.classList.toggle("selected", w.getAttribute("data-id") === l.id); });
    var h = '<div class="shead"><span class="d" style="background:' + esc(l.color) + '"></span>Shipping lane ' + badge(l.status) + '<button class="share" aria-label="Share a link to this lane">Share</button><button class="close" aria-label="Close">×</button></div>' +
      "<h2>" + esc(l.name) + '</h2><div class="slab">STATUS</div><p>' + esc(l.text) + "</p>";
    if (l.claims) h += '<div class="slab">WHO SAYS WHAT</div>' + partyBlock(l.claims);
    h += '<div class="slab">SOURCES</div>' + (l.sources.length ? srcList(l.sources) : '<p class="note">No current source found. Shown for context only.</p>');
    $("#sheetbody").innerHTML = h; $(".close").onclick = closeSheet; $(".share").onclick = function () { share(l.id, l.name); };
    var sh = $("#sheet"); sh.style.transform = ""; sh.classList.add("open"); sh.setAttribute("aria-hidden", "false"); sh.scrollTop = 0;
  }
  // Share a link that opens this map on this event (the public web version, so it works for anyone).
  function share(id, title) {
    var base = NATIVE ? PAGES : location.origin + location.pathname;
    var url = base + "?map=" + encodeURIComponent(S.cfg.id) + "#/map/" + encodeURIComponent(id);
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    var done = function () { toast("LINK COPIED"); };
    var fallback = function () { var t = document.createElement("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) { prompt("Copy this link:", url); } t.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fallback); else fallback();
  }
  // Render a "what happened" text as bullets whenever it has real structure:
  // explicit line breaks win; otherwise 3+ sentences become one bullet each.
  // Short texts (1-2 sentences) stay prose. Abbreviations and decimals are
  // protected so the sentence split does not break on "Dec. 22" or "1.5".
  function bulletsHTML(text) {
    if (!text) return "";
    var lines = String(text).split(/\n+/).map(function (x) { return x.replace(/^\s*[\u2022\-\*]\s*/, "").trim(); }).filter(Boolean);
    if (lines.length < 2) {
      var t = String(text).replace(/(\d)\.(\d)/g, "$1\u0001$2")
        .replace(/\b(U\.S|U\.K|U\.N|e\.g|i\.e|Mr|Mrs|Dr|St|vs|approx|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./g, "$1\u0001");
      var parts = t.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || [t];
      lines = parts.map(function (x) { return x.replace(/\u0001/g, ".").trim(); }).filter(Boolean);
    }
    if (lines.length < 3) return "<p>" + esc(text) + "</p>";
    return '<ul class="blts">' + lines.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }
  function showIncident(id, fly) {
    var i = S.doc.events.filter(function (x) { return x.id === id; })[0];
    if (!i) { var ln = laneById(id); return ln ? showLane(ln) : hideSheet(); }
    selId = id; layoutClusters(); // the opened event is never hidden inside a cluster badge
    (S.laneEls || []).forEach(function (w) { w.classList.remove("selected"); });
    var g = groupOf(i);
    var m = marks.filter(function (x) { return x.i.id === id; })[0];
    marks.forEach(function (x) { x.g.classList.toggle("selected", x === m); });
    if (m) {
      gMk.appendChild(m.g);
      if (!passes(i)) { S.groups.clear(); store("groups:" + S.cfg.id, []); renderChips(); renderFeed(); }
      if (!m.shown || !passes(i)) { stop(); $("#day").value = dayOnly ? days.indexOf(i.date) : days.length - 1; applyDay(true); }
    }
    var h = '<div class="shead"><span class="d" style="background:' + esc(g.color) + '"></span>' + esc(g.label) + " · " + esc(TYPE_NAME[i.type] || i.type) + " " + badge(i.status) + tags(i) + '<button class="share" aria-label="Share a link to this event">Share</button><button class="close" aria-label="Close">×</button></div>' +
      "<h2>" + esc(i.title) + '</h2><div class="smeta">' + esc(dateText(i)) + " · " + esc(i.oblast) + " · " + esc(i.front) + (i.place && i.title.indexOf(i.place) < 0 ? " · " + esc(i.place) : "") + " · position: " + esc(PREC[i.coordPrecision] || i.coordPrecision) + "</div>" +
      '<div class="slab">WHAT HAPPENED</div>' + bulletsHTML(i.caption);
    if (i.claims) h += '<div class="slab">WHO SAYS WHAT</div>' + partyBlock(i.claims);
    if (i.numbers) h += '<div class="slab">' + esc(i.numbers.label).toUpperCase() + "</div>" + claimsBlock(i.numbers, i.numbers.independent ? [i.numbers.independent] : []);
    var cov = mapRoomCoverage(i.id);
    if (cov) h += '<div class="slab">IN THE PODCAST</div><p><a class="mr-link" href="' + esc(spotifyUrl(cov.ep, cov.ch)) + '">Covered in The Map Room — ' + esc(fmtDate(cov.ep.date)) + ", at " + esc(fmtMS(cov.ch.startSec)) + "</a></p>";
    h += '<div class="slab">SOURCES</div>' + quality(i) + srcList(i.sources);
    $("#sheetbody").innerHTML = h; $(".close").onclick = closeSheet; $(".share").onclick = function () { share(i.id, i.title); };
    var sh = $("#sheet"); sh.style.transform = ""; sh.classList.add("open"); sh.setAttribute("aria-hidden", "false"); sh.scrollTop = 0;
    if (m) requestAnimationFrame(function () { if (fly) flyToMark(m); else ensureVisibleAboveSheet(m); });
  }
  function hideSheet() { var sh = $("#sheet"); sh.classList.remove("open"); sh.style.transform = ""; sh.setAttribute("aria-hidden", "true"); marks.forEach(function (m) { m.g.classList.remove("selected"); }); (S.laneEls || []).forEach(function (w) { w.classList.remove("selected"); }); if (selId) { selId = null; layoutClusters(); } }
  function closeSheet() { if (!route().ev) return hideSheet(); if ((history.state && history.state.depth) > 0) history.back(); else nav(route().tab, null, true); }
  function initSheet() {
    var g = $(".grip"), sh = $("#sheet"), y0 = null;
    g.addEventListener("pointerdown", function (e) { y0 = e.clientY; g.setPointerCapture(e.pointerId); sh.style.transition = "none"; });
    g.addEventListener("pointermove", function (e) { if (y0 == null) return; sh.style.transform = "translateY(" + Math.max(0, e.clientY - y0) + "px)"; });
    g.addEventListener("pointerup", function (e) { if (y0 == null) return; var dy = e.clientY - y0; y0 = null; sh.style.transition = ""; if (dy > 70) closeSheet(); else sh.style.transform = ""; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else closeSheet(); } });
  }

  /* ---------- Search (current map's events and lanes, all in memory) ---------- */
  function initSearch() {
    var inp = $("#search"), box = $("#searchresults"), wrap = $("#searchwrap");
    if (!inp || !box || !wrap) return;
    function close() { box.hidden = true; box.innerHTML = ""; }
    function go(id) { close(); inp.value = ""; inp.blur(); nav("map", id, false, true); }
    function run() {
      var q = inp.value.trim().toLowerCase();
      if (!S.doc || q.length < 2) { close(); return; }
      var hits = [];
      S.doc.events.forEach(function (e) {
        var head = (e.title + " " + (e.place || "") + " " + e.oblast + " " + e.front + " " + (TYPE_NAME[e.type] || e.type) + " " + e.status + " " + e.date).toLowerCase();
        var score = head.indexOf(q) >= 0 ? 0 : e.caption.toLowerCase().indexOf(q) >= 0 ? 1 : -1;
        if (score >= 0) hits.push({ e: e, score: score });
      });
      hits.sort(function (a, b) { return a.score - b.score || (a.e.date < b.e.date ? 1 : -1); });
      var lanes = (S.doc.lanes || []).filter(function (l) { return l.name.toLowerCase().indexOf(q) >= 0; });
      if (!hits.length && !lanes.length) { box.innerHTML = '<div class="sr-none">No matches on this map</div>'; box.hidden = false; return; }
      box.innerHTML = lanes.map(function (l) {
        return '<button class="sr" data-id="' + esc(l.id) + '"><span class="d" style="background:' + esc(l.color) + '"></span><span class="sr-t">' + esc(l.name) + '</span><span class="sr-m">SHIPPING LANE</span></button>';
      }).join("") + hits.slice(0, 12).map(function (h) {
        var e = h.e;
        return '<button class="sr" data-id="' + esc(e.id) + '"><span class="d" style="background:' + esc(groupOf(e).color) + '"></span><span class="sr-t">' + esc(e.title) + '</span><span class="sr-m">' + esc(fmtDate(e.date)) + " · " + esc(e.oblast) + "</span>" + badge(e.status) + "</button>";
      }).join("") + (hits.length > 12 ? '<div class="sr-none">' + (hits.length - 12) + " more matches — keep typing to narrow it down</div>" : "");
      box.hidden = false;
      $$("#searchresults .sr").forEach(function (b) { b.onclick = function () { go(b.dataset.id); }; });
    }
    inp.addEventListener("input", run);
    inp.addEventListener("focus", run);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { inp.value = ""; close(); inp.blur(); }
      if (e.key === "Enter") { var f = box.querySelector(".sr"); if (f) go(f.dataset.id); }
    });
    document.addEventListener("click", function (e) { if (!wrap.contains(e.target)) close(); });
  }

  /* ---------- The Map Room (podcast index: data/podcast.json; absent = no card, no error) ---------- */
  function spotifyUrl(ep, ch) { return "https://open.spotify.com/episode/" + encodeURIComponent(ep.spotifyEpisodeId) + "?t=" + Math.max(0, Math.round(+ch.startSec || 0)); }
  function episodesForMap() {
    if (!S.podcast || !Array.isArray(S.podcast.episodes)) return [];
    return S.podcast.episodes.filter(function (e) { return e && e.map === S.cfg.id && e.spotifyEpisodeId && Array.isArray(e.chapters); })
      .slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }
  function mapRoomCoverage(id) {
    var eps = episodesForMap(), r = null;
    eps.forEach(function (ep) { ep.chapters.forEach(function (ch) { if (!r && (ch.eventIds || []).indexOf(id) >= 0) r = { ep: ep, ch: ch }; }); });
    return r;
  }
  function chapterRow(ep, ch) {
    var n = (ch.eventIds || []).length;
    return '<div class="mr-chap"><button class="mr-main" data-ep="' + esc(ep.date) + '" data-sec="' + (+ch.startSec || 0) + '"><span class="mr-t">' + esc(ch.title) + '</span><span class="mr-m">' + esc(fmtMS(ch.startSec)) + (n ? " · " + n + " event" + (n === 1 ? "" : "s") + " on the map" : "") + '</span></button>' +
      '<a class="mr-listen" href="' + esc(spotifyUrl(ep, ch)) + '" aria-label="Listen to this chapter on Spotify at ' + esc(fmtMS(ch.startSec)) + '">▶ ' + esc(fmtMS(ch.startSec)) + "</a></div>";
  }
  function mapRoomHTML() {
    var eps = episodesForMap(); if (!eps.length) return "";
    var ep = eps[0];
    var h = '<div class="sect">THE MAP ROOM · WEEKLY PODCAST</div><div class="scard mrcard"><div class="sthead"><h3>' + esc(ep.title) + '</h3></div><div class="asof">' + esc(fmtDate(ep.date)) + " · covers " + esc(fmtDate(ep.window && ep.window[0])) + " – " + esc(fmtDate(ep.window && ep.window[1])) + '</div>' +
      '<p class="note">Tap a chapter to highlight its events on the map; ▶ opens Spotify at that moment.</p><div class="mr-chaps">' + ep.chapters.map(function (ch) { return chapterRow(ep, ch); }).join("") + "</div></div>";
    if (eps.length > 1) {
      h += '<div class="sect">MAP ROOM ARCHIVE</div>' + eps.slice(1).map(function (e2, ai) {
        return '<div class="scard mrarch"><button class="mr-archbtn" data-ai="' + ai + '"><span class="mr-t">' + esc(e2.title) + '</span><span class="mr-m">' + esc(fmtDate(e2.date)) + " · " + e2.chapters.length + ' chapters</span></button><div class="mr-chaps" data-arch="' + ai + '" hidden>' + e2.chapters.map(function (ch) { return chapterRow(e2, ch); }).join("") + "</div></div>";
      }).join("");
    }
    return h;
  }
  function clearSpot() {
    if (!S.spot.size) return;
    S.spot = new Set();
    if (svg) svg.classList.remove("spot");
    marks.forEach(function (m) { m.g.classList.remove("spot"); });
    layoutClusters();
  }
  // Chapter tap: spotlight the chapter's events at their true positions and fly to them.
  function spotlightChapter(ep, ch) {
    var ids = (ch.eventIds || []).filter(function (id) { return marks.some(function (m) { return m.i.id === id; }); });
    nav("map", null, false);
    if (!ids.length) { toast("NO EVENTS ON THE MAP FOR THIS CHAPTER"); return; }
    if (ids.some(function (id) { var m = marks.filter(function (x) { return x.i.id === id; })[0]; return m && !passes(m.i); })) { S.groups.clear(); store("groups:" + S.cfg.id, []); renderChips(); }
    stop(); var s = $("#day"); if (+s.value !== days.length - 1) { s.value = days.length - 1; }
    S.spot = new Set(ids);
    applyDay(true);
    svg.classList.add("spot");
    marks.forEach(function (m) { m.g.classList.toggle("spot", S.spot.has(m.i.id)); });
    layoutClusters();
    var sel = marks.filter(function (m) { return S.spot.has(m.i.id); });
    if (sel.length) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      sel.forEach(function (m) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x); y1 = Math.max(y1, m.y); });
      animateTo(boxTarget({ x: x0 - 4, y: y0 - 4, w: Math.max(x1 - x0, 8) + 8, h: Math.max(y1 - y0, 8) + 8 }, 24), 700);
    }
    toast("CHAPTER HIGHLIGHTED · " + ids.length + " EVENT" + (ids.length === 1 ? "" : "S") + " · TAP ▶ IN THE FEED TO LISTEN");
  }
  function wireMapRoom() {
    var eps = episodesForMap(); if (!eps.length) return;
    var byDate = {}; eps.forEach(function (e) { byDate[e.date] = e; });
    $$("#feed .mr-main").forEach(function (b) {
      b.onclick = function () {
        var ep = byDate[b.dataset.ep]; if (!ep) return;
        var ch = ep.chapters.filter(function (c) { return (+c.startSec || 0) === +b.dataset.sec; })[0]; if (!ch) return;
        spotlightChapter(ep, ch);
      };
    });
    $$("#feed .mr-archbtn").forEach(function (b) {
      b.onclick = function () { var box = $('#feed .mr-chaps[data-arch="' + b.dataset.ai + '"]'); if (box) box.hidden = !box.hidden; };
    });
  }

  /* ---------- App updates (native app only; same pattern as the Proof Tracker and Vitality apps) ----------
     Checks GitHub Releases at most once a day, offers a newer version as a quiet card, and hands the
     APK download + install prompt to the native WarUpdate bridge (MainActivity). Android always shows
     its own install prompt; nothing installs silently. On the web none of this renders. */
  var UPD_API = "https://api.github.com/repos/romanturtle3126/world-conflicts-map/releases/latest";
  var UPD_PAGE = "https://github.com/romanturtle3126/world-conflicts-map/releases/latest";
  var UPD = { state: "idle", latest: "", url: "", msg: "", version: "" };
  function cmpVer(a, b) {
    var pa = String(a || "").replace(/^v/, "").split("."), pb = String(b || "").replace(/^v/, "").split(".");
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) { var x = parseInt(pa[i], 10) || 0, y = parseInt(pb[i], 10) || 0; if (x !== y) return x < y ? -1 : 1; }
    return 0;
  }
  function updBridge() { return window.WarUpdate || null; }
  function renderSettings() {
    var el = $("#settingsbody"); if (!el) return;
    var h = '<div class="setgrp">About</div><div class="setcard"><div class="setname">World Conflicts Map</div>'
      + '<p>Live, sourced event maps for the Russia\u2013Ukraine war, the Middle East wars and Sudan. Every event is labelled by how well it is sourced.</p>'
      + '<div class="setver">APP VERSION&nbsp; ' + esc(UPD.version || "\u2014") + '</div></div>';
    if (NATIVE) h += updBoxHTML();
    h += '<div class="setgrp">Data</div><div class="setcard"><p>Map data updates itself daily \u2014 no app update needed. The refresh button on the map pulls the newest data right away.</p></div>';
    el.innerHTML = h;
    wireUpd();
  }
  window.__WCM_UPDATE_EVENT__ = function (s) {
    if (s === "need-permission") { UPD.state = "available"; UPD.msg = "Allow installs from this app on the system screen that just opened, then tap Update now again."; }
    else if (s === "started") { UPD.state = "downloading"; UPD.msg = "Downloaded. Android's install prompt should be showing."; }
    else if (s === "failed") { UPD.state = "available"; UPD.msg = "The download failed. Check your connection and try again."; }
    if (S.doc) renderFeed(); renderSettings();
  };
  function appVersion() {
    var A = CAP && CAP.Plugins && CAP.Plugins.App;
    if (!A || !A.getInfo) return Promise.resolve("");
    return A.getInfo().then(function (i) { return (i && i.version) || ""; }, function () { return ""; });
  }
  function checkUpdate(manual) {
    if (!NATIVE) return Promise.resolve();
    var now = Date.now(), last = +store("updCheckedAt") || 0;
    if (manual) { UPD.state = "checking"; UPD.msg = ""; if (S.doc) renderFeed(); }
    return appVersion().then(function (v) {
      UPD.version = v;
      if (!manual && store("updLatest") !== null && now - last < 864e5) {
        UPD.latest = store("updLatest") || ""; UPD.url = store("updUrl") || "";
        UPD.state = UPD.latest && UPD.version && cmpVer(UPD.latest, UPD.version) > 0 ? "available" : "current";
        if (S.doc) renderFeed();
        return null;
      }
      return fetchJSON(UPD_API);
    }).then(function (r) {
      if (!r) return;
      var tag = (r && r.tag_name) || "";
      var asset = ((r && r.assets) || []).filter(function (a) { return /\.apk$/i.test(a.name || ""); })[0];
      UPD.latest = tag; UPD.url = asset ? asset.browser_download_url : "";
      UPD.state = tag && UPD.version && cmpVer(tag, UPD.version) > 0 ? "available" : "current";
      UPD.msg = manual ? (UPD.state === "available" ? "" : "You have the latest version.") : "";
      store("updCheckedAt", now); store("updLatest", tag); store("updUrl", UPD.url);
      if (S.doc) renderFeed();
    }, function () {
      if (manual) { UPD.state = "idle"; UPD.msg = "Could not check just now. Try again later."; if (S.doc) renderFeed(); }
    });
  }
  function updBannerHTML() {
    if (!NATIVE || UPD.state !== "available" || !UPD.latest || store("updDismissed") === UPD.latest) return "";
    var install = updBridge() && UPD.url ? '<button class="updbtn" data-upd-install="1">Update now</button>' : '<a class="updbtn" href="' + esc(UPD_PAGE) + '" target="_blank" rel="noopener">See the release</a>';
    return '<div class="sect">APP UPDATE</div><div class="scard"><h3>Version ' + esc(UPD.latest.replace(/^v/, "")) + ' is available</h3>' +
      (UPD.msg ? '<p class="note">' + esc(UPD.msg) + "</p>" : '<p class="note">Downloads inside the app; Android shows the install prompt.</p>') +
      '<div class="upd-actions">' + install + '<button class="updbtn ghost" data-upd-dismiss="1">Not now</button></div></div>';
  }
  function updBoxHTML() {
    if (!NATIVE) return "";
    var line = UPD.state === "checking" ? "Checking…" : UPD.state === "available" ? "Version " + UPD.latest.replace(/^v/, "") + " is available above." : UPD.state === "downloading" ? "Downloading the update…" : (UPD.msg || "Map data updates itself daily; app updates are checked once a day.");
    return '<div class="sect">APP UPDATES</div><div class="scard"><div class="asof">This app is version ' + esc(UPD.version || "—") + '</div><p class="note">' + esc(line) + '</p><div class="upd-actions"><button class="updbtn ghost" data-upd-check="1">Check for updates</button></div></div>';
  }
  function wireUpd() {
    $$("[data-upd-check]").forEach(function (b) { b.onclick = function () { checkUpdate(true); }; });
    $$("[data-upd-dismiss]").forEach(function (b) { b.onclick = function () { store("updDismissed", UPD.latest); renderFeed(); }; });
    $$("[data-upd-install]").forEach(function (b) {
      b.onclick = function () { var br = updBridge(); if (br && UPD.url) { UPD.state = "downloading"; UPD.msg = ""; renderFeed(); try { br.installFromUrl(UPD.url); } catch (e) { UPD.state = "available"; UPD.msg = "Something went wrong starting the download."; renderFeed(); } } };
    });
  }

  /* ---------- Feed ---------- */
  function changeStrip() {
    var n = [], u = [];
    S.doc.events.forEach(function (e) { if (S.newIds.has(e.id)) n.push(e); else if (S.updIds.has(e.id)) u.push(e); });
    if (!n.length && !u.length) return '<div class="chg quiet">No changes since your last visit. Events are never deleted, only added or corrected.</div>';
    var item = function (e, t) { return '<a href="#/map/' + encodeURIComponent(e.id) + '" data-go="' + esc(e.id) + '"><b>' + t + "</b> " + esc(e.title) + "</a>"; };
    return '<div class="chg"><div class="chg-h">SINCE YOUR LAST VISIT · ' + n.length + " NEW · " + u.length + " UPDATED</div>" +
      n.slice(0, 8).map(function (e) { return item(e, "NEW"); }).join("") + u.slice(0, 8).map(function (e) { return item(e, "UPDATED"); }).join("") +
      (n.length + u.length > 16 ? '<div class="chg-more">…and more below</div>' : "") + "</div>";
  }
  function officials() {
    var d = S.heads; if (!d || !d.items.length) return "";
    var o = d.items.filter(function (x) { return x.official; }).slice(0, 30); if (!o.length) return "";
    return '<div class="sect">OFFICIAL STATEMENTS · EACH PARTY\'S OWN CLAIM</div><div class="heads">' + o.map(function (x) {
      return '<a class="hl off" href="' + esc(safeUrl(x.link)) + '"><span class="hs"><b class="party">' + esc(x.official) + "</b>" + (x.date ? " · " + esc(fmtStamp(x.date)) : "") + "</span>" + esc(x.headline) + "</a>";
    }).join("") + '</div><div class="note">Straight from each government\'s, military\'s or armed group\'s own channels. These are their claims, not verified facts. Compare them with the other side\'s statements.</div>';
  }
  function headlines() {
    var d = S.heads; if (!d || !d.items.length) return "";
    return officials() + '<div class="sect">HEADLINES · AUTO-PULLED, NOT CHECKED</div><div class="heads">' + d.items.filter(function (x) { return !x.official; }).slice(0, 40).map(function (x) {
      return '<a class="hl" href="' + esc(safeUrl(x.link)) + '"><span class="hs">' + esc(x.source) + (x.date ? " · " + esc(fmtStamp(x.date)) : "") + "</span>" + esc(x.headline) + "</a>";
    }).join("") + '</div><div class="note">These come straight from news feeds. They are leads for the daily update, not map events, and are not labelled or verified.</div>';
  }
  function renderFeed() {
    var list = S.doc.events.filter(passes).sort(function (a, b) { return a.date === b.date ? 0 : a.date < b.date ? 1 : -1; });
    $("#feed").innerHTML = updBannerHTML() + mapRoomHTML() + changeStrip() + list.map(function (i, n) {
      return '<article class="fcard" data-id="' + esc(i.id) + '" style="--c:' + esc(groupOf(i).color) + ";animation-delay:" + Math.min(n * 35, 500) + 'ms"><div class="fmeta"><span>' +
        esc(dateText(i)) + " · " + esc(TYPE_NAME[i.type] || i.type) + " · " + esc(i.oblast) + "</span><span>" + badge(i.status) + tags(i) + "</span></div><h3>" + esc(i.title) + "</h3><p>" + esc(i.caption) + "</p>" + quality(i) + srcList(i.sources) + "</article>";
    }).join("") + (list.length ? "" : '<div class="empty">No events for this filter.</div>') + headlines();
    wireMapRoom(); wireUpd();
    $$(".fcard").forEach(function (c) { c.onclick = function () { nav("map", c.dataset.id, false, true); }; });
    $$(".chg a").forEach(function (a) { a.onclick = function (e) { e.preventDefault(); nav("map", a.dataset.go, false, true); }; });
  }

  /* ---------- Stats ---------- */
  function statFigure(f) {
    if (f.headline) return f.headline;
    if (f.sub) return f.sub;
    var v = (f.ukraine && f.ukraine.value) || (f.russia && f.russia.value) || (f.rows && f.rows[0] && f.rows[0].text) || "";
    return String(v).split(";")[0].trim();
  }
  function renderStats() {
    var counts = {}, total = 0;
    S.doc.events.forEach(function (e) { counts[e.status] = (counts[e.status] || 0) + 1; total++; });
    var max = Math.max.apply(null, Object.keys(STATUS).map(function (k) { return counts[k] || 0; })) || 1;
    var colors = { CONFIRMED: "var(--confirmed)", ONE_PARTY: "var(--oneparty)", DISPUTED: "var(--disputed)", UNVERIFIED: "var(--unverified)" };
    var h = '<div class="scard"><h3>Events on the map by label</h3><div class="bars">' + Object.keys(STATUS).map(function (k) {
      return '<div class="row">' + badge(k) + '<div class="track"><div class="fill" data-w="' + (100 * (counts[k] || 0) / max).toFixed(1) + '" style="background:' + colors[k] + '"></div></div><span class="n">' + (counts[k] || 0) + "</span></div>";
    }).join("") + "</div></div>";
    // Summary: the latest statistic in each category, as compact tiles that fit
    // on one screen; the button (and each tile) opens the full details page.
    var byCat = {};
    S.doc.stats.forEach(function (f, ix) { (byCat[f.category] = byCat[f.category] || []).push({ f: f, ix: ix }); });
    Object.keys(byCat).forEach(function (c) { byCat[c].sort(function (a, b) { return (a.f.asOf || "") < (b.f.asOf || "") ? -1 : 1; }); });
    var cats = Object.keys(CATS).filter(function (c) { return byCat[c]; });
    if (cats.length) {
      h += '<div class="sect">MAJOR STATISTICS</div><div class="sgrid">' + cats.map(function (c) {
        var e = byCat[c][byCat[c].length - 1], f = e.f;
        return '<button class="stile" data-stat="' + e.ix + '"><span class="sl">' + esc(f.label) + '</span><span class="sf">' + esc(statFigure(f)) + '</span><span class="sa">as of ' + esc(f.asOfNote || fmtDate(f.asOf)) + "</span></button>";
      }).join("") + "</div>";
    }
    h += '<button class="bigbtn" id="statopen">Full details \u00b7 all ' + S.doc.stats.length + ' statistics</button>';
    $("#stats").innerHTML = h;
    // Details page: everything the Stats tab used to show, scrollable.
    var d = "";
    var dip = S.doc.events.filter(function (e) { return e.type === "diplomacy"; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (dip.length) d += '<div class="sect">DIPLOMACY TIMELINE</div><div class="scard tline">' + dip.map(function (e) {
      return '<a class="tl" href="#/map/' + encodeURIComponent(e.id) + '" data-go="' + esc(e.id) + '"><span class="td">' + esc(dateText(e)) + "</span><span>" + esc(e.caption) + " " + badge(e.status) + "</span></a>";
    }).join("") + "</div>";
    cats.forEach(function (c) {
      d += '<div class="sect">' + CATS[c] + "</div>" + byCat[c].map(function (e) { return statCard(e.f, e.ix); }).join("");
    });
    $("#statpagebody").innerHTML = d;
    $$("#statpage a[data-go]").forEach(function (a) { a.onclick = function (e) { e.preventDefault(); closeStatPage(); nav("map", a.dataset.go, false, true); }; });
    var open = $("#statopen");
    if (open) open.onclick = function () { openStatPage(); };
    $$("#stats .stile").forEach(function (b) { b.onclick = function () { openStatPage(+b.dataset.stat); }; });
    if (route().tab === "stats") animateBars();
  }
  function openStatPage(ix) {
    var pg = $("#statpage"); pg.hidden = false;
    if (ix != null) { var t = $("#st-" + ix); if (t) { $("#statpagescroll").scrollTop = Math.max(0, t.offsetTop - 70); return; } }
    $("#statpagescroll").scrollTop = 0;
  }
  function closeStatPage() { $("#statpage").hidden = true; }
  function initStatPage() {
    $("#spback").onclick = closeStatPage;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#statpage").hidden) closeStatPage(); });
  }
  function statCard(f, ix) {
    var h = '<div class="scard"' + (ix != null ? ' id="st-' + ix + '"' : "") + '><div class="sthead"><h3>' + esc(f.label) + "</h3>" + (f.status ? badge(f.status) : "") + '</div><div class="asof">as of ' + esc(f.asOfNote || fmtDate(f.asOf)) + "</div>";
    if (f.headline) h += '<div class="big"' + (f.tone ? ' style="color:' + esc(f.tone) + '"' : "") + ">" + esc(f.headline) + "</div>";
    if (f.sub) h += '<div class="ssub">' + esc(f.sub) + "</div>";
    if (f.series && f.series.length > 1) h += spark(f.series);
    if (f.rows) h += partyBlock(f.rows);
    else if (f.ukraine || f.russia) h += claimsBlock(f, f.independent);
    if (f.text) h += bulletsHTML(f.text);
    if (f.note) h += '<p class="note">' + esc(f.note) + "</p>";
    if (f.sources && f.sources.length) h += srcList(f.sources.map(function (id) { return S.srcById[id] || { id: id, title: id, url: "#" }; }));
    return h + "</div>";
  }
  // Small line chart for a stat's series (e.g. oil prices), scaled to the data, each value labelled.
  function spark(series) {
    var vals = series.map(function (p) { return p.value; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = hi - lo || 1;
    var W = 320, x0 = 26, step = (W - 2 * x0) / (series.length - 1), Y = function (v) { return 92 - ((v - lo) / span) * 64; };
    var pts = series.map(function (p, n) { return (x0 + n * step).toFixed(1) + "," + Y(p.value).toFixed(1); });
    var g = '<svg class="spark" viewBox="0 0 ' + W + ' 122" role="img" aria-label="Chart"><polyline points="' + pts.join(" ") + '"/>';
    series.forEach(function (p, n) { var x = x0 + n * step, y = Y(p.value); g += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5"/><text class="v" x="' + x.toFixed(1) + '" y="' + (y - 9).toFixed(1) + '">' + esc(p.value % 1 ? p.value.toFixed(1) : p.value) + '</text><text class="l" x="' + x.toFixed(1) + '" y="116">' + esc(p.label) + "</text>"; });
    return g + "</svg>";
  }
  function animateBars() {
    var f = $$("#stats .fill"); f.forEach(function (x) { x.style.transition = "none"; x.style.width = "0"; });
    requestAnimationFrame(function () { requestAnimationFrame(function () { f.forEach(function (x, n) { x.style.transition = ""; x.style.transitionDelay = n * 90 + "ms"; x.style.width = x.dataset.w + "%"; }); }); });
  }

  /* ---------- Labels modal ---------- */
  function initModal() {
    $("#labelsbtn").onclick = function () {
      var g = S.cfg ? S.cfg.groups : [];
      $("#modalbody").innerHTML = "<h3>What the labels mean</h3>" + Object.keys(STATUS).map(function (k) { return '<div class="lrow"><span>' + badge(k) + "</span><span>" + esc(statusText(k)) + "</span></div>"; }).join("") +
        '<div class="mkey">' + g.map(function (x) { return '<span><i class="dd" style="background:' + esc(x.color) + '"></i>' + esc(x.label) + "</span>"; }).join("") +
        '<span><i class="dd" style="border:1.6px dashed #f87171"></i>Dashed red ring: disputed</span>' +
        '<span><i class="dd" style="border:1.6px solid #9ca3af"></i>Expanding rings: events on the selected day</span>' +
        '<span><i class="dd" style="border:2px solid var(--cyan)"></i>Cyan glow: new since your last visit</span>' +
        (S.doc && S.doc.lanes && S.doc.lanes.length ? '<span><i class="dd lanekey"></i>Moving dashed line: shipping lane, coloured by status</span>' : "") +
        (S.cfg && S.cfg.mapNote ? "<span>" + esc(S.cfg.mapNote) + "</span>" : "") + "</div>";
      $("#modal").hidden = false;
    };
    $("#modalclose").onclick = closeModal;
    $("#modal").onclick = function (e) { if (e.target.id === "modal") closeModal(); };
  }
  function closeModal() { $("#modal").hidden = true; }

  /* ---------- Refresh: button + pull down on Feed/Stats ---------- */
  function initRefresh() {
    $("#refresh").onclick = function () { refresh(true); };
    ["#tab-feed", "#tab-stats"].forEach(function (sel) {
      var t = $(sel), y0 = null, dy = 0;
      t.addEventListener("touchstart", function (e) { y0 = t.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
      t.addEventListener("touchmove", function (e) { if (y0 != null) dy = e.touches[0].clientY - y0; }, { passive: true });
      t.addEventListener("touchend", function () { if (y0 != null && dy > 80) refresh(true); y0 = null; dy = 0; });
    });
  }

  boot();
})();
