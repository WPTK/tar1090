# 02. UX research and architecture

Rules for the three mockups and for any code that follows them. Values here are the values in `mockups/src/core.css` and `mockups/src/core-*.js`; where a number appears in both, the source file wins. Paths and line numbers under `html/` refer to commit `dee77cd`.

**Evidence labels.** **[P]** read in a primary or official source. **[S]** seen in a secondary source or a search summary, not opened at the source. **[J]** our judgement, not sourced. Nobody tested these products side by side on a phone for this document, so treat the "fails on phones" column as a hypothesis unless it carries a label.

## 1. Comparative pattern analysis

### 1.1 Aviation tools

| Product | Worth taking | Fails on phones | Slows power users | What we do with it |
|---|---|---|---|---|
| STARS / ERAM | Data blocks with a leader line; full blocks for traffic you own, short ones for the rest [S]. One colour, one meaning [S] | Built for a large fixed display and a trackball [J] | Nothing: dense and keyed | 03 uses three-line blocks with leader lines, and colour for state only. We could not open a primary source for STARS block contents, history dots or filter defaults, so none are quoted as FAA facts |
| ForeFlight | Few symbol states with a hold-down so they do not flicker; tap shows source (ADS-B, ADS-R, TIS-B) [S]. Hides far traffic by default [S] | Little: it is touch-first | Relative altitude suits a pilot, not a ground receiver [J] | Source is written on every inspector. Altitudes stay absolute |
| SkyVector | Three chart types (sectional style, IFR low, IFR high) on a 28-day cycle, with TFR and weather overlays [S] | No source found; not assessed | Not assessed | A sectional-style basemap; overlays grouped as Airspace and Weather |
| Flightradar24 | Swipe-up panel with altitude and speed graphs in playback [P]. Filters shared between app and web [S] | Swipe-only panels are hard to discover [J] | Filters live in panels, not in a typed form [J] | Every sheet has a visible handle that also works by tap and arrow key. Filters live in the URL, so a link carries them |
| FlightAware | Filters by altitude, speed and type [S] | Details on hover [S] have no touch equivalent | A click leaves the map for a flight page [S] | The hover card repeats data that a tap also shows. The map never navigates away |
| ADS-B Exchange, adsb.lol, airplanes.live | tar1090's own interface and URL grammar, so links move between sites [S] | Same faults as doc 01 | Nothing: this is the power-user baseline | Every parameter and key is kept |
| RadarBox / AirNav Radar | Saved filter presets; a view that hides all other flights [S] | Not assessed | Free sessions time out [S] | Isolate has a permanent banner. A bookmarked share link is the preset |

### 1.2 General interface patterns

| Pattern | Worth taking | Fails on phones | Slows power users | What we do with it |
|---|---|---|---|---|
| Map bottom sheet (Apple Maps, Google Maps) | Non-modal sheet that leaves the map usable; it needs a visible close button because the handle is easy to miss [P, NN/g] | Sheet drags fight list scrolling and the system gesture area [J] | One item at a time | Three stops: peek, half, full. Only the handle drags. We found no source for Apple's or Google's stop heights, so ours are our own |
| Map HUD (Mapbox GL, deck.gl) | A pick radius in pixels, default 0 in both OpenLayers [P] and deck.gl [S] | Mapbox's cooperative gestures need two fingers to pan [S]. Right for a map inside an article, wrong for a full-screen map | None | 22 px radius, one-finger pan, and the page itself never scrolls |
| Command palette (Linear, Raycast) | One box that runs any command by name [S]; the first result runs on Enter [S] | No keyboard shortcut to open it | GitHub warns that `Ctrl K` can clash with browser shortcuts [S] | 03 opens it with `Ctrl K`, `/`, `j` or a button. Typed filters such as `alt 100-240` sit in the same box |
| Virtual grid (AG Grid and similar) | Only visible rows plus a small buffer in the DOM; AG Grid keeps 10 above and below [S] | Wide rows scroll in two directions | Browser find cannot see rows that are not in the DOM | Fixed row height, `aria-rowcount` and `aria-rowindex` [P]. Search covers what browser find loses |

