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
      el.innerHTML = '<span class="n"></span><span class="st"></span>';
      el.querySelector(".n").textContent = v.short;
      el.addEventListener("click", function (e) { e.stopPropagation(); api.openVenue(v.id); });
      var mk = new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -6] }).setLngLat(ll(v.label || v.shape[0])).addTo(map);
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
        new maplibregl.Marker({ element: el }).setLngLat(ll(h.at)).addTo(map);
        nameEls.push({ el: el, pri: h.nick ? 2.5 : 2 });
      });
      names.forEach(function (n) {
        var el = document.createElement("div"); el.className = "m3-name " + n.cls;
        el.innerHTML = "<b></b>"; el.querySelector("b").textContent = n.text;
        if (n.col) el.style.setProperty("--lm", n.col);
        new maplibregl.Marker({ element: el }).setLngLat(ll(n.at)).addTo(map);
        nameEls.push({ el: el, pri: n.pri });
      });
      nameEls.sort(function (a, b) { return b.pri - a.pri; });
    }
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

    function update() {
      if (!ready) return;
      map.getSource("venues").setData(venueData());
      map.getSource("route").setData(routeData());
      if (map.getSource("crowd")) map.getSource("crowd").setData(crowdData());
      // a small "Crowded" tag above each busy venue near the route (HTML, so it sits above the buildings)
      var cr = api.crowd ? api.crowd() : null, want = {};
      (cr ? cr.venues : []).forEach(function (v) {
        want[v.id] = 1;
        if (!crowdMk[v.id]) { var d = document.createElement("div"); d.className = "m3-crowd"; d.textContent = "Crowded"; crowdMk[v.id] = new maplibregl.Marker({ element: d, anchor: "top", offset: [0, 14] }).setLngLat(ll(v.at)).addTo(map); }
        crowdMk[v.id].getElement().classList.toggle("live", !!v.live);
      });
      Object.keys(crowdMk).forEach(function (id) { if (!want[id]) { crowdMk[id].remove(); delete crowdMk[id]; } });
      mapped.forEach(function (v) {
        var L = markers[v.id] || (markers[v.id] = labelFor(v)), s = api.status(v.id);
        var st = L.el.querySelector(".st");
        st.textContent = s.text; st.className = "st " + s.cls; st.hidden = !s.text;
        L.el.classList.toggle("sel", api.selected() === v.id);
        L.el.classList.toggle("quiet", s.cls === "done" && api.selected() !== v.id);
      });
      var me = api.me();
      if (me) {
        if (!meMk) { var d = document.createElement("div"); d.className = "m3-me"; meMk = new maplibregl.Marker({ element: d }).setLngLat(ll(me)).addTo(map); }
        else meMk.setLngLat(ll(me));
      } else if (meMk) { meMk.remove(); meMk = null; }
    }

    function open(container) {
      maplibregl.setWorkerUrl(api.base + "vendor/maplibre/maplibre-gl-csp-worker.js");
      var dem = { type: "raster-dem", tiles: [new URL(api.base + "terrain/{z}/{x}/{y}.png", location.href).href.replace(/%7B/g, "{").replace(/%7D/g, "}")], encoding: "terrarium", tileSize: 256, minzoom: 11, maxzoom: 14, bounds: [72.9, 19.118, 72.926, 19.146], attribution: "Terrain: Copernicus DEM GLO-30 (ESA)" };
      var focus = api.focus();
      map = new maplibregl.Map({
        container: container, center: focus ? ll(focus) : [72.9133, 19.1330], zoom: focus ? 16.6 : 15.4, pitch: 58, bearing: -20,
        maxPitch: 72, minZoom: 14, maxZoom: 19.5, maxBounds: [[72.892, 19.112], [72.934, 19.152]],
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2), attributionControl: { compact: true },
        style: {
          version: 8,
          sources: {
            dem: dem, hs: Object.assign({}, dem, { attribution: "" }),
            campus: { type: "geojson", data: campus }, grounds: { type: "geojson", data: grounds },
            roads: { type: "geojson", data: roads }, paths: { type: "geojson", data: paths },
            bld: { type: "geojson", data: buildings, attribution: "Buildings: iitbmap, © OpenStreetMap contributors" },
            venues: { type: "geojson", data: venueData() }, route: { type: "geojson", data: routeData() }, crowd: { type: "geojson", data: crowdData() }
          },
          terrain: { source: "dem", exaggeration: 1.4 },
          layers: [
            { id: "bg", type: "background", paint: { "background-color": "#07051A" } },
            { id: "campus", type: "fill", source: "campus", paint: { "fill-color": "#141038" } },
            { id: "hs", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": 0.55, "hillshade-shadow-color": "#03020C", "hillshade-highlight-color": "#3B2C8C", "hillshade-accent-color": "#1A1448" } },
            { id: "grounds", type: "fill", source: "grounds", paint: { "fill-color": "#1E5A4E", "fill-opacity": 0.45 } },
            { id: "roads", type: "line", source: "roads", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3A3192", "line-width": ["interpolate", ["exponential", 2], ["zoom"], 14, 1, 17, 6, 19, 22] } },
            { id: "paths", type: "line", source: "paths", paint: { "line-color": "#46B3C2", "line-opacity": 0.35, "line-width": 1, "line-dasharray": [2, 2] } },
            { id: "crowd", type: "fill", source: "crowd", paint: { "fill-color": "#FF4D6D", "fill-opacity": ["case", ["==", ["get", "live"], 1], 0.32, 0.18] } },
            { id: "crowd-edge", type: "line", source: "crowd", paint: { "line-color": "#FF4D6D", "line-width": 1.5, "line-dasharray": [2, 2], "line-opacity": 0.8 } },
            { id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#F7D23E", "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.5, 18, 7] } },
            // Ordinary buildings: see-through glass with a faint window grid (OpenMapTiles-style 3D buildings).
            { id: "bld", type: "fill-extrusion", source: "bld", filter: ["!", ["has", "col"]], paint: { "fill-extrusion-pattern": "mi-win", "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.62 } },
            // Landmarks, hostels and departments keep their own colours, a little more solid.
            { id: "bld-col", type: "fill-extrusion", source: "bld", filter: ["has", "col"], paint: { "fill-extrusion-color": ["get", "col"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.82, "fill-extrusion-vertical-gradient": true } },
            { id: "venues", type: "fill-extrusion", source: "venues", paint: { "fill-extrusion-color": ["get", "col"], "fill-extrusion-height": ["+", ["get", "h"], ["*", ["get", "sel"], 4]], "fill-extrusion-opacity": 0.95 } }
          ]
        }
      });
      if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() });
      // The window texture is drawn here (no sprite file to fetch): indigo glass, lighter mullions, a few lit windows.
      map.on("styleimagemissing", function (e) {
        if (e.id !== "mi-win" || map.hasImage("mi-win")) return;
        var n = 64, cv = document.createElement("canvas"); cv.width = cv.height = n;
        var g = cv.getContext("2d");
        g.fillStyle = "#29226F"; g.fillRect(0, 0, n, n);
        // 4 x 4 windows per tile; a few warm or cool ones are lit
        var lit = { 1: "rgba(247,210,62,.45)", 6: "rgba(122,167,255,.35)", 11: "rgba(247,210,62,.3)", 14: "rgba(255,122,198,.3)" };
        for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
          g.fillStyle = lit[r * 4 + c] || "rgba(20,16,56,.75)";
          g.fillRect(c * 16 + 5, r * 16 + 4, 7, 8);
        }
        var d = g.getImageData(0, 0, n, n);
        map.addImage("mi-win", { width: n, height: n, data: new Uint8Array(d.data.buffer) });
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(namesControl(), "top-right");
      map.on("moveend", declutter);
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
    function resize() { if (map) { map.resize(); if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() }); } }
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
      var stop = function () { w.stop = true; };
      ["mousedown", "touchstart", "wheel"].forEach(function (k) { map.once(k, stop); });
      if (reduce) { map.jumpTo({ center: ll(p[p.length - 1]), zoom: 17.2, pitch: 60, bearing: bearing(p[0], p[p.length - 1]) }); return; }
      map.easeTo({ center: ll(p[0]), zoom: 18, pitch: 68, bearing: bearing(p[0], p[1]), duration: 1200 });
      var step = function () {
        if (w.stop || walking !== w) return;
        w.i++;
        if (w.i >= p.length) { map.easeTo({ zoom: 17, pitch: 55, duration: 1200 }); walking = null; return; }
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
    return { open: open, update: update, fly: fly, resize: resize, walk: walk, view: view, setView: setView };
  };
})();
