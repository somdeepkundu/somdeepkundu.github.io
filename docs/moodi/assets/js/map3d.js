/* Mood Indigo Companion: 3D campus view (MapLibre GL, loaded only when 3D is switched on).
   Buildings are extruded by floor count from iitbmap/OpenStreetMap, the ground follows the
   Copernicus GLO-30 terrain, and venues glow with the same live status as the 2D map.
   No basemap tiles: everything is drawn from the app's own data, so it works offline. */
(function () {
  "use strict";
  var COL = { live: "#FF4D6D", soon: "#F7D23E", open: "#F0A030", idle: "#5B4F99", none: "#5B4F99", indoor: "#8B7CF6", outdoor: "#F0A030" };

  window.MoodIndigo3D = function (api) {
    var C = api.C, map = null, markers = {}, meMk = null, ready = false, crowdMk = {};
    var R = 6371008, RAD = Math.PI / 180, c0 = C.geo.centre;
    function ll(p) { return [c0[1] + p[0] / (RAD * R * Math.cos(c0[0] * RAD)), c0[0] - p[1] / (RAD * R)]; }
    function ring(pts) { var r = pts.map(ll); r.push(r[0]); return r; }
    function poly(pts, props) { return { type: "Feature", properties: props || {}, geometry: { type: "Polygon", coordinates: [ring(pts)] } }; }
    function line(pts, props) { return { type: "Feature", properties: props || {}, geometry: { type: "LineString", coordinates: pts.map(ll) } }; }
    function fc(f) { return { type: "FeatureCollection", features: f }; }

    var lv = C.buildingLevels || [], info = C.buildingInfo || [];
    var HOSTEL = "#4A63C9", DEPT = "#3A3096";
    function centre(pts) { var x = 0, y = 0; pts.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; }
    var names = []; // name labels for landmarks and departments (hostels come from C.hostels)
    var buildings = fc(C.buildings.map(function (b, i) {
      if (lv[i] === -1) return null;
      var bi = info[i] || {}, col = bi.k === "l" ? bi.col : bi.k === "h" ? HOSTEL : null; // departments and the rest get the glass texture
      if (bi.k === "l" || bi.k === "d") names.push({ text: bi.name, at: centre(b), pri: bi.k === "l" ? 3 : 1, cls: bi.k === "l" ? "lm" : "dept", col: bi.k === "l" ? bi.col : null });
      var props = { h: Math.max(1, lv[i] || 2) * 3.2 };
      if (col) props.col = col;
      return poly(b, props);
    }).filter(Boolean));
    // One label per name (a landmark split over several footprints gets one label).
    var seenName = {};
    names = names.filter(function (n) { if (seenName[n.text]) return false; seenName[n.text] = 1; return true; });
    var campus = fc([poly(C.campus)].concat((C.campusExtra || []).map(function (r) { return poly(r); })));
    var grounds = fc((C.grounds || []).map(function (g) { return poly(g); }));
    var roads = fc((C.roads || []).map(function (r) { return line(r.pts, { w: r.w || 8 }); }));
    var paths = fc((C.paths || []).filter(function (p) { return !p.hidden; }).map(function (p) { return line(p.pts); }));
    var mapped = C.venues.filter(function (v) { return !v.unmapped && (v.shape || []).length; });

    function venueData() {
      return fc(mapped.map(function (v) {
        var st = api.status(v.id), indoor = v.type === "indoor";
        var col = st.state === "live" ? COL.live : st.state === "soon" ? COL.soon : (st.state === "idle" || st.state === "none") ? COL.idle : (indoor ? COL.indoor : COL.outdoor);
        var h = indoor ? Math.max(2, v.levels || 3) * 3.2 + 1.5 : 1.2;
        return poly(v.shape, { id: v.id, col: col, h: h, sel: api.selected() === v.id ? 1 : 0 });
      }));
    }
    // Busy venues near the route: soft red discs (about 60 m across), stronger when the show is on now.
    function crowdData() {
      var c = api.crowd ? api.crowd() : null;
      return fc(c ? c.venues.map(function (v) {
        var ring = [], k;
        for (k = 0; k <= 32; k++) { var a = k / 32 * Math.PI * 2; ring.push(ll([v.at[0] + Math.cos(a) * 32, v.at[1] + Math.sin(a) * 32])); }
        return { type: "Feature", properties: { live: v.live ? 1 : 0 }, geometry: { type: "Polygon", coordinates: [ring] } };
      }) : []);
    }
    function routeData() { var r = api.route(); return fc(r && r.pts && r.pts.length > 1 ? [line(r.pts)] : []); }

    function labelFor(v) {
      var el = document.createElement("button");
      el.type = "button"; el.className = "m3-label";
      el.innerHTML = '<span class="spk" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' + '<span class="n"></span><span class="st"></span>';
      el.querySelector(".n").textContent = v.short;
      el.addEventListener("click", function (e) { e.stopPropagation(); api.openVenue(v.id); });
      var mk = marker({ element: el, anchor: "bottom", offset: [0, -6] }).setLngLat(ll(v.label || v.shape[0])).addTo(map);
      return { mk: mk, el: el };
    }
    // Building names (landmarks, departments, hostels): on/off switch, and never two on top of each other.
    var nameEls = [], namesOn = true;
    try { namesOn = localStorage.getItem("mi-names3d") !== "off"; } catch (e) {}
    function nameLabels() {
      (C.hostels || []).forEach(function (h) {
        var el = document.createElement("div"); el.className = "m3-name hostel";
        el.innerHTML = "<b></b>" + (h.nick ? "<i></i>" : "");
        el.querySelector("b").textContent = h.short;
        if (h.nick) el.querySelector("i").textContent = h.nick;
        marker({ element: el }).setLngLat(ll(h.at)).addTo(map);
        nameEls.push({ el: el, pri: h.nick ? 2.5 : 2 });
      });
      names.forEach(function (n) {
        var el = document.createElement("div"); el.className = "m3-name " + n.cls;
        el.innerHTML = "<b></b>"; el.querySelector("b").textContent = n.text;
        if (n.col) el.style.setProperty("--lm", n.col);
        marker({ element: el }).setLngLat(ll(n.at)).addTo(map);
        nameEls.push({ el: el, pri: n.pri });
      });
      nameEls.sort(function (a, b) { return b.pri - a.pri; });
    }
    /* MapLibre fades a marker hidden behind terrain by reading one pixel back from the GPU, twice per marker
       every 100 ms. With 70 labels that is over a thousand GPU stalls a second while the camera moves, which
       made "Walk it in 3D" stutter after a few turns. Labels here are never hidden by the ground, so skip it. */
    /* Scale bar worked out from the zoom and latitude. MapLibre's own one calls unproject() on every move,
       which over terrain reads pixels back from the GPU and stalls each frame of a camera glide. */
    function scaleControl() {
      var el = document.createElement("div"); el.className = "maplibregl-ctrl maplibregl-ctrl-scale";
      var steps = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000], raf = 0;
      function draw() {
        raf = 0;
        var mpp = 78271.517 * Math.cos(map.getCenter().lat * RAD) / Math.pow(2, map.getZoom()), m = steps[0];
        for (var i = 0; i < steps.length; i++) if (steps[i] / mpp <= 110) m = steps[i];
        el.style.width = Math.round(m / mpp) + "px";
        el.textContent = m >= 1000 ? (m / 1000) + " km" : m + " m";
      }
      return {
        onAdd: function () { map.on("move", function () { if (!raf) raf = requestAnimationFrame(draw); }); draw(); return el; },
        onRemove: function () { el.remove(); }
      };
    }
    function marker(o) { var m = new maplibregl.Marker(o); m._updateOpacity = function () {}; return m; }
    var declT = 0, declDone = false;
    function declutter() {
      clearTimeout(declT);
      declT = setTimeout(function () {
        var boxes = [];
        mapped.forEach(function (v) { var L = markers[v.id]; if (L) boxes.push(L.el.getBoundingClientRect()); });
        nameEls.forEach(function (n) {
          n.el.classList.remove("hide");
          if (!namesOn) { n.el.classList.add("off"); return; }
          n.el.classList.remove("off");
          var r = n.el.getBoundingClientRect();
          var hit = r.width === 0 || boxes.some(function (b) { return r.left < b.right + 2 && r.right > b.left - 2 && r.top < b.bottom + 2 && r.bottom > b.top - 2; });
          if (hit) n.el.classList.add("hide"); else boxes.push(r);
        });
      }, 60);
    }
    function namesControl() {
      var box = document.createElement("div"); box.className = "maplibregl-ctrl maplibregl-ctrl-group m3-names-ctrl";
      var b = document.createElement("button"); b.type = "button"; b.className = "m3-names-btn"; b.textContent = "Aa";
      function sync() { b.setAttribute("aria-pressed", String(namesOn)); b.title = namesOn ? "Hide building names" : "Show building names"; b.setAttribute("aria-label", b.title); }
      b.addEventListener("click", function () { namesOn = !namesOn; try { localStorage.setItem("mi-names3d", namesOn ? "on" : "off"); } catch (e) {} sync(); declutter(); });
      sync(); box.appendChild(b);
      return { onAdd: function () { return box; }, onRemove: function () { box.remove(); } };
    }

    var sent = {};
    function setIf(id, data) {
      var src = map.getSource(id), key = JSON.stringify(data);
      if (!src || sent[id] === key) return;
      sent[id] = key; src.setData(data);
    }
    function update() {
      if (!ready || map.getContainer().classList.contains("off")) return; // hidden: set3d calls update() again when shown
      // only send data the map does not already have (each setData re-tiles the layer in a worker)
      setIf("venues", venueData()); setIf("route", routeData()); setIf("crowd", crowdData());
      // a small "Crowded" tag above each busy venue near the route (HTML, so it sits above the buildings)
      var cr = api.crowd ? api.crowd() : null, want = {};
      (cr ? cr.venues : []).forEach(function (v) {
        want[v.id] = 1;
        if (!crowdMk[v.id]) { var d = document.createElement("div"); d.className = "m3-crowd"; d.textContent = "Crowded"; crowdMk[v.id] = marker({ element: d, anchor: "top", offset: [0, 14] }).setLngLat(ll(v.at)).addTo(map); }
        crowdMk[v.id].getElement().classList.toggle("live", !!v.live);
      });
      Object.keys(crowdMk).forEach(function (id) { if (!want[id]) { crowdMk[id].remove(); delete crowdMk[id]; } });
      mapped.forEach(function (v) {
        var L = markers[v.id] || (markers[v.id] = labelFor(v)), s = api.status(v.id);
        var st = L.el.querySelector(".st");
        st.textContent = s.text; st.className = "st " + s.cls; st.hidden = !s.text;
        L.el.classList.toggle("sel", api.selected() === v.id);
        L.el.classList.toggle("live-now", s.cls === "live");
        L.el.classList.toggle("quiet", s.cls === "done" && api.selected() !== v.id);
      });
      var me = api.me();
      if (me) {
        if (!meMk) { var d = document.createElement("div"); d.className = "m3-me"; meMk = marker({ element: d }).setLngLat(ll(me)).addTo(map); }
        else meMk.setLngLat(ll(me));
      } else if (meMk) { meMk.remove(); meMk = null; }
    }

    /* Two looks: night (dark theme) and paper (light theme, on the Protomaps OpenStreetMap basemap). */
    var THEMES = {
      dark: { bg: "#07051A", campus: "#141038", campusOp: 1, hsEx: 0.55, hsShadow: "#03020C", hsLight: "#3B2C8C", hsAccent: "#1A1448",
        grounds: "#1E5A4E", groundsOp: 0.45, ownRoads: true, roads: "#3A3192", paths: "#46B3C2", pathsOp: 0.35,
        route: "#F7D23E", routeCasing: "rgba(7,5,26,.85)", win: "mi-win", winOp: 0.62, paper: false },
      light: { bg: "#F4EFE4", campus: "#EFE6D2", campusOp: 0.35, hsEx: 0.35, hsShadow: "#9C8F78", hsLight: "#FFFDF6", hsAccent: "#D8CCB3",
        grounds: "#B9D49A", groundsOp: 0.55, ownRoads: false, roads: "#FFFDF7", paths: "#2F8E9B", pathsOp: 0.55,
        route: "#D2122E", routeCasing: "#FFFDF7", win: "mi-win-l", winOp: 0.9, paper: true }
    };
    var theme = api.theme && api.theme() === "light" ? "light" : "dark";
    var dem = { type: "raster-dem", tiles: [new URL(api.base + "terrain/{z}/{x}/{y}.png", location.href).href.replace(/%7B/g, "{").replace(/%7D/g, "}")], encoding: "terrarium", tileSize: 256, minzoom: 11, maxzoom: 14, bounds: [72.9, 19.118, 72.926, 19.146], attribution: "Terrain: Copernicus DEM GLO-30 (ESA)" };
    function styleFor(t) {
      var P = THEMES[t];
      return {
          version: 8,
          sources: {
            dem: dem, hs: Object.assign({}, dem, { attribution: "" }),
            protomaps: { type: "vector", url: "pmtiles://" + new URL(api.base + "basemap/campus.pmtiles", location.href).href, attribution: "Basemap: © OpenStreetMap contributors, Protomaps" },
            campus: { type: "geojson", data: campus }, grounds: { type: "geojson", data: grounds },
            roads: { type: "geojson", data: roads }, paths: { type: "geojson", data: paths },
            bld: { type: "geojson", data: buildings, attribution: "Buildings: iitbmap, © OpenStreetMap contributors" },
            venues: { type: "geojson", data: venueData() }, route: { type: "geojson", data: routeData() }, crowd: { type: "geojson", data: crowdData() }
          },
          terrain: { source: "dem", exaggeration: 1.4 },
          layers: [
            { id: "bg", type: "background", paint: { "background-color": P.bg } },
          ].concat((window.MI_PAPER_LAYERS || []).filter(function (l) { return l.id !== "background"; }).map(function (l) {
            // paper layers are always in the style and only shown in the light theme, so switching theme is a visibility flip, not a style reload
            return Object.assign({}, l, { layout: Object.assign({}, l.layout, { visibility: P.paper ? "visible" : "none" }) });
          })).concat([
            { id: "campus", type: "fill", source: "campus", paint: { "fill-color": P.campus, "fill-opacity": P.campusOp } },
            { id: "hs", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": P.hsEx, "hillshade-shadow-color": P.hsShadow, "hillshade-highlight-color": P.hsLight, "hillshade-accent-color": P.hsAccent } },
            { id: "grounds", type: "fill", source: "grounds", paint: { "fill-color": P.grounds, "fill-opacity": P.groundsOp } },
            { id: "roads", type: "line", source: "roads", layout: { "line-cap": "round", "line-join": "round", visibility: P.ownRoads ? "visible" : "none" }, paint: { "line-color": P.roads, "line-width": ["interpolate", ["exponential", 2], ["zoom"], 14, 1, 17, 6, 19, 22] } },
            { id: "paths", type: "line", source: "paths", paint: { "line-color": P.paths, "line-opacity": P.pathsOp, "line-width": 1, "line-dasharray": [2, 2] } },
            { id: "crowd", type: "fill", source: "crowd", paint: { "fill-color": "#FF4D6D", "fill-opacity": ["case", ["==", ["get", "live"], 1], 0.32, 0.18] } },
            { id: "crowd-edge", type: "line", source: "crowd", paint: { "line-color": "#FF4D6D", "line-width": 1.5, "line-dasharray": [2, 2], "line-opacity": 0.8 } },
            { id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": P.routeCasing, "line-width": ["interpolate", ["linear"], ["zoom"], 14, 5, 18, 12] } },
            { id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": P.route, "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.5, 18, 7] } },
            // Ordinary buildings: see-through glass with a faint window grid (OpenMapTiles-style 3D buildings).
            { id: "bld", type: "fill-extrusion", source: "bld", filter: ["!", ["has", "col"]], paint: { "fill-extrusion-pattern": P.win, "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": P.winOp } },
            // Landmarks, hostels and departments keep their own colours, a little more solid.
            { id: "bld-col", type: "fill-extrusion", source: "bld", filter: ["has", "col"], paint: { "fill-extrusion-color": ["get", "col"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.82, "fill-extrusion-vertical-gradient": true } },
            { id: "venues", type: "fill-extrusion", source: "venues", paint: { "fill-extrusion-color": ["get", "col"], "fill-extrusion-height": ["+", ["get", "h"], ["*", ["get", "sel"], 4]], "fill-extrusion-opacity": 0.95 } }
          ])
        };
    }
    // phones with few cores or little memory draw fewer pixels
    var weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!(navigator.connection && navigator.connection.saveData);
    function open(container) {
      maplibregl.setWorkerUrl(api.base + "vendor/maplibre/maplibre-gl-csp-worker.js");
      if (window.pmtiles && !window.__miPm) { window.__miPm = true; maplibregl.addProtocol("pmtiles", new pmtiles.Protocol().tile); }
      document.getElementById(container).classList.toggle("light", theme === "light");
      var focus = api.focus();
      map = new maplibregl.Map({
        container: container, center: focus ? ll(focus) : [72.9133, 19.1330], zoom: focus ? 16.6 : 15.4, pitch: 58, bearing: -20,
        maxPitch: 72, minZoom: 14, maxZoom: 19.5, maxBounds: [[72.892, 19.112], [72.934, 19.152]],
        pixelRatio: Math.min(window.devicePixelRatio || 1, weak ? 1.5 : 2), fadeDuration: weak ? 0 : 300, attributionControl: { compact: true },
        style: styleFor(theme)
      });
      if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() });
      // The window texture is drawn here (no sprite file to fetch): indigo glass, lighter mullions, a few lit windows.
      map.on("styleimagemissing", function (e) {
        if ((e.id !== "mi-win" && e.id !== "mi-win-l") || map.hasImage(e.id)) return;
        var lightWin = e.id === "mi-win-l";
        var n = 64, cv = document.createElement("canvas"); cv.width = cv.height = n;
        var g = cv.getContext("2d");
        // night: indigo glass with a few lit windows; paper: cream walls with slate windows and warm lit ones
        g.fillStyle = lightWin ? "#F6EEDF" : "#29226F"; g.fillRect(0, 0, n, n);
        var lit = lightWin ? { 1: "#F2B33D", 11: "#F2B33D" } : { 1: "rgba(247,210,62,.45)", 6: "rgba(122,167,255,.35)", 11: "rgba(247,210,62,.3)", 14: "rgba(255,122,198,.3)" };
        for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
          g.fillStyle = lit[r * 4 + c] || (lightWin ? "#8F97B8" : "rgba(20,16,56,.75)");
          g.fillRect(c * 16 + 5, r * 16 + 4, 7, 8);
        }
        var d = g.getImageData(0, 0, n, n);
        map.addImage(e.id, { width: n, height: n, data: new Uint8Array(d.data.buffer) });
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(namesControl(), "top-right");
      map.addControl(scaleControl(), "bottom-left");
      liftBottom();
      map.on("moveend", function () { if (!walking) declutter(); }); // during a walk, once at the end
      map.on("idle", function () { if (!declDone) { declDone = true; declutter(); } });
      map.on("movestart", function () { declDone = false; });
      map.on("click", "venues", function (e) { var f = e.features && e.features[0]; if (f) api.openVenue(f.properties.id); });
      map.on("mouseenter", "venues", function () { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "venues", function () { map.getCanvas().style.cursor = ""; });
      map.on("load", function () {
        ready = true; nameLabels(); update(); declutter();
        var at = container && document.querySelector("#" + container + " .maplibregl-ctrl-attrib");
        if (at) at.classList.remove("maplibregl-compact-show");
      });
      return map;
    }
    function fly(p) { if (map && p) map.easeTo({ center: ll(p), zoom: Math.max(map.getZoom(), 16.6), duration: 700 }); }
    // keep the scale bar above the phone's bottom sheet
    function liftBottom() { var el = map && map.getContainer().querySelector(".maplibregl-ctrl-bottom-left"); if (el) el.style.bottom = (api.inset ? api.inset() : 0) + "px"; }
    var lastSize = "";
    function resize() { if (map) { var c = map.getContainer(), sz = c.clientWidth + "x" + c.clientHeight; if (sz !== lastSize) { lastSize = sz; map.resize(); } if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() }); liftBottom(); } }
    /* Walk the route in 3D: the camera starts behind the walker at the start, faces along each
       stretch of path and glides to the destination, then tilts back. Any touch stops it. */
    var walking = null;
    function walk(pts) {
      if (!map || !pts || pts.length < 2) return;
      if (!ready) { map.once("idle", function () { walk(pts); }); return; }
      stopWalk();
      // thin the path to points at least 25 m apart so the camera turns smoothly
      var p = [pts[0]], i;
      for (i = 1; i < pts.length; i++) { var q = p[p.length - 1]; if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) >= 25 || i === pts.length - 1) p.push(pts[i]); }
      var bearing = function (a, b) { return (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + 360) % 360; };
      var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      var w = walking = { i: 0, stop: false };
      var stop = function () { w.stop = true; if (walking === w) walking = null; };
      ["mousedown", "touchstart", "wheel"].forEach(function (k) { map.once(k, stop); });
      if (reduce) { map.jumpTo({ center: ll(p[p.length - 1]), zoom: 17.2, pitch: 60, bearing: bearing(p[0], p[p.length - 1]) }); return; }
      map.easeTo({ center: ll(p[0]), zoom: 18, pitch: 68, bearing: bearing(p[0], p[1]), duration: 1200 });
      var step = function () {
        if (w.stop || walking !== w) return;
        w.i++;
        if (w.i >= p.length) { walking = null; map.easeTo({ zoom: 17, pitch: 55, duration: 1200 }); return; }
        var a = p[w.i - 1], b = p[w.i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        var nb = w.i + 1 < p.length ? bearing(b, p[w.i + 1]) : bearing(a, b);
        map.easeTo({ center: ll(b), bearing: nb, zoom: 18, pitch: 68, duration: Math.max(500, Math.min(2600, d * 22)), easing: function (t) { return t; } });
        map.once("moveend", step);
      };
      map.once("moveend", step);
    }
    function stopWalk() { if (walking) walking.stop = true; walking = null; }
    // Shared place with the flat map: centre in map metres and the width shown in metres.
    function unll(lnglat) { return [(lnglat.lng - c0[1]) * RAD * R * Math.cos(c0[0] * RAD), (c0[0] - lnglat.lat) * RAD * R]; }
    function view() {
      if (!map) return null;
      var w = map.getContainer().clientWidth || 1, mpp = 78271.517 * Math.cos(c0[0] * RAD) / Math.pow(2, map.getZoom());
      return { c: unll(map.getCenter()), span: w * mpp };
    }
    function setView(v) {
      if (!map || !v) return;
      var w = map.getContainer().clientWidth || 1, mpp = v.span / w;
      map.jumpTo({ center: ll(v.c), zoom: Math.log(78271.517 * Math.cos(c0[0] * RAD) / mpp) / Math.LN2 });
    }
    function setTheme(t) {
      t = t === "light" ? "light" : "dark";
      if (!map || t === theme) return;
      theme = t;
      map.getContainer().classList.toggle("light", t === "light");
      if (!ready) { sent = {}; map.setStyle(styleFor(t)); return; }
      // Same sources and layers in both themes: change only colours and which layers show.
      // A full setStyle re-parsed every tile and froze slower phones for a second or more.
      styleFor(t).layers.forEach(function (l) {
        if (!map.getLayer(l.id)) return;
        Object.keys(l.paint || {}).forEach(function (k) { map.setPaintProperty(l.id, k, l.paint[k]); });
        var vis = (l.layout && l.layout.visibility) || "visible";
        if (map.getLayoutProperty(l.id, "visibility") !== vis) map.setLayoutProperty(l.id, "visibility", vis);
      });
    }
    return { open: open, update: update, fly: fly, resize: resize, walk: walk, view: view, setView: setView, setTheme: setTheme };
  };
})();