### 1.3 What this means

1. **tar1090's grammar is the asset.** Its keys and parameters are shared by several public sites. New controls sit on top of it; nothing is renamed.
2. **The phone problem is reach and discovery, not missing data.** The answer is one sheet or one card, not a cut-down app.
3. **Expect empty fields.** Selected altitude and QNH arrive in ADS-B itself. IAS, TAS, Mach, roll and track rate depend on a radar asking for them. In one sample of 28 aircraft from one live receiver, 25 sent QNH and selected altitude and none sent IAS, TAS, Mach, roll or track rate. So missing fields collapse into one `Not sent` line instead of a column of dashes.

## 2. Map canvas and gestures

### 2.1 Hit testing and crowded symbols

- **Radius 22 CSS px** from the symbol centre, in every design and for every pointer. tar1090 today uses 30 px on phones and 20 px on desktop, times the scale setting (`script.js:2764`). 22 px gives a 44 px circle, which matches WCAG 2.5.5 and Apple's 44 pt.
- **One hit** selects it.
- **Several hits, one clearly closest** selects the closest.
- **Several hits, no clear winner** opens a short list at the finger: altitude colour, callsign, type, altitude. It never guesses, because a wrong pick costs more than one extra tap.
- **Long press** (or right click, or shift-click) adds to the selection.
- In OpenLayers: `forEachFeatureAtPixel` with `hitTolerance: 22`, then rank by distance in our own code. Do not assume the same call works on WebGL layers; that was not verified. A plain loop over the drawn aircraft is cheap enough for one tap.
- **The map consumes the touch it handles.** Without `preventDefault()` on `touchend`, the browser's follow-up click lands on whatever a panel has just slid under the finger. Our own test hit this: selecting an aircraft raised the sheet and opened Layers.

### 2.2 Labels

Labels are placed greedily, highest priority first: emergency, selected, hovered, military, everything else, ground vehicles last. Each one tries six positions and is dropped if none is free. Emergency and selected labels are always drawn. A counter (`13 LABELS HIDDEN`) says when something was left out, so silence never looks like an empty sky.

In OpenLayers this needs a label layer separate from the icons. Labels share the icon layer today (doc 01, B11), so turning on `declutter` there would hide aircraft.

Label drawing is the slowest part of the map at global scale. Two rules keep it cheap: draw each label once to a small bitmap and reuse it until its text changes, and never build a number formatter per call. In the mockups the second rule alone cut one global frame's script time from about 50 ms to about 11 ms.

### 2.3 Which gesture belongs to whom

| Area | Rule | Why |
|---|---|---|
| Map | `touch-action: none`; the map handles one-finger pan, pinch, rotate and double-tap | Stops the browser zooming the page instead of the map |
| Everything else | Page zoom stays allowed: no `user-scalable=no`, no `maximum-scale` | Today's viewport tag blocks it (`index.html:10`), which harms low-vision users |
| `html`, `body` | `overscroll-behavior: none`, no page scroll | Stops pull-to-refresh where supported. MDN lists it as limited availability, so the page also has nothing to scroll |
| Lists and panels | `overscroll-behavior: contain` | A list that reaches its end does not move the map |
| Sheet handle | The only draggable part of a sheet, `touch-action: none` | List scroll and sheet drag never compete |
| Left and right 24 px | No horizontal swipe should start there. To do in the build; the mockups have no guard | We found no reliable way for a page to block the iOS edge back-swipe, so nothing depends on it. The triage card in 03 also has previous and next buttons |

Every gesture has a button: pinch has `+` and `-`; sheet drag has tap and arrow keys; card swipe has arrows; long press has `Multi`; the altitude drag has number fields. This is what WCAG 2.5.1 and 2.5.7 ask for.

### 2.4 Reach on a phone

