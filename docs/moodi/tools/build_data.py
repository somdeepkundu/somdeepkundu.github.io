#!/usr/bin/env python3
"""Build data/programme.js and data/campus.js for the Mood Indigo Companion.

Inputs (pass paths on the command line):
  --bundle    the public schedule JSON from https://moodi.org/api/public/bundle?c=days,venues,events
  --iitbmap   the src/ folder of https://github.com/iitb-oss/iitbmap (MIT licence)

Map units are metres east (x) and south (y) of the map centre, so a GPS fix maps onto the
drawing with no fitting and no on-site calibration.

  python3 tools/build_data.py --bundle bundle.json --iitbmap ../iitbmap/src
"""
import argparse, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data")

# Map extent: the whole IIT Bombay campus boundary (iitbmap) with a small margin.
LAT0, LAT1 = 19.1225, 19.1425
LNG0, LNG1 = 72.9010, 72.9212
CLAT, CLNG = (LAT0 + LAT1) / 2, (LNG0 + LNG1) / 2
R = 6371008.0
RAD = math.pi / 180


def local(lng, lat):
    """Metres east and south of the centre, the same projection as toLocal() in app.js."""
    return [round((lng - CLNG) * RAD * R * math.cos(CLAT * RAD), 1), round(-(lat - CLAT) * RAD * R, 1)]


def geo(x, y):
    return [CLAT - y / (RAD * R), CLNG + x / (RAD * R * math.cos(CLAT * RAD))]


def inside(lng, lat, pad=0.0):
    return LNG0 - pad <= lng <= LNG1 + pad and LAT0 - pad <= lat <= LAT1 + pad


def ring_of(g):
    if g["type"] == "Polygon":
        return g["coordinates"][0]
    if g["type"] == "MultiPolygon":
        return max((p[0] for p in g["coordinates"]), key=len)
    return None


def centroid(pts):
    return [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]


def simplify(pts, tol=0.8):
    """Drop points closer than tol metres to the previous one."""
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) >= tol:
            out.append(p)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def circle(c, r, n=18):
    return [[round(c[0] + r * math.cos(2 * math.pi * i / n), 1), round(c[1] + r * math.sin(2 * math.pi * i / n), 1)] for i in range(n)]


def rect(c, w, h, rot=0):
    a = rot * RAD
    pts = []
    for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
        pts.append([round(c[0] + dx * math.cos(a) - dy * math.sin(a), 1), round(c[1] + dx * math.sin(a) + dy * math.cos(a), 1)])
    return pts


# ---------------------------------------------------------------------------------------------
# Festival venues. Each moodi.org venue id maps to one place on the map plus an optional room.
# A place has a footprint from iitbmap ("footprint": building name) or a drawn shape around the
# coordinates moodi.org publishes ("draw"). Places with no published location have no shape:
# their events are listed but get no pin or route.
# ---------------------------------------------------------------------------------------------
# Buildings worth picking out on the 3D map: own colour and a name label (iitbmap name -> label, colour).
LANDMARKS = {
    "Nandan Nilekani Main Building": ("Main Building (MB)", "#E9B949"),
    "Central Library": ("Central Library", "#2EC4B6"),
    "Industrial Design Center": ("IDC", "#FF7AC6"),
    "Lecture Hall Complex 3": ("LHC 3", "#7AA7FF"),
    "Viktor Menezes Convention Centre": ("VMCC", "#7AD3FF"),
    "Hospital": ("Hospital", "#F25F5C"),
    "Gymkhana": ("Gymkhana", "#9BE15D"),
    "SAC": ("Old SAC", "#C792EA"),
    "Rahul Bajaj Technology Innovation Centre": ("RBTIC", "#FFB86B"),
    "Desai Sethi School of Entrepreneurship": ("DSSE", "#FFB86B"),
    "Padmavihar Guest House": ("Padmavihar Guest House", "#B8C0FF"),
    "Jal Vihar Guest House": ("Jal Vihar Guest House", "#B8C0FF"),
    "Kendriya Vidyalaya": ("Kendriya Vidyalaya", "#B8C0FF"),
}
# Hostel nicknames: only sourced ones. H14 from facebook.com/siliconship; the rest from the list Somdeep
# sent on 23 Dec 2026 (Hostel Affairs directory gymkhana.iitb.ac.in/~hostelaffairs/hostels/ and hostel
# Instagram handles). Hostels without a widely used nickname keep their number.
HOSTEL_NICK = {3: "Vitruvians", 4: "Madhouse", 5: "Penthouse", 6: "Vikings", 10: "Phoenix",
               12: "Crown of the Campus", 14: "Silicon Ship", 15: "Trident", 16: "Olympus",
               17: "Cordelia", 18: "Lycans"}

