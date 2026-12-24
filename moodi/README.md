# Mood Indigo Companion

Unofficial live programme and IIT Bombay campus map for Mood Indigo 2026 (20 to 24 December).
Built on LitFest Companion (`../litfest/`): plain HTML, CSS and JavaScript, no build step, offline PWA.
Live at https://somdeepkundu.github.io/moodi/ (unlisted, `noindex`). Demo a moment with `?demo=2026-12-22T20:10`.

## Data
Both data files are generated. Do not edit them by hand.

```bash
curl -s 'https://moodi.org/api/public/bundle?c=days,venues,events' -o /tmp/bundle.json
git clone --depth 1 https://github.com/iitb-oss/iitbmap /tmp/iitbmap
python3 tools/build_data.py --bundle /tmp/bundle.json --iitbmap /tmp/iitbmap/src
```

- `data/programme.js`: every event from moodi.org's public schedule feed. A show that ends past midnight
  keeps an end time past 24:00, and the app keeps it on the evening's programme after 12 AM.
- `data/campus.js`: buildings, grounds, roads, gates and the walking network from
  [iitbmap](https://github.com/iitb-oss/iitbmap) (MIT, from OpenStreetMap, ODbL), in metres east and south of
  the map centre. Because the map is to scale, live GPS needs no on-site calibration.
- Venue places and rooms are set in `PLACES` and `ROOMS` in `tools/build_data.py`. NCC Ground's point was
  given by Somdeep (moodi.org reuses the Gymkhana pin). SPL and OSP have no published location, so their
  events are listed without a map pin.

After a data or code change, bump `VERSION` in `sw.js` and `assets/js/app.js`.

Festival content belongs to the Mood Indigo organisers. Code MIT. Fonts: Poppins and Anton (OFL).

## 3D view

The 3D button loads `vendor/maplibre/` (MapLibre GL JS 4.7.1, BSD-3-Clause, see its LICENSE.txt) and `assets/js/map3d.js` only when used. Buildings are extruded by floor count from iitbmap / OpenStreetMap (ODbL). The ground follows `terrain/` (Terrarium tiles from Copernicus DEM GLO-30, © ESA, made for the campus-chanda app). No basemap tiles are fetched.

## Light theme basemap

In the light theme the 3D map sits on `basemap/campus.pmtiles`, a 1.4 MB extract of OpenStreetMap vector tiles for the campus (© OpenStreetMap contributors, ODbL) from the Protomaps daily build of 24 Dec 2026. It is read with `vendor/pmtiles/pmtiles.js` (BSD-3-Clause). `basemap/paper-layers.js` holds the Protomaps basemap layers (BSD-3-Clause) recoloured to a cream "paper" look, with labels and buildings left out because the app draws its own. To refresh it: `pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles basemap/campus.pmtiles --bbox=72.8990,19.1180,72.9260,19.1460 --maxzoom=15`.

## Share image

`assets/img/thumbnail.jpg` (the link preview) was generated with Google Gemini (Neon model) from a prompt by Somdeep, then the official Mood Indigo logo was placed over the generated one and the image cropped to 1200 × 630.

## How-to tour and after the fest

A guided tour (spotlight on each real control with a card beside it, the pattern from the Durga Pujo map) opens on a first visit and from the ? button. After the last show on 24 December the app opens a "That's a wrap" popup whose main button starts the tour. Closing it keeps it closed on that phone (`mi-wrap-2026` in local storage). Add `?wrap` to the address to see it any time. A contact bar (LinkedIn, GitHub, email, contact page) sits at the left edge, as on the main site.