- Controls used while watching the map sit in the lower right (02) or the bottom bar (03). Search may sit at the top, because it opens a keyboard anyway.
- Vertical phone: width up to 640 px. Horizontal phone: height up to 480 px and width up to 1,000 px. Horizontal uses a side sheet, because a bottom sheet would leave almost no map.
- The map keeps the selected aircraft inside the uncovered area. Each design publishes its insets to the map, and `Follow` and "bring into view" use them.

### 2.5 Installed app

- `viewport-fit=cover`, with every edge padded by `max(env(safe-area-inset-*), 0px)`. In horizontal mode the camera housing can be on either side, so both sides are padded.
- App height is `100dvh`.
- iOS opens a site as an app when it serves a manifest with `display: standalone` [P, WebKit]. The manifest is in doc 03. The mockups leave it out because a manifest link on `file://` logs a console error.
- **Most local feeders use plain `http://`.** There, clipboard, share sheet, wake lock and service workers do not exist. Nothing essential may depend on them, and there is no offline cache in the plan.

### 2.6 Desktop

- Panels resize with a splitter: 7 px drawn, 25 px to grab, `role="separator"`, arrow keys, and a width that is clamped again when the window changes. The saved width is not trusted.
- The map never drops below about 40% of the window.
- Keyboard first: all of tar1090's keys, plus `/` for search and `?` for help. Keys are ignored while typing. A setting turns single-letter keys off.
- `<dialog>` handles focus and Esc for Layers, Settings and Help.

## 3. State precedence and permalinks

### 3.1 One order, no exceptions

```
defaults.js  ->  config.js  ->  localStorage  ->  URL
 (shipped)      (site owner)    (this browser)    (this visit)
```

Each layer overrides the one before it. Today that is not quite true (doc 01, finding 4), so three rules make it true:

1. **The URL can turn things off.** `enableLabels` and similar flags are OR-ed with storage today (`script.js:1268`). They accept `=0` and `=false`, and a bare flag still means on.
2. **The URL never writes to storage.** Opening someone's link must not change your settings. `sidebarWidth`, `hideSidebar`, `nowebgl`, `showGrid` and `customTiles` do that today.
3. **Storage holds only what the user changed.** A site owner's new `config.js` default then reaches everyone who never touched that setting.

### 3.2 What is kept where

| State | Storage | URL | Why |
|---|---|---|---|
| Theme, units, text size, columns, panel width, basemap, overlays, Data Saver, CVD ramp | Yes | Read if present, not added to shared links | Personal. A shared link should not restyle the other person's map |
| View, rotation, selection, isolate, filters, tracks, trace, heatmap, replay time, speed and pause | No | Yes | This is what "look at this" means |
| Test conditions in the mockups | No | Only for the phone preview | Not product features |

Sort order and `IN VIEW` are stored for each profile, so a look at Global never changes the Local table. Stored values and link values pass the same check: unknown names are dropped and numbers are held inside the range of their control.

Filters are deliberately not stored. A forgotten filter from last week makes today's sky look empty.

### 3.3 Copy Share Link

One tap, in every profile, with or without a selection. It is built from current state, almost entirely with parameters that tar1090 already reads. This one points at the simulated KLT482:

```
?icao=adf8a1&noIsolation&lat=38.704&lon=-121.121&zoom=9.0&filterAltMin=10000&filterAltMax=24000&filterSources=mlat,uat&filterDbFlag=military&filterCallSign=%5EUAL
```

- `icao` isolates unless `noIsolation` or `replay` is present, so the link adds `noIsolation` whenever Isolate is off.
- In replay it adds `replay=YYYY-MM-DD-HH:MM`, `replaySpeed` when it is not the default 30x, and `replayPaused`. The time has minute resolution, as today.
- `showTrace` and `leg` are added while a trace is open, `mapOrientation` when the map is turned.
- `filterMaxRange` is left out in the Global profile, because it needs a receiver position.
- Four parameters are new, because tar1090 has no way to say these things: `filterEmergency` (the `EMERG` chip), `filterNoGround`, `filterNoAnonMlat`, and `isolate`, which is only written when Isolate is on during replay. Older sites ignore them. The mockups also write `profile=global`, which a real build does not need.
- **Copying works in three steps:** `navigator.clipboard` where it exists, then `document.execCommand('copy')`, then a dialog with the link selected. The user always gets an answer. Today the call fails silently on plain `http://` (`script.js:9147`).

