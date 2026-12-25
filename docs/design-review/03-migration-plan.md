# 03. Migration plan

How to move the fork from tar1090 3.14.1828 to any of the three concepts without breaking installs, settings or links. Line numbers refer to commit `dee77cd`. Sizes are bytes after `gzip -9`.

**Scope.** This work lives in the fork only. The redesign is not proposed to the original project. The one exception is four small bug fixes for faults found on the way, listed in section 5. Upstream keeps moving (53 commits in the last six months, 17 of them touching `script.js` and 13 `planeObject.js`, but only 3 touching `index.html` and 1 `style.css`), so the plan keeps merges easy: new code goes in new files, and existing files get small, local edits.

## 1. What must not break

| Contract | Where it lives | Rule for this work |
|---|---|---|
| Settings order | `defaults.js`, `config.js`, `localStorage`, URL | Doc 02 section 3. Old `localStorage` keys keep their names and meaning |
| Site config | `config.js`, kept across updates by `install.sh:306` | Every existing variable still works. New ones get a default in `defaults.js` and a commented example in `config.js` |
| Terrain rings | `upintheair.json`, kept by `install.sh:307`, fetched by the page | Same file name, same format, same place |
| Site add-ons | Comment anchors in `index.html`: `HEAD_ANCHOR`, `CSS_ANCHOR`, `BODY_ANCHOR`, `MAP_CONTAINER_ANCHOR`, `ABOVE_TABS_ANCHOR`, `BELOW_LEGEND_ANCHOR`, `JS_ANCHOR1` to `JS_ANCHOR3` | All nine stay, in the same order. Site owners inject code there with `sed` |
| Installer edits | `let databaseFolder = ...;` (`install.sh:302`) and `id="webinterface_version">` (`install.sh:342`) are rewritten by `sed` | Both strings stay in `index.html` exactly as they are |
| Static hosting | nginx or lighttpd serving a folder | No build step, no Node, no server code. A Pi serves the files as they are in git |
| URL parameters | `README-query.md`, about 150 reads in the code | Every parameter in doc 01 keeps working. Links from adsb.lol, ADS-B Exchange and other tar1090 sites open the same view |

### Two traps in the cache-busting step

`cachebust.sh` renames each file in `cachebust.list` to `name_<md5>.ext` and rewrites `index.html` with `sed`. Both traps below were reproduced by running the script on a copy of `html/`:

1. **A new name must not contain an old name.** `ui-script.js` also matches the rule for `script.js`. It got the wrong hash and the page asked for a file that did not exist.
2. **A new name must have exactly one dot.** `ui.table.js` became `ui_<md5>.table`.

Safe names used below: `ui-core.js`, `ui-app.js`, `ui-panels.js`, `style-ui.css`. The `style` prefix also matters: nginx gives long caching only to `style*.css` (`nginx.conf:123`).

Every new file must be added to `cachebust.list`. nginx caches top-level `.js` files for 14 days, so a file missing from the list stays stale in browsers after an update.

## 2. Installing and rolling back

The installer has four upstream addresses in it. Two are for tar1090: the repository (`install.sh:11`) and the version check (`install.sh:149`). Changing only the first makes updates unreliable, because the version is still compared with upstream's. The other two are for the aircraft database (`install.sh:12` and `install.sh:122`) and stay as they are.

The simplest route needs no edit. The installer already accepts a local checkout as its fourth argument.

**1. Run it as a second page first.** It gets its own web path, its own install folder and its own service (`tar1090-tar1090-next`), and reads the same receiver. `/run/readsb` is the folder where the receiver writes `aircraft.json`; use your own if it differs, for example `/run/dump1090-fa`:

```bash
sudo git clone https://github.com/WPTK/tar1090 /opt/tar1090-fork
sudo bash /opt/tar1090-fork/install.sh /run/readsb tar1090-next /usr/local/share/tar1090-next /opt/tar1090-fork
```

With nginx, add the `include /usr/local/share/tar1090-next/nginx-tar1090-tar1090-next.conf;` line that the installer prints to the `server {}` block and reload nginx. lighttpd needs nothing more.

The page at `/tar1090` is not touched. One thing does move: with lighttpd, port 8504 serves whichever page was installed last (`install.sh:357`). Running the normal installer once puts it back.

**2. Replace the normal page only when the second one is good:**

```bash
sudo bash /opt/tar1090-fork/install.sh /run/readsb tar1090 /usr/local/share/tar1090 /opt/tar1090-fork
```

