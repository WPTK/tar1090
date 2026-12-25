"""Inline the shared sources into the three self-contained mock-ups and the gallery.

Run from anywhere: python mockups/src/build.py
The built files are committed, so nobody needs this script to view them.
"""
import base64
import gzip
import json
import pathlib
import re

SRC = pathlib.Path(__file__).resolve().parent
OUT = SRC.parent
PAGES = [
    ("01-mild-surgical-modernization.html", "mild", "tar1090 concept 01: Mild", "#ffffff", "day"),
    ("02-medium-spatial-hud.html", "medium", "tar1090 concept 02: Medium", "#ffffff", "day"),
    ("03-wild-atc-telemetry-command.html", "wild", "tar1090 concept 03: Wild", "#0a0f0f", "dark"),
]
HEAD = """<!DOCTYPE html>
<html lang="en" data-theme="{theme}">
<head>
<meta charset="utf-8">
<title>{title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="{color}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="description" content="Self-contained design mock-up for tar1090 with simulated traffic. No network requests.">
<link rel="icon" href="data:,">
<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<p id="say" class="vh" aria-live="polite"></p>
<p id="say-now" class="vh" role="alert"></p>
<noscript>This mock-up needs JavaScript.</noscript>
<script>
'use strict';
{js}
</script>
</body>
</html>
"""


def read(name):
    return (SRC / name).read_text(encoding="utf-8").strip()


def gallery():
    """index.html: screenshots inlined, table cells filled from measurements.json."""
    m = json.loads(read("measurements.json"))
    keys, today = ("01", "02", "03"), m["today"]
    removed = today["gz"]["jquery_ui_js"] + today["gz"]["jquery_ui_css"] + today["gz"]["touch_punch"]
    added = [m[k]["gz"]["ui_js_total"] + m[k]["gz"]["ui_css_total"] for k in keys]
    cells = lambda *v: "".join(f'<td class="n">{x}</td>' for x in v)
    own = m["02"]["gz"]["concept_js"] + m["02"]["gz"]["concept_css"]
    fill = {
        "row:nodes": cells(*(f"{x['desk']['nodes']:,}" for x in (today, *(m[k] for k in keys)))),
        "row:glob": cells(*(f"{m[k]['glob_nodes']:,}" for k in keys)),
        "row:map": cells(*(f"{x['desk']['map']}%, then {x['desk']['sel_map']}%" for x in (today, *(m[k] for k in keys)))),
        "row:dens": cells(*(f"{x['desk']['rows']} table rows, {x['desk']['sel_fields']} live values" for x in (today, *(m[k] for k in keys)))),
        "row:phone": cells(*(f"{m[k]['ph']['sel_map']}% map, {m[k]['ph']['sel_fields']} live values" for k in keys)),
        "row:pay": cells(*(f"{today['gz']['total'] - removed + a:,} B ({(a - removed) / today['gz']['total']:+.0%})".replace("-", "\u2212") for a in added)),
        "rm": f"{removed:,}",
        "add": f"{min(added):,} to {max(added):,}",
        "only02": f"{own:,}",
    }
    for f in sorted((SRC / "shots").glob("*.webp")):
        fill[f.stem] = "data:image/webp;base64," + base64.b64encode(f.read_bytes()).decode()
    page = re.sub(r"\{\{(.+?)\}\}", lambda k: fill[k[1]], read("index.src.html")) + "\n"
    (OUT / "index.html").write_text(page, encoding="utf-8", newline="\n")
    print(f"index.html: {len(page.encode()):,} bytes")


def main():
    core = "\n".join(read(f"core-{n}.js") for n in ("sim", "map", "app", "ui"))
    core = core.replace("/*@GEO*/", read("geo.json")).replace("/*@SHAPES*/", read("shapes.json"))
    for name, key, title, color, theme in PAGES:
        if not (SRC / f"{key}.js").exists():
            continue
        js = core + "\n" + read(f"{key}.js")
        assert "</script" not in js.lower(), "a script end tag would cut the page short"
        page = HEAD.format(title=title, color=color, theme=theme, css=read("core.css") + "\n" + read(f"{key}.css"), js=js)
        (OUT / name).write_text(page, encoding="utf-8", newline="\n")
        print(f"{name}: {len(page.encode()):,} bytes, {len(gzip.compress(page.encode(), 9)):,} gzipped")
    gallery()


if __name__ == "__main__":
    main()