### 3.4 Two resets, never one

| Button | Clears | Keeps |
|---|---|---|
| **Reset Filters** | Every filter, including altitude band and text filters | View, selection, layers |
| **Reset View** | Centre, zoom and rotation, back to the site default | Filters, selection, layers |

The `h` key does what it does today: back to the home position at the same zoom, rotation cleared, selection and filters kept.

## 4. Mobile data, background tabs and failures

### 4.1 Feed health

One function turns "seconds since `now` last advanced" into a state. Nothing else decides, so the banner, status line and icons cannot disagree.

| State | Seconds without new data | Shown | Announced |
|---|---|---|---|
| Live | under 3 | Green dot, `LIVE` | No |
| Late | 3 to 14 | Amber square, `NO DATA 00:07` | No |
| Stale | 15 to 59 | `FEED STALE 00:17`; icons fade, positions freeze | Once, politely |
| Offline | 60 and over | `FEED OFFLINE 01:04` | Once, and again at 5 minutes |
| Catching up | After a gap | `CATCHING UP 90 s` until new data is drawn | Once |

The map, table and inspector stay usable in every state, and the counter never covers a control. The dot changes shape as well as colour. Measure with the browser's clock from the moment `now` advanced; comparing `now` to the wall clock would call a feeder with a wrong clock stale.

### 4.2 Page Visibility

tar1090 already stops its timers when hidden (`script.js:8613`). Keep that and fix the return:

1. **Hidden:** stop polling, stop drawing, note the time.
2. **Visible after 5 s or less:** carry on.
3. **Visible after a longer gap:** show `CATCHING UP n s`. Fetch live data first. Then fetch history for the gap in one guarded request, with backoff on failure (doc 01, B4).
4. **Draw the gap honestly.** Fill it from history if that arrives. Otherwise break the trail. Never join the last old point to the first new one with a solid line.

### 4.3 Map tiles

- Outlines of land, water and coast ship with the app and are drawn whenever tiles are missing. In the mockups they are part of each page.
- Tile errors show `TILES OFFLINE built-in outlines shown`. The build should do the same when no tile arrives within 2 s; the mockups only simulate the error. Aircraft, rings and trails do not depend on tiles.
- The outline basemaps can also be chosen on purpose. On a slow link they cost nothing.

### 4.4 Data Saver

A switch in Settings. It is manual because `Save-Data` is not Baseline and no browser supports `prefers-reduced-data` [P]. Where `navigator.connection.saveData` exists it may set the first default.

While on: no photo requests, no route lookups, no weather layers, no motion between updates. The photo slot keeps its size and says `PHOTO HELD` with `Load once`. Aircraft data keeps its normal rate, because old positions are not a saving.

## 5. Hierarchy, legibility and accessibility

### 5.1 What earns attention

1. Emergency, then feed problems.
2. The selected aircraft: identity, then ALT, GS, V/S, TRK, DIST.
3. Traffic.
4. Reference lines: rings, terrain, airspace, place names.
5. Controls.

Reference lines are thin and use the basemap's ink colour. They never use an altitude colour. Terrain rings differ by dash pattern as well as by label.

### 5.2 Progressive disclosure for Mode S and ADS-B v2

| Level | Fields | 01 | 02 | 03 |
|---|---|---|---|---|
| Always | ALT, GS, V/S, TRK, DIST | Row of five; three across on phones | Grid of six, with SQK | Grid of eight: ALT, GS, TRK and DIST with IAS, TAS, Mach and SQK. V/S is in its graph. The phone card has six, V/S included |
| One glance | Selected altitude (MCP/FCU), QNH, modes AP, VNAV, LNAV, ALT HOLD, APP, TCAS | `Autoflight` group, open | Card, under the actions, with the route | Annunciator strip, magenta targets, V/S graph |
| On request | IAS, TAS, Mach, roll, track rate, wind, OAT, NIC, Rc, NACp, NACv, SIL, SDA, GVA and the rest | Groups that open one by one | `All telemetry` | Groups in the dock; `All telemetry` on phones |