**Roll back** by deleting the installer's copy of the source and then running the upstream installer with the same arguments as step 2, minus the last:

```bash
sudo rm -rf /usr/local/share/tar1090/git
wget -nv -O /tmp/install.sh https://github.com/wiedehopf/tar1090/raw/master/install.sh
sudo bash /tmp/install.sh /run/readsb tar1090 /usr/local/share/tar1090
```

Download it fresh. The copy of `install.sh` in the install folder is the fork's own.

The delete matters. The upstream installer only downloads when its version differs from the one in that folder (`install.sh:150`). If the fork still carries the same version number, it would reinstall the fork. Giving the fork its own version string in PR 1 avoids this. `config.js` and `upintheair.json` survive both ways.

Not covered: feeders that run tar1090 inside a container or a vendor image. Those update by their own rules, which were not examined.

## 3. Size budget

Today's page loads 607,833 bytes at start, plus a 78,874-byte sprite sheet.

| Group | Today | Cap | How |
|---|---|---|---|
| HTML | 7,838 | 9,000 | Dialogs and panels are built by script when first opened |
| CSS | 16,631 | 17,500 | `style-ui.css` in (about 8,000 to 9,000), jQuery UI CSS out (8,636) |
| Application JS | 185,599 | 240,000 | Room for the largest concept: 51,196 measured for 03 |
| Libraries | 397,765 | 271,000 | jQuery UI (126,241) and touch-punch (1,253) out |
| **Total** | **607,833** | **537,500** | **12% less than today, even with every optional panel** |

| After | Total cap | Reason |
|---|---|---|
| PR 1 | 619,000 | New CSS and a small script, nothing removed yet |
| PR 2 | 630,000 | Sheet and gestures in, touch-punch out |
| PR 3 | 525,000 | jQuery UI out |
| PR 4 | 537,500 | Inspector groups and optional panels in |

The three concepts' interface code measures 50,568 (01), 52,309 (02) and 60,368 (03), CSS included. These are the mock-ups' own files without the simulator, map and coastline data, so treat them as an upper guide and not a promise.

Put this in the repository root as `check-size.sh` and run it before each merge. It needs only bash and gzip. On today's code it reports the library group as over its final cap, as it should. Until PR 3, compare its total with the table above.

```bash
#!/bin/bash
# Size of everything index.html loads at start, in bytes after gzip -9. Fails when a cap is passed.
# usage: ./check-size.sh
set -e
cd "$(dirname "$0")/html"
page=$(sed -e 's/<!--.*-->//g' -e '/<!--/,/-->/d' index.html)
js=$(grep -o '<script src="[^"]*"' <<< "$page" | cut -d'"' -f2)
css=$(grep -o '<link rel="stylesheet" href="[^"]*"' <<< "$page" | cut -d'"' -f4)
size() { local t=0 f; for f in "$@"; do t=$((t + $(gzip -9c "$f" | wc -c))); done; echo "$t"; }
fail=0; total=0
check() { # name, cap, files
    local name=$1 cap=$2 n; shift 2; n=$(size "$@"); total=$((total + n))
    printf '%-10s %8d  cap %8d  %s\n' "$name" "$n" "$cap" "$( ((n > cap)) && echo OVER || echo ok)"
    if ((n > cap)); then fail=1; fi
}
check html 9000 index.html
check css 17500 $css
check app-js 240000 $(grep -v '^libs/' <<< "$js")
check libs 271000 $(grep '^libs/' <<< "$js")
echo "total $total"
exit $fail
```

Pre-compression is separate from size. nginx and lighttpd compress JS and CSS only if the host is set up to, so PR 1 adds this inside the `/INSTANCE` location of `nginx.conf`:

```nginx
  gzip on;
  gzip_vary on;
  gzip_min_length 1024;
  gzip_types text/css application/javascript text/javascript application/json image/svg+xml;
```

The database chunks already switch compression off in their own block, so they are not compressed twice. Check that `aircraft.json` is not slower on a Pi Zero before keeping `application/json` in the list. That was not tested.

## 4. Files

