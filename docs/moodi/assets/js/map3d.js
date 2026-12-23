/* Mood Indigo Companion: 3D campus view (MapLibre GL, loaded only when 3D is switched on).
   Buildings are extruded by floor count from iitbmap/OpenStreetMap, the ground follows the
   Copernicus GLO-30 terrain, and venues glow with the same live status as the 2D map.
   No basemap tiles: everything is drawn from the app's own data, so it works offline. */
(function () {
  "use strict";
  var COL = { live: "#FF4D6D", soon: "#F7D23E", open: "#F0A030", idle: "#5B4F99", none: "#5B4F99", indoor: "#8B7CF6", outdoor: "#F0A030" };

  window.MoodIndigo3D = function (api) {
    var C = api.C, map = null, markers = {}, meMk = null, ready = false;
    var R = 6371008, RAD = Math.PI / 180, c0 = C.geo.centre;
    function ll(p) { return [c0[1] + p[0] / (RAD * R * Math.cos(c0[0] * RAD)), c0[0] - p[1] / (RAD * R)]; }
    function ring(pts) { var r = pts.map(ll); r.push(r[0]); return r; }
    function poly(pts, props) { return { type: "Feature", properties: props || {}, geometry: { type: "Polygon", coordinates: [ring(pts)] } }; }
    function line(pts, props) { return { type: "Feature", properties: props || {}, geometry: { type: "LineString", coordinates: pts.map(ll) } }; }
    function fc(f) { return { type: "FeatureCollection", features: f }; }

    var lv = C.buildingLevels || [];
    var buildings = fc(C.buildings.map(function (b, i) { return lv[i] === -1 ? null : poly(b, { h: Math.max(1, lv[i] || 2) * 3.2 }); }).filter(Boolean));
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
    function hostelLabels() {
      (C.hostels || []).forEach(function (h) {
        var el = document.createElement("div"); el.className = "m3-hostel"; el.textContent = h.short;
        new maplibregl.Marker({ element: el }).setLngLat(ll(h.at)).addTo(map);
      });
    }

    function update() {
      if (!ready) return;
      map.getSource("venues").setData(venueData());
      map.getSource("route").setData(routeData());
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
            venues: { type: "geojson", data: venueData() }, route: { type: "geojson", data: routeData() }
          },
          terrain: { source: "dem", exaggeration: 1.4 },
          layers: [
            { id: "bg", type: "background", paint: { "background-color": "#07051A" } },
            { id: "campus", type: "fill", source: "campus", paint: { "fill-color": "#141038" } },
            { id: "hs", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": 0.55, "hillshade-shadow-color": "#03020C", "hillshade-highlight-color": "#3B2C8C", "hillshade-accent-color": "#1A1448" } },
            { id: "grounds", type: "fill", source: "grounds", paint: { "fill-color": "#1E5A4E", "fill-opacity": 0.45 } },
            { id: "roads", type: "line", source: "roads", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3A3192", "line-width": ["interpolate", ["exponential", 2], ["zoom"], 14, 1, 17, 6, 19, 22] } },
            { id: "paths", type: "line", source: "paths", paint: { "line-color": "#46B3C2", "line-opacity": 0.35, "line-width": 1, "line-dasharray": [2, 2] } },
            { id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#F7D23E", "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.5, 18, 7] } },
            { id: "bld", type: "fill-extrusion", source: "bld", paint: { "fill-extrusion-color": ["interpolate", ["linear"], ["get", "h"], 3, "#1F1858", 20, "#30278A", 40, "#4536AE"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.88, "fill-extrusion-vertical-gradient": true } },
            { id: "venues", type: "fill-extrusion", source: "venues", paint: { "fill-extrusion-color": ["get", "col"], "fill-extrusion-height": ["+", ["get", "h"], ["*", ["get", "sel"], 4]], "fill-extrusion-opacity": 0.95 } }
          ]
        }
      });
      if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.on("click", "venues", function (e) { var f = e.features && e.features[0]; if (f) api.openVenue(f.properties.id); });
      map.on("mouseenter", "venues", function () { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "venues", function () { map.getCanvas().style.cursor = ""; });
      map.on("load", function () {
        ready = true; hostelLabels(); update();
        var at = container && document.querySelector("#" + container + " .maplibregl-ctrl-attrib");
        if (at) at.classList.remove("maplibregl-compact-show");
      });
      return map;
    }
    function fly(p) { if (map && p) map.easeTo({ center: ll(p), zoom: Math.max(map.getZoom(), 16.6), duration: 700 }); }
    function resize() { if (map) { map.resize(); if (api.inset) map.setPadding({ top: 0, left: 0, right: 0, bottom: api.inset() }); } }
    return { open: open, update: update, fly: fly, resize: resize };
  };
})();