- A group remembers whether it was open.
- Values that are calculated, not received, carry a `DERIVED` tag (wind, OAT, TAT).
- A mode that is not reported is announced as "not sent", never as "off".
- Magenta for selected targets and green for engaged modes follow cockpit convention, in 03 only.

### 5.3 Numbers and words

- `font-variant-numeric: tabular-nums` and a monospace stack on every live number, so digits do not jump.
- Units are written once per value. Numbers are right-aligned in tables.
- Vocabulary: ALT, GS, HDG, TRK, SQK, V/S, RSSI, DIST, IAS, TAS, ADS-B, ADS-R, MLAT, UAT, TIS-B, LADD, PIA, MIL. Help has a glossary.
- Missing is `--`. Zero is `0`. They are never swapped.

### 5.4 Altitude colours

| Altitude | Default | CVD-safe | Night-Ops |
|---|---|---|---|
| 0 | `#f05a0f` | `#462d4d` | `#6e1a10` |
| 2,000 | `#f19222` | `#374687` | `#86230f` |
| 5,000 | `#e6bc0f` | `#3d6c87` | `#9e3010` |
| 10,000 | `#24c50d` | `#428cb4` | `#b54312` |
| 18,000 | `#0cc0bc` | `#69a6a8` | `#c95a17` |
| 25,000 | `#367df2` | `#64c1a2` | `#da7420` |
| 32,000 | `#5d27f1` | `#8adf93` | `#e8922f` |
| 40,000 | `#ce0dce` | `#fade2d` | `#f5b54a` |

- **Default** is tar1090's own ramp. Regular users read it without a legend, so it stays the default.
- **CVD-safe** rises in lightness at every stop (OKLCH 0.34 to 0.90), so it also works in greyscale. Smallest difference between neighbours, in CIEDE2000: 12.4 normal, 12.3 simulated protanopia, 12.1 deuteranopia, 6.4 tritanopia. The idea of steadily rising lightness is the one behind cividis (Nuñez, Anderton and Renslow, 2018). It has been checked by simulation, not with colour-blind users.
- **Night-Ops** uses one hue family to protect dark adaptation. Neighbours differ by only 5.7 to 10.3, so it shows "low" or "high", not the exact band. The altitude number in the label does that job.
- Colour is never the only carrier: labels, table and inspector all give the number.

### 5.5 Outlines that adapt to the basemap

Every icon gets a light or dark outline, whichever contrasts more with the basemap's average colour. If the fill itself is under 3:1, the outline is drawn thicker. On imagery both outlines are drawn. A script checked nine altitude values in every ramp against land and water on all seven basemaps: at least one of fill or outline reaches 3:1 in every case. Label text has a halo and reaches 4.5:1 against it.

That check uses each basemap's flat land and water colours. Real photo tiles vary, which is why imagery gets the double outline.

### 5.6 Contrast

All text pairs are at least 4.5:1 and all control borders, focus rings and state marks at least 3:1, in Day, Dark and Night-Ops, in all three designs. The script checked 445 pairs, including map labels and marker outlines. The tightest text pair is a pressed button in Night-Ops at 4.66:1. The tightest border is a Day control border on a tinted panel at 3.5:1.

### 5.7 Screen readers and keyboard

- **Two live regions**, both empty at load. Polite: feed stale, offline, live again, catching up. Assertive: 7500, 7600 and 7700, once per aircraft.
- Polite messages are at least 3 s apart; emergencies queue 4 s apart. **Nothing is announced on the 1 Hz update.** A test that watched both regions for six updates found no messages.
- The table has `role="grid"`, `aria-rowcount`, `aria-rowindex`, `aria-sort` and arrow keys. The map is focusable: arrows pan, `+` and `-` zoom. Whatever the map shows can also be reached through the table.
- Visible focus ring everywhere, 2 px. Focus returns to the control that opened a dialog.
- Targets: 44 px on touch, at least 24 px with a mouse.
- `prefers-reduced-motion` turns off fly-to and motion between updates.