| File | New or changed | Holds |
|---|---|---|
| `style-ui.css` | New | Tokens from doc 02 section 6, layouts, sheet, focus rules. Loaded after `style.css` |
| `ui-core.js` | New | Feed state, share link, settings order, `requestAnimationFrame` batch, live regions |
| `ui-app.js` | New | Virtual table, filter state, inspector |
| `ui-panels.js` | New | Sheet, dialogs, layers, replay bar, optional panels |
| `manifest.json`, `images/icon-*.png` | New | Installed app |
| `index.html` | Small edits | Viewport tag, stylesheet and script tags, `<button>` in place of clickable `div`s |
| `script.js`, `planeObject.js` | Small edits | Call the new functions where the old ones were |
| `defaults.js`, `config.js` | Additions | `uiLayout`, `altitudeRamp`, `dataSaver` |
| `cachebust.list` | Additions | Each new script and stylesheet |

A setting `uiLayout` picks `classic`, `mild`, `medium` or `wild`, and `?uiLayout=classic` opens the old page. It exists only while both pages exist. PR 4 removes `classic`, and its code with it.

## 5. Page and map performance

**One rule: data arrival never draws.** Fetching updates the data and marks views as dirty. One `requestAnimationFrame` callback draws the dirty views that are visible.

| # | Change | Where today | Fixes (doc 01) |
|---|---|---|---|
| 1 | `fetchDone` and `processReceiverUpdate` store data and set flags: `map`, `table`, `inspector`, `status` | `script.js:392`, `script.js:305`, `script.js:6007` | B14 |
| 2 | Skip hidden views before sorting or formatting | `script.js:4423` | B8 |
| 3 | Virtual table in every mode: fixed row height, rows in view plus 4 above and below, `aria-rowcount` and `aria-rowindex`, rows reused by position | `script.js:4372` | B6, B7 |
| 4 | Write a cell only when its text changed. Already done today; keep it | `script.js:4471` | |
| 5 | Rule for new code: shared `Intl.NumberFormat` objects, never `toLocaleString` with options in a loop. `formatter.js` has no fault here | New | |
| 6 | OpenLayers view events in place of the 20 Hz check | `script.js:5922` | B9 |
| 7 | Keep WebGL features between updates; rebuild only when altitude order changes | `script.js:6102` | B10 |
| 8 | Labels on their own layer with `declutter` and a priority; at most 260 drawn in global mode, the rest counted on screen | `script.js:2537` | B11 |
| 9 | Dim with a CSS filter on the base layer | `script.js:5165` | B13 |
| 10 | 22 px `hitTolerance` for every pointer, then rank by distance; a list when two are equally close | `script.js:2764` | |
| 11 | A timeout on every request, and state per tile, so one slow answer blocks nothing else | `script.js:620` | B2, B3 |
| 12 | Stale test from the browser clock at the moment `now` advanced, in local and globe mode | `script.js:477` | B1 |
| 13 | On return from the background: live data first, then one guarded history request with backoff; the trail breaks if history does not arrive | `script.js:8645` | B4, B5 |
| 14 | One polite and one assertive live region, never written on a normal update | New | |