PLACES = [
    dict(id="gym", name="Gymkhana Ground", short="Gymkhana Ground", lane="Gymkhana", type="outdoor",
         footprint="Gymkhana Ground", note="Main stage for the nights (Pronites)."),
    # OAT point from Somdeep (21 Dec 2026): the amphitheatre inside the SAC complex.
    dict(id="oat", name="Open Air Theatre (OAT)", short="OAT", lane="OAT", type="outdoor",
         draw=("circle", 24), at=(19.135121, 72.913577)),
    dict(id="conv", name="Convocation Hall", short="Convo Hall", lane="Convo", type="indoor",
         footprint="Convocation Hall"),
    dict(id="lt", name="PC Saxena Auditorium and Lecture Theatres (LT)", short="PC Saxena / LT", lane="LT", type="indoor",
         footprint="PC Saxena Auditorium LT"),
    dict(id="sacbl", name="SAC Backlawns", short="SAC Backlawns", lane="SAC lawns", type="outdoor",
         draw=("rect", 60, 40, 0), offset=(0, 0)),
    dict(id="newsac", name="New SAC", short="New SAC", lane="New SAC", type="indoor",
         footprint="New SAC"),
    dict(id="lhc", name="Lecture Hall Complex (LHC)", short="LHC", lane="LHC", type="indoor",
         footprint="Lecture Hall"),
    dict(id="kohli", name="FC Kohli Auditorium (KReSIT)", short="FC Kohli Audi", lane="FC Kohli", type="indoor",
         footprint="KReSIT"),
    dict(id="idc", name="IDC Circle", short="IDC Circle", lane="IDC", type="outdoor", draw=("circle", 16)),
    dict(id="somwell", name="SOM Well", short="SOM Well", lane="SOM Well", type="outdoor", draw=("circle", 14)),
    # moodi.org puts NCC Ground on the Gymkhana pin; this point is from Somdeep (21 Dec 2026).
    dict(id="ncc", name="NCC Ground", short="NCC Ground", lane="NCC Gr.", type="outdoor",
         draw=("rect", 70, 50, 0), at=(19.1335431, 72.9138190)),
    # SPL spot from Somdeep's geotagged photo (CropView, 23 Dec 2026, 19.135621, 72.914474, looking at the
    # crowd and stage): the open ground just in front of Domino's, beside Old SAC.
    dict(id="spl", name="SPL (in front of Domino's)", short="SPL", lane="SPL", type="outdoor",
         draw=("rect", 40, 28, 0), at=(19.13570, 72.91440), note="In front of Domino's, next to Old SAC."),
    dict(id="osp", name="OSP", short="OSP", lane="OSP", type="outdoor", unmapped=True,
         note="Somewhere on the IIT Bombay campus: moodi.org doesn't give the exact spot yet. Ask a volunteer."),
]

# moodi.org venue name -> (place id, room shown with the event)
ROOMS = {
    "Gymkhana Ground": ("gym", ""),
    "Open Air Theatre (OAT)": ("oat", ""),
    "Convocation Hall": ("conv", ""),
    "PC Saxena Auditorium LT": ("lt", "PC Saxena Auditorium"),
    "LT 001, 002 & 003": ("lt", "LT 001, 002 & 003"),
    "LT 004, 005 & 006": ("lt", "LT 004, 005 & 006"),
    "NCC Ground": ("ncc", ""),
    "SAC Backlawns": ("sacbl", ""),
    "New SAC Auditorium": ("newsac", "Auditorium"),
    "New SAC Conference Room": ("newsac", "Conference Room"),
    "SPL": ("spl", ""),
    "OSP": ("osp", ""),
    "IDC Circle": ("idc", ""),
    "SOM Well": ("somwell", ""),
    "FC Kohli Auditorium": ("kohli", "FC Kohli Auditorium"),
    "Lecture Hall Complex (LHC)": ("lhc", ""),
    "LHC Foyer": ("lhc", "Foyer"),
    "LC 001": ("lhc", "LC 001"),
    "LC 101": ("lhc", "LC 101"),
    "LC 102": ("lhc", "LC 102"),
    "LC 101 & 102": ("lhc", "LC 101 & 102"),
    "LH 101": ("lhc", "LH 101"),
    "LH 102": ("lhc", "LH 102"),
    "LH 301": ("lhc", "LH 301"),
    "LH 302": ("lhc", "LH 302"),
}