## 6. Locked design tokens

These are the tokens in `mockups/src/core.css`. A new value needs a new token. No component writes a raw colour or a page-level z-index. Small numbers that only order things inside one component are allowed, and the mockups' test bar is exempt.

### 6.1 Size and depth

| Token | Value | Use |
|---|---|---|
| `--t1` to `--t5` | 0.75, 0.8125, 0.9375, 1.125, 1.5 rem | Meta, body and table, card value, title, callsign |
| `--sans` | System UI stack | Words |
| `--mono` | System monospace stack | Every number, callsign and code |
| `--s1` to `--s5` | 4, 8, 12, 16, 24 px | Spacing, 4 px grid |
| `--r1`, `--r2` | 2, 4 px | Radius. 02 uses 6 px on floating panels and 10 px on the sheet's top corners |
| `--hit` | 28 px, 44 px under `.touch` | Control height |
| `--e1` | 1 px line | Docked panels |
| `--e2` | 1 px line and a small shadow | Floating controls |
| `--e3` | 1 px strong line and a larger shadow | Sheets, dialogs, popovers |

No web fonts: they would cost bytes on a Pi and system fonts already have tabular figures. No blur and no transparency behind text.

| Layer | Value | Holds |
|---|---|---|
| `--z-map` | 0 | Map |
| `--z-panel` | 10 | Panels, control stacks |
| `--z-sheet` | 20 | Bottom and side sheets, command bar |
| `--z-dock` | 25 | Replay dock |
| `--z-pop` | 30 | Hover card, filter popover |
| `--z-notice` | 40 | Emergency and feed banners |
| `--z-choose` | 50 | List shown when a tap hits several aircraft. It answers a tap, so nothing may cover it |
| `--z-toast` | 60 | Short confirmations |
| `--z-stage` | 80 | Phone preview frame, mockups only |
| `--z-test` | 90 | Test bar, mockups only |

Dialogs use the browser's top layer and need no number.

### 6.2 Colour

Values below are the shared set, used as they are by 01. Concepts 02 and 03 override some of them in `medium.css` and `wild.css`; the names and meanings stay the same.

| Token | Day | Dark | Night-Ops | Use |
|---|---|---|---|---|
| `--bg` | `#ffffff` | `#161e23` | `#0c0403` | Panel background |
| `--bg2` | `#f1f4f5` | `#1e282e` | `#160807` | Table header, inputs in 02 |
| `--bg3` | `#e2e8ea` | `#2a363d` | `#260f0b` | Hover |
| `--fg` | `#172126` | `#e6edf0` | `#dd6a4c` | Text |
| `--fg2` | `#4a5860` | `#a9b7be` | `#c55f45` | Labels, units, secondary text |
| `--line` | `#d2d9dc` | `#33414a` | `#3a1710` | Dividers (decorative) |
| `--line2` | `#75848c` | `#72848e` | `#9a4a38` | Control borders |
| `--sel` | `#cde5ea` | `#1d4a56` | `#3a130c` | Selected row |
| `--acc` | `#00596b` | `#83ccda` | `#c9552f` | On-state fill |
| `--on-acc` | `#ffffff` | `#071a1f` | `#0c0403` | Text on the on-state |
| `--acc-t` | `#00596b` | `#8fd3e0` | `#dd6a4c` | Accent as text or marker line |
| `--focus` | `#0b57d0` | `#ffd24a` | `#f09a3a` | Focus ring |
| `--ok` | `#1a6f37` | `#6fd08a` | `#c55f45` | Live |
| `--warn-bg` | `#ffe9bd` | `#4a3200` | `#2c1500` | Warning banner |
| `--warn-t` | `#5c3600` | `#ffd98f` | `#e08a2e` | Text on warning |
| `--warn` | `#8f5200` | `#ffc05c` | `#e08a2e` | Late mark |
| `--crit` | `#a90f1c` | `#ff8a80` | `#f0563a` | Emergency, feed offline |
| `--on-crit` | `#ffffff` | `#2a0503` | `#0c0403` | Text on emergency |
| `--info-bg` | `#dfeaf0` | `#24343c` | `#1c0a08` | Information banner |
| `--info-t` | `#12313d` | `#d4e5ec` | `#dd6a4c` | Text on information |