Four faults from doc 01 are small enough to fix alone and were sent to the original project as bug fixes, separate from this redesign: the text filter that drops others (B23, [#487](https://github.com/wiedehopf/tar1090/pull/487)), the stale banner (B1, [#488](https://github.com/wiedehopf/tar1090/pull/488)), the stuck photo lookup ([#489](https://github.com/wiedehopf/tar1090/pull/489)) and the request without a timeout (B2, [#490](https://github.com/wiedehopf/tar1090/pull/490)). All four were open on 25 December 2026. If they are merged, the fork gets them with the next merge from upstream; if not, take the four branches into the fork before PR 1.

**Targets**, measured on a mid-range phone and on the slowest PC in use:

- Script time per map frame under 25 ms with 1,500 aircraft in view. The mock-ups take 7 to 17 ms on the test PC.
- Fewer than 1,500 elements in the page at any aircraft count. The mock-ups reach 1,010 to 1,355 at 4,800 aircraft.
- No timer, request or drawing while hidden.
- No long task over 200 ms while history loads.

The mock-ups draw with their own canvas code, not OpenLayers. Items 7 and 8 therefore need their own measurements on the real page.

### Phasing out jQuery UI

Only six widgets are used, in 17 calls, and OpenLayers does not depend on jQuery. A text search of `ol-custom-10.9.0.js` finds no use of it. jQuery itself stays: `script.js` uses it throughout, and it costs 30,850 bytes.

| Widget | Used for | Replacement | PR |
|---|---|---|---|
| `slider` | Icon and interface scale (`script.js:1151`), replay hour, minute and speed (`script.js:8496`) | `<input type="range">`, `<select>` | 2 |
| `datepicker` | History date (`script.js:1359`), replay date (`script.js:8494`) | `<input type="date">`, read and written as UTC | 2 |
| `tabs` | Sidebar tabs (`script.js:1301`) | Buttons with `role="tab"` and arrow keys | 3 |
| `selectable` | Source and flag filters (`script.js:1924`, `script.js:1955`) | Toggle buttons with `aria-pressed` | 3 |
| `sortable` | Column order (`script.js:4630`) | Up and down buttons in the column list | 3 |
| `resizable` | Sidebar width (`script.js:1693`) | Splitter with pointer events and arrow keys | 3 |

Delete the library, its CSS and the `ui-*` rules in `style.css` in the same commit as the last widget. Before that, search site add-ons for `.dialog(`, `.tooltip(` and similar: code injected at the anchors may rely on jQuery UI without this repository knowing. Say so in the release note.

## 6. The four pull requests

All inside the fork. Each one can be released and reverted alone. The baseline for "same as before" is a recording of the current page: a screenshot and a parameter test for each row in doc 01.

### PR 1. Tokens, themes, colour ramp, page structure

- `style-ui.css` with the locked tokens. Day, Dark and Night-Ops themes.
- The colourblind-safe ramp as an option in `defaults.js`. `ColorByAlt` (`defaults.js:136`) cannot express it: saturation is one fixed number, and lightness follows hue, not altitude. So `planeObject.js:781` gets a second input form, a list of `{ alt, h, s, l }` stops, and the existing form keeps working. The legend is a fixed picture (`images/alt_legend_ft.svg`, `alt_legend_m.svg`), so it is drawn from the same stops instead. The default ramp does not change.
- Marker outline chosen by basemap brightness.
- Clickable `div`s become `<button>`s with names. One `:focus-visible` rule.
- Viewport tag fixed: page zoom allowed, `viewport-fit=cover`. The broken media query goes (`style.css:413`).
- `check-size.sh`; gzip settings for nginx.

**Done when:** every control can be reached and named by keyboard and screen reader; every token pair passes the contrast check; default colours are unchanged on the map; total under 619,000.

### PR 2. Phone layout, gestures, installed app

- Bottom sheet for vertical phones, side sheet for horizontal, with safe-area padding.
- `touch-action`, `overscroll-behavior` and the sheet handle rules from doc 02 section 2.3.
- 22 px hit test, the list for crowded aircraft, and `preventDefault` on `touchend` so a tap cannot fall through.
- 44 px targets for touch. Layout chosen by width and pointer, not by user-agent text (`early.js:931`).
- Sliders and date pickers replaced. touch-punch removed.
- `manifest.json` and icons.

**Done when:** at 390x844 and 844x390 there is no sideways scroll, no control under 44 px, and altitude and speed show as soon as an aircraft is tapped; pan, pinch, sheet drag and list scroll never trigger each other on a real iPhone and a real Android phone; total under 630,000.

### PR 3. Table, filters, share link, failure states

- Virtual table and one filter state object, which also removes the `splice` fault (B23).
- **Copy Share Link** in every mode, **Reset Filters** and **Reset View**.
- The settings order from doc 02 section 3, including `=0` for flags and no storage writes from the URL.
- Feed state function, stale counter, tile fallback, Data Saver, wake-up handling.
- Coastline fallback as a separate file, fetched only when tiles fail or an outline basemap is chosen. The mock-ups' data is 76,099 bytes, so it must not be part of the start-up load.
- Tabs, filter lists, column order and sidebar resize replaced. **jQuery UI deleted.**

**Done when:** a link copied in the fork opens the same view on an unmodified tar1090, and the other way round; the five failure tests in section 8 pass; 5,000 aircraft scroll smoothly; total under 525,000.

### PR 4. Inspector and power modes

- Grouped inspector with EHS and ADS-B v2 fields, `Not sent` line, `DERIVED` tags, and `nic`, `sda` and `gva` read from the feed (not parsed today).
- Compare table for multi-select. Links to Airframes and graphs1090.
- Layout settings for 02, and from 03 the altitude profile and the command box, each loaded only when switched on.
- `classic` layout and the code only it used are removed.

**Done when:** every row in doc 01 section 2 has been checked off against the new page; total under 537,500; the fork merges the latest upstream `master` with conflicts only in files this plan lists as edited.

### Which concept needs what

| | PR 1 | PR 2 | PR 3 | PR 4 |
|---|---|---|---|---|
| 01 Mild | All | All | All | Inspector and compare table |
| 02 Medium | All | All | All, with the table in a drawer | Inspector plus the floating layout (7,369 bytes in the mock-up) |
| 03 Wild | All, dark by default | Card and command bar in place of the sheet | All, with filters also typed | Everything, plus data blocks and split scopes (16,048 bytes in the mock-up) |

**Recommended order:** ship 01 with PRs 1 to 4, add 02 as a layout setting, then the altitude profile and command box from 03.

## 7. Manifest

`html/manifest.json`. Paths are relative because the same files may be served at `/tar1090/`, at `/` or under another instance name. There is no `id`, so each instance installs as its own app.

```json
{
  "name": "tar1090",
  "short_name": "tar1090",
  "description": "Live aircraft map from your own receiver",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#161e23",
  "theme_color": "#161e23",
  "icons": [
    { "src": "images/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "images/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "images/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

In `index.html`, replace the viewport tag that is already there (`index.html:10`):

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

Then add these before `<!-- HEAD_ANCHOR -->`:

```html
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161e23" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="images/icon-192.png">
```

- The name is `manifest.json` and not `.webmanifest`, because web servers already know the `.json` type.
- The only icon today is 48x48, so three icons have to be drawn.
- Behind a password, add `crossorigin="use-credentials"` to the manifest link; browsers fetch it without credentials otherwise.
- There is no service worker. It needs `https://`, which most local feeders do not have, and a cached page would work against `cachebust.sh`.
- On plain `http://`, iOS can still add the page to the home screen. Chrome on Android makes a shortcut and not an installed app.

## 8. Tests

**Links.** For each parameter in doc 01, open it on the old page and the new page and compare centre, zoom, filters, selection and layers. Then these cases:

| Link | Must do |
|---|---|
| `?icao=adf8a1` | Select and isolate |
| `?icao=adf8a1,adf8a3&noIsolation` | Select both, keep other traffic |
| `?icao=ADF8A1&LAT=38.7&LON=-121.1&ZOOM=9` | Work: names and hex codes ignore case |
| `?replay=2026-12-25-05:11&lat=38.7&lon=-121.1&zoom=9` | Open replay at that UTC time |
| `?filterAltMin=10000&filterAltMax=24000&filterSources=mlat,uat` | Set filters and show their chips |
| `?filterCallSign=%5EUAL&filterDbFlag=military,ladd` | Regex and flags |
| `?enableLabels=0` | Turn labels off even if stored as on (new) |
| `?sidebarWidth=600`, then the plain address | Second visit uses the reader's own width (changed: today it is stored) |
| `?kiosk`, `?largeMode=2` | Win over a stored scale (changed) |
| `?pTracks`, `?heatmap`, `?tempTrails` | Same as today |

**Failures.** A small local server that can freeze, stop, hang and recover is enough. It found the faults in doc 01.

1. `aircraft.json` stops changing: `FEED STALE` at 15 s, `FEED OFFLINE` at 60 s, recovery without reload.
2. One request hangs: updates continue within the timeout.
3. Hide the tab for 90 s: no requests while hidden, `CATCHING UP`, no straight line across the gap.
4. Come back while the server is down: one retry loop with growing waits, however often the tab is hidden.
5. Tiles blocked: outlines within 2 s, aircraft unaffected.

**Installer.** On a clean Debian system, with nginx and then lighttpd: fresh install, update over upstream, update over itself, roll back. After each, check that no request returns 404, that `config.js` and `upintheair.json` are unchanged, and that the version text shows.

**Devices.** iPhone with Dynamic Island in both orientations, an Android phone, an iPad, a Pi 3 or Zero as server.

## 9. Risks

| Risk | Handling |
|---|---|
| Upstream rewrites a file this plan edits | Merge upstream after every release, not in bulk. Edits in `script.js` are single calls into new files |
| A site add-on needs jQuery UI | Release note, and `?uiLayout=classic` until PR 4 |
| `<input type="date">` and `<select>` look different per system | Accepted. They are smaller, work by touch and keyboard, and need no code |
| WebGL layer behaves differently from the mock-up's canvas | PR 3 measures items 7 and 8 first. If they miss the target, the icon layer stays as it is |
| Settings from an old version | Keys are not renamed. Unknown values fall back to `defaults.js` |

**Not verified in this review:** a real Pi, a real phone, nginx and lighttpd behaviour with the settings above, and the installer run end to end with the fork's files.