GATES = [
    # id must be g<digit>; the app routes from these. Footprint names from iitbmap.
    dict(id="g2", name="Main Gate", hint="Gate 2. The only entry for day visitors", footprint="Main Gate (Gate 2)"),
    dict(id="g3", name="Market Gate", hint="Gate 3. Residents and accommodation", footprint="Market Gate (Gate 3)"),
    dict(id="g1", name="Lake Side Gate", hint="Gate 1. Residents and accommodation", footprint="Lake Side Gate (Gate 1)"),
]

CATEGORIES = {
    "concerts": "Pronites (concerts)",
    "proshows": "Proshows",
    "competitions": "Competitions",
    "informals": "Informals",
    "humourfest": "Humourfest",
    "imf": "International Music Festival",
    "world-fiesta": "World Fiesta",
    "workshops": "Workshops",
}


INFO = {"sections": [
    {"title": "Getting in", "items": [
        {"icon": "gate", "title": "Day visitors use the Main Gate (Gate 2)",
         "text": "It is the only entry for day visitors. Each day needs its own pass; there are no walk-ins. Many events ask you to reach the Main Gate before 11:00 AM.",
         "href": "https://my.moodi.org/passes", "linkText": "Get a pass on my.moodi.org"},
        {"icon": "check", "title": "Nights at the Gymkhana Ground",
         "text": "Pronite entry is only with a pass from Team Mood Indigo, shown in the Mood Indigo app."},
        {"icon": "door", "title": "Accommodation",
         "text": "Accommodation check-in is at the SAC. Residents can also use the Market Gate and the Lake Side Gate."}]},
    {"title": "Around the campus", "intro": "Food outlets on the campus map. Tap for the way there.", "items": [
        {"icon": "pin", "title": "Food and drink", "text": "Canteens, cafes and juice centres across the campus.", "marker": "1"}]},
    {"title": "Good to know", "items": [
        {"icon": "clock", "title": "Late nights",
         "text": "Some shows run past midnight. After 12 AM the app stays on the evening's programme until the last show ends."},
        {"icon": "alert", "title": "Times can change",
         "text": "The programme comes from moodi.org. Check there, or with volunteers, for last-minute changes.",
         "href": "https://moodi.org/schedule", "linkText": "moodi.org/schedule"}]}
]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", required=True)
    ap.add_argument("--iitbmap", required=True)
    a = ap.parse_args()

    S = a.iitbmap
    load = lambda n: json.load(open(os.path.join(S, n), encoding="utf-8"))
    bfeat = load("iitb-buildings.json")["features"] + load("iitb-edits.json").get("added", [])
    sports = load("iitb-sports.json")["features"]
    roads = load("iitb-roads.json")["features"]
    boundary = load("iitb-boundary.json")["features"][0]["geometry"]
    walk = load("campus-routing.json")["walk"]
    food = load("iitb-food.json")["features"]
    bundle = json.load(open(a.bundle, encoding="utf-8"))

    byname = {}
    for f in bfeat + sports:
        n = (f.get("properties") or {}).get("name")
        if n and ring_of(f["geometry"]):
            byname.setdefault(n, f)

    # ---- walk network, clipped to the map ------------------------------------------------------
    nodes = walk["nodes"]
    paths, used = [], set()
    for e in walk["edges"]:
        u, v, _w, _n, shape = e
        line = [nodes[u]] + list(shape) + [nodes[v]]
        if not all(inside(p[0], p[1], 0.002) for p in line):
            continue
        pts = [local(*p) for p in line]
        pts = [pts[0]] + simplify(pts[1:-1], 2.0) + [pts[-1]] if len(pts) > 2 else pts
        paths.append({"pts": pts})
        used.add(u); used.add(v)
    netpts = [local(*nodes[i]) for i in used]

    def nearest_node(p):
        return min(netpts, key=lambda q: math.hypot(q[0] - p[0], q[1] - p[1]))

    # ---- buildings and grounds for orientation --------------------------------------------------
    buildings, grounds, blevels, binfo = [], [], [], []
    for f in bfeat:
        r = ring_of(f["geometry"])
        if not r or not inside(*centroid(r)):
            continue
        n = f["properties"].get("name") or ""
        if "Gate" in n and "(Gate" in n:
            continue
        if n == "Gymkhana Ground":  # drawn as a venue; as a building it would swallow SAC and the OAT
            continue
        pts = simplify([local(*p) for p in r])
        if len(pts) >= 3:
            buildings.append(pts)
            blevels.append(int(f["properties"].get("levels") or 0))
            # 3D colour/label: landmark, hostel ("h"), department with a short name ("d"), or plain ("")
            pr = f["properties"]
            if n in LANDMARKS:
                binfo.append({"k": "l", "name": LANDMARKS[n][0], "col": LANDMARKS[n][1]})
            elif re.match(r"Hostel(?: No)?\s*\d+", n):
                binfo.append({"k": "h"})
            elif pr.get("short") or re.search(r"Department|Centre|Center|School", n):
                binfo.append({"k": "d", "name": pr.get("short") or n})
            else:
                binfo.append(None)
    for f in sports:
        r = ring_of(f["geometry"])
        if not r or f["geometry"]["type"] not in ("Polygon", "MultiPolygon") or not inside(*centroid(r)):
            continue
        pts = simplify([local(*p) for p in r])
        if len(pts) >= 3:
            grounds.append(pts)

    roadlines = []
    for f in roads:
        cs = f["geometry"]["coordinates"]
        seg = [local(*p) for p in cs if inside(p[0], p[1], 0.003)]
        if len(seg) >= 2:
            roadlines.append({"pts": simplify(seg, 2.0), "w": f["properties"].get("width_m") or 8, "name": f["properties"].get("name") or ""})

    bring = ring_of(boundary)
    campus = simplify([local(*p) for p in bring], 3.0)
    # The boundary has more than one part (a separate plot by the lake): draw them all.
    extra = []
    if boundary["type"] == "MultiPolygon":
        for poly in boundary["coordinates"]:
            if poly[0] is not bring:
                extra.append(simplify([local(*p) for p in poly[0]], 3.0))

    # ---- venues --------------------------------------------------------------------------------
    mv = {v["name"]: v for v in bundle["venues"]}
    venues = []
    for P in PLACES:
        v = {k: P[k] for k in ("id", "name", "short", "lane", "type") if k in P}
        if P.get("note"):
            v["note"] = P["note"]
        if P.get("unmapped"):
            v["unmapped"] = True
            v["shape"] = []
            v["entries"] = []
            v["access"] = []
            venues.append(v)
            continue
        if "footprint" in P:
            f = byname.get(P["footprint"])
            if not f:
                sys.exit("No footprint named %r in iitbmap" % P["footprint"])
            shape = simplify([local(*p) for p in ring_of(f["geometry"])])
            if f["properties"].get("levels"):
                v["levels"] = int(f["properties"]["levels"])
        else:
            if P.get("at"):
                c = local(P["at"][1], P["at"][0])
            else:
                src = next((x for x in bundle["venues"] if ROOMS.get(x["name"], ("",))[0] == P["id"] and x.get("lat")), None)
                if not src:
                    sys.exit("No coordinates for %s" % P["id"])
                c = local(src["lng"], src["lat"])
            kind = P["draw"]
            shape = circle(c, kind[1]) if kind[0] == "circle" else rect(c, kind[1], kind[2], kind[3])
        c = centroid(shape)
        node = nearest_node(c)
        # entry arrow: on the walkway, pointing at the venue
        dx, dy = c[0] - node[0], c[1] - node[1]
        v.update(shape=shape, label=[round(c[0], 1), round(c[1], 1)], node=node,
                 entries=[{"at": node, "dir": round(math.degrees(math.atan2(dy, dx)))}], access=[])
        venues.append(v)

    gates = []
    for G in GATES:
        f = byname.get(G["footprint"])
        c = centroid([local(*p) for p in ring_of(f["geometry"])])
        c = [round(c[0], 1), round(c[1], 1)]
        node = nearest_node(c)
        gates.append({"id": G["id"], "name": G["name"], "hint": G["hint"], "at": node, "side": "bottom"})

    x0, y0 = local(LNG0, LAT1)
    x1, y1 = local(LNG1, LAT0)
    W, H = x1 - x0, y1 - y0
    # ---- hostels: labelled on the map and usable as a starting point for routes ---------------
    groups = {}
    for f in bfeat:
        n = (f["properties"].get("name") or "")
        m = re.match(r"Hostel(?: No)?\s*(\d+)", n)
        r = ring_of(f["geometry"])
        if m and r:
            groups.setdefault(int(m.group(1)), []).extend(local(*q) for q in r)
    hostels = []
    for num in sorted(groups):
        c = centroid(groups[num])
        c = [round(c[0], 1), round(c[1], 1)]
        if not (x0 <= c[0] <= x1 and y0 <= c[1] <= y1):
            continue
        h = {"id": "h%d" % num, "name": "Hostel %d" % num, "short": "H%d" % num, "at": c, "node": nearest_node(c)}
        if num in HOSTEL_NICK:
            h["nick"] = HOSTEL_NICK[num]
        hostels.append(h)

    # ---- amenities: food outlets inside the festival area ---------------------------------------
    eat = []
    for f in food:
        lng, lat = f["geometry"]["coordinates"]
        if inside(lng, lat) and f["properties"].get("amenity") in ("cafe", "fast_food", "restaurant", "ice_cream", "food_court"):
            eat.append({"p": local(lng, lat), "name": f["properties"].get("name") or "Food"})
    amen = {"1": {"name": "Food and drink (campus outlets)", "at": [e["p"] for e in eat], "names": [e["name"] for e in eat]}}

    # ---- extent --------------------------------------------------------------------------------
    # The OAT sits in the open middle of the old SAC ring, but OSM draws SAC as one solid block.
    # Cut the OAT out of it (buildings are drawn with fill-rule evenodd).
    for v in venues:
        if v["id"] == "oat" and v.get("shape"):
            buildings.append(v["shape"])
            blevels.append(-1)  # a hole, not a building: the 3D view skips it
            binfo.append(None)

    campus_js = {
        "units": "metres east (x) and south (y) of the map centre",
        "viewBox": [round(x0), round(y0), round(W), round(H)],
        "boundary": {"x": round(x0), "y": round(y0), "w": round(W), "h": round(H), "r": 0},
        "campus": campus,
        "campusExtra": extra,
        "venues": venues,
        "buildings": buildings,
        "buildingLevels": blevels,
        "buildingInfo": binfo,
        "grounds": grounds,
        "roads": roadlines,
        "parking": [],
        "gates": gates,
        "hostels": hostels,
        "paths": paths,
        "amenities": amen,
        "geo": {
            "centre": [round(CLAT, 7), round(CLNG, 7)],
            "campusRadius": 1100,
            "metresPerUnit": 1,
            "walkMetresPerMinute": 70,
            # The map is drawn in true metres, so these four corner points are exact, not field readings.
            "points": [
                {"id": "nw", "map": [round(x0), round(y0)], "lat": round(geo(round(x0), round(y0))[0], 7), "lon": round(geo(round(x0), round(y0))[1], 7), "acc": 0},
                {"id": "ne", "map": [round(x1), round(y0)], "lat": round(geo(round(x1), round(y0))[0], 7), "lon": round(geo(round(x1), round(y0))[1], 7), "acc": 0},
                {"id": "se", "map": [round(x1), round(y1)], "lat": round(geo(round(x1), round(y1))[0], 7), "lon": round(geo(round(x1), round(y1))[1], 7), "acc": 0},
                {"id": "sw", "map": [round(x0), round(y1)], "lat": round(geo(round(x0), round(y1))[0], 7), "lon": round(geo(round(x0), round(y1))[1], 7), "acc": 0},
            ],
        },
        "labels": {"title": None},
        "gateNote": "the Main Gate (Gate 2)",
    }
    # Opening view and the "whole campus" button: the full campus boundary, with a margin.
    pts = campus + [p for r in extra for p in r]
    campus_js["home"] = [round(min(p[0] for p in pts) - 20), round(min(p[1] for p in pts) - 20),
                         round(max(p[0] for p in pts) + 20), round(max(p[1] for p in pts) + 20)]

    # ---- programme -----------------------------------------------------------------------------
    days = sorted(bundle["days"], key=lambda d: d["date"])
    dayid = {d["id"]: d for d in days}
    vname = {v["id"]: v["name"] for v in bundle["venues"]}
    import datetime as dt

    def hm(s):
        h, m = s.split(":")
        return int(h) * 60 + int(m)

    def fmt(m):
        return "%02d:%02d" % (m // 60, m % 60)

    out_days, dropped = [], []
    for d in days:
        sess = []
        for e in bundle["events"]:
            if e["day"] != d["id"]:
                continue
            vn = vname.get(e["venue"])
            if vn not in ROOMS or not e.get("start") or not e.get("end") or e["category"] not in CATEGORIES:
                dropped.append((e.get("name"), vn, e.get("category")))
                continue
            place, room = ROOMS[vn]
            s, en = hm(e["start"]), hm(e["end"])
            if en <= s:
                en += 1440  # ends after midnight
            name = re.sub(r"\s+", " ", e["name"]).strip()
            parts = name.split(" - ", 1)
            o = {"id": e["id"], "venue": place, "start": fmt(s), "end": fmt(en)}
            if len(parts) == 2 and e["category"] in ("competitions", "informals"):
                o["title"], o["subtitle"] = parts
            elif len(parts) == 2:
                o["overline"], o["title"] = parts
            else:
                o["title"] = name
            if e.get("artist"):
                o["people"] = e["artist"]
            if room:
                o["room"] = room
            if e.get("details") and e["details"].strip() not in (o.get("title"), o.get("subtitle")):
                o["about"] = e["details"].strip()
            if e.get("status"):
                o["status"] = e["status"]
            o["categories"] = [e["category"]]
            sess.append(o)
        if not sess:
            continue
        s0 = min(hm(x["start"]) for x in sess)
        e1 = max(hm(x["end"]) for x in sess)
        date = dt.date.fromisoformat(d["date"])
        out_days.append({
            "date": d["date"],
            "label": date.strftime("%A %-d December"),
            "short": date.strftime("%a %-d Dec"),
            "tag": "Day %d" % (date - dt.date(2026, 12, 20)).days,  # moodi.org calls 20 Dec "Day 0"
            "dshort": date.strftime("Dec %-d"),
            "window": {"start": fmt(s0 // 60 * 60), "end": fmt(-(-e1 // 60) * 60)},
            "sessions": sorted(sess, key=lambda x: (x["start"], x["end"], x["title"])),
        })
    prog = {
        "festival": "Mood Indigo 2026",
        "edition": "2026",
        "venue": "IIT Bombay, Powai, Mumbai",
        "timezone": "Asia/Kolkata",
        "utcOffset": "+05:30",
        "arriveBeforeMinutes": 15,
        "officialSite": "https://moodi.org/schedule",
        "source": {"url": "https://moodi.org/schedule", "updatedAt": bundle.get("updatedAt")},
        "categories": CATEGORIES,
        "info": INFO,
        "days": out_days,
    }

    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "programme.js"), "w", encoding="utf-8") as fh:
        fh.write("/*\n * Mood Indigo 2026 programme. GENERATED by tools/build_data.py from the public schedule on\n"
                 " * moodi.org (updatedAt %s). Do not edit by hand: rebuild instead.\n * Times are IST; an end past 24:00 means after midnight.\n */\n"
                 % bundle.get("updatedAt"))
        fh.write("window.LITFEST_PROGRAMME = " + json.dumps(prog, ensure_ascii=False, indent=1) + ";\n")
    with open(os.path.join(OUT, "campus.js"), "w", encoding="utf-8") as fh:
        fh.write("/*\n * IIT Bombay campus geometry for the Mood Indigo Companion. GENERATED by tools/build_data.py.\n"
                 " * Buildings, grounds, roads, gates and the walking network: iitbmap (github.com/iitb-oss/iitbmap, MIT),\n"
                 " * itself derived from OpenStreetMap (ODbL). Venue coordinates: moodi.org.\n"
                 " * Units are metres east (x) and south (y) of the map centre.\n */\n")
        fh.write("window.LITFEST_CAMPUS = " + json.dumps(campus_js, ensure_ascii=False, separators=(",", ":")) + ";\n")
    n = sum(len(d["sessions"]) for d in out_days)
    print("days", [(d["date"], len(d["sessions"]), d["window"]) for d in out_days])
    print("sessions", n, "dropped", dropped)
    print("paths", len(paths), "buildings", len(buildings), "grounds", len(grounds), "food", len(eat), "size", W, H)


if __name__ == "__main__":
    main()