Meanings are fixed in every design: `--crit` is only for 7500, 7600, 7700 and a dead feed. `--warn` is late, stale or needs attention. `--ok` is live or engaged. `--acc` is on or selected. No altitude colour is ever used for a control.

### 6.3 Identity of each design

| | 01 Mild | 02 Medium | 03 Wild |
|---|---|---|---|
| Accent | tar1090 teal `#00596b` | Chart ink `#131f3a` and magenta `#8f1460` | Engaged green `#5fd38a`, target magenta `#f08fd0` |
| Default theme | Day | Day | Dark |
| Panels | Docked, square | Floating, solid, 6 px radius | Docked, hairlines, no shadow |
| Table rows | Tinted by source, as today | Plain | Plain, 23 px high |

## Sources

Primary: [OpenLayers Map](https://openlayers.org/en/latest/apidoc/module-ol_Map-Map.html) and [VectorLayer](https://openlayers.org/en/latest/apidoc/module-ol_layer_Vector-VectorLayer.html); WCAG 2.2 Understanding pages for [2.5.1](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html), [2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html), [2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html) and [4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html); [Apple accessibility guidelines](https://developer.apple.com/design/human-interface-guidelines/accessibility); MDN on [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action), [overscroll-behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior), [env()](https://developer.mozilla.org/en-US/docs/Web/CSS/env), [Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API), [clipboard](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/clipboard), [live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions), [aria-rowcount](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowcount) and [prefers-reduced-data](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-data); [WebKit on home-screen web apps](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/); [NN/g on bottom sheets](https://www.nngroup.com/articles/bottom-sheet/); [readsb JSON fields](https://github.com/wiedehopf/readsb/blob/dev/README-json.md); [tar1090 URL parameters](https://github.com/wiedehopf/tar1090/blob/master/README-query.md); [Flightradar24 app playback](https://support.fr24.com/support/solutions/articles/3000118472-how-to-view-a-single-flight-playback-from-the-flightradar24-app-).

Vendor and research pages seen only as search results, not opened: [Mapbox cooperative gestures](https://docs.mapbox.com/mapbox-gl-js/example/cooperative-gestures); [Linear command menu](https://linear.app/changelog/2019-12-18-new-command-menu); [Raycast action panel](https://manual.raycast.com/action-panel); [AG Grid DOM virtualisation](https://www.ag-grid.com/react-data-grid/virtual-dom/); [cividis paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC6070163).

Secondary: [FAA terminal display colours](https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap3_section_9.html) and [HF-STD-010A](https://trid.trb.org/View/2719315) (search summaries); [ERAM simulator manual](https://forums.poscon.net/docs/support/manuals/eramv1/data-blocks/) (not an FAA document); [ForeFlight traffic colours](https://support.foreflight.com/hc/en-us/articles/204372625-What-do-the-different-colors-of-ADS-B-traffic-icons-indicate-in-ForeFli) and [declutter](https://support.foreflight.com/hc/en-us/articles/4406036663063-What-traffic-features-does-ForeFlight-Mobile-offer); [SkyVector worldwide charts](https://www.flyingmag.com/avionics-gear-pilot-supplies-skyvector-unveils-worldwide-charts/); [Flightradar24 filters](https://www.flightradar24.com/blog/tutorial/new-filters-flightradar24-mobile-app/); [FlightAware overview](https://bellingcat.gitbook.io/toolkit/more/all-tools/flightaware); [RadarBox presets](https://www.radarbox.com/blog/filter-presets-are-now-available-on-radarboxcom); [airplanes.live map help](https://airplanes.live/map-help); [deck.gl picking radius](https://github.com/uber/deck.gl/pull/641); [GitHub command palette](https://docs.github.com/en/get-started/accessibility/github-command-palette).
