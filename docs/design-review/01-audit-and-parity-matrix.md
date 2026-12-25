# 01. Codebase audit and parity matrix

Audited commit: `dee77cd`, version 3.14.1828. Paths are relative to `html/` unless they name a repo-root file such as `nginx.conf`. Every `file:line` below was produced by a script that searches the source for the quoted identifier, so the numbers match that commit. Later upstream commits will shift them.

Method: every line of `index.html`, `style.css`, `early.js`, `defaults.js`, `config.js`, `formatter.js` and `planeObject.js` was read, and most of `script.js`. 1,919 observations were recorded with a source quote. A script matched 1,917 quotes back to the source, and the two that did not match were dropped. Sizes and screen checks come from headless Chromium with emulated phones. Nothing here comes from a real phone. Where a statement is an inference, it says so.

## 1. Findings that change the design

1. **A frozen feed is never reported.** The test at `script.js:477` cannot become true in live mode. `processReceiverUpdate` returns early when `data.now` has not advanced (`script.js:317`), and otherwise sets `last` to the *previous* `now` (`script.js:342`). If the decoder dies while the web server keeps serving the old `aircraft.json`, aircraft stay on the map in full colour. Globe mode has no staleness check at all.
2. **There is no working responsive layout.** The only `@media` rule in `style.css` is malformed: `max-width: 1 calc(000px * var(--SCALE))` (`style.css:413`), left by a search and replace that split `1000px`. Repairing it would not help either: it only hides `.dateTime`, which no markup uses any more. Phones get the desktop layout with a 290 px info panel (`script.js:4946`) and a sidebar that opens at 25% of the screen (`script.js:1318`), about 97 px on a 390 px phone. Measured on the unmodified page at 390x844: after an aircraft is tapped, the panel shows a photo slot, registration, airline and flags. Altitude and speed appear only after scrolling. At 844x390 the button column runs past the bottom edge.
3. **Local feeders have no share link.** "Copy Link" only appears with an aircraft selected *and* `globeIndex || shareBaseUrl` (`script.js:9158`). On plain `http://` the clipboard API does not exist and the call is unguarded (`script.js:9147`), so it fails without a message.
4. **"URL beats storage" is not true today.** Stored `userScale` beats `?kiosk` and `?largeMode` (`script.js:1146`). `enableLabels`, `trackLabels`, `tableInView` and `noVanish` are OR-ed with storage, so a link cannot turn them off (`script.js:1268`). Some parameters also write themselves permanently into the recipient's browser: `hideSidebar`, `sidebarWidth` (`script.js:1085`), `nowebgl` (`script.js:1047`), `showGrid` (`script.js:1051`) and `customTiles` (`early.js:269`).
5. **The default altitude ramp fails for red-green colour blindness.** With simulated protanopia, 5,000 ft and 10,000 ft differ by 1.6 ΔE2000 (31.5 with normal vision). With simulated deuteranopia the closest pair is 2,000 ft and 10,000 ft, at 3.7. Below about 10 the difference is hard to see on a small icon.

### Where the code disagrees with the brief

| Assumption | What the code does |
|---|---|
| Hit testing needs to be added | A tolerance already exists: 30 px on mobile, 20 px on desktop, times scale (`script.js:2764`). What is missing is a way to choose when several aircraft sit under one finger. |
| Background tabs are not handled | They are. Timers stop when hidden (`script.js:8613`) and local history is refetched on return (`script.js:8556`). The redesign must keep this and fix two faults (B4 and B5 below). |
| Wind is derived in the browser | The browser derivation is switched off. Wind comes from readsb's `wd` and `ws` fields. |
| NIC is shown | Only `nic_baro`, `rc`, `nac_p`, `nac_v`, `sil` and `sil_type` are read. Plain `nic`, `sda` and `gva` are never parsed (`planeObject.js:1407`), although readsb publishes them. |
| Airframes and graphs1090 links exist | Airframes is a dead hook writing to an element that is not in the page (`script.js:3795`). graphs1090 appears only in a comment. FlightAware is off by default. The redesign adds these links; they are new, not carried over. |
| The global table renders 5,000 rows | It stops at 80 rows without telling the user (`script.js:4434`). Local mode has no limit. |
| The table rebuilds each cell | Cell writes are already compared before writing. The real cost is moving every row into a new `<tbody>` on each refresh (`script.js:4503`). |
| `T` toggles tracks | Lowercase `t` toggles all tracks. Capital `T` flips a TIS-B setting that no other code reads, so it has no effect today (`script.js:5780`). |

## 2. Feature and parity matrix

"Required redesign behaviour" names the control's new home: **Map**, **Quick bar** (search plus filter chips), **Table**, **Inspector**, **Layers**, **Settings**, **Filters** (full form), **Replay**, **Help** and **Status** (feed health). Section 2.12 maps those homes to each mockup.

### 2.1 Map button column and header

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Military filter (`U`) | `#U` `index.html:802`, `script.js:5124` | 27x27 px `div`, single letter, meaning only in a hover `title` | Quick bar chip `MIL`, a real `<button aria-pressed>`, 44 px on touch, key `u` |
| Home / reset map (`H`) | `#H` `index.html:803`, `script.js:4880` | Recentres, resets rotation, ends Follow and hides the error box. The zoom stays, and nothing says any of this | Two buttons: **Reset view** (centre, zoom and rotation) and **Reset filters**. `h` works as it does today and keeps the zoom |
| All tracks (`T`) | `#T` `index.html:804`, `script.js:4795` | Works by selecting everything, so it destroys the current selection | Chip `TRACKS` with its own state; selection is untouched, key `t` |
| Replay (`RP`) | `#RP` `index.html:805`, `script.js:8453` | Bar covers the map bottom | Replay dock with a scrubber, key `Y` |
| Map labels (`L`) | `#L` `index.html:818`, `script.js:5293` | On-state changes only the letter colour, white to black on `#00596b`, which is 2.64:1 | Chip `LABELS` with an inverted on-state, key `l` |
| Extended labels (`O`) | `#O` `index.html:819`, `script.js:5306` | Cycles through states with no name for the current one | Label detail control: Callsign / ALT GS / REG TYPE / WIND, key `o` |
| Track labels (`K`) | `#K` `index.html:820`, `script.js:5323` | Only visible once a track exists, so the button seems dead | Layers > Tracks > Time labels, key `k` |
| Map dim (`B`) | `#B` `index.html:823`, `script.js:5149` | Full-canvas blend on every base render (`script.js:5165`); still applies a quarter-strength fill when off | Layers > Dim slider, done with a CSS filter on the base canvas, key `b` |
| Table in view (`V`) | `#V` `index.html:826`, `script.js:5273` | Off by default on local installs, on for globe, with no hint which | Table header toggle `IN VIEW` with a row count, key `v` |
| Multi-select (`M`) | `#M` `index.html:827`, `script.js:5332` | Panel still shows one aircraft; no comparison | `M` turns on a compare table; long-press adds on touch, shift-click on desktop |
| Persistence (`P`) | `#P` `index.html:830`, `script.js:5133` | The name gives no clue that old aircraft stop vanishing | Settings > "Keep aircraft after signal loss", key `p` |
| Isolate (`I`) | `#I` `index.html:831`, `script.js:5106` | Active state is easy to forget; the sky then looks empty | Inspector action plus a persistent `ISOLATED n` banner with Exit, key `i` |
| Random plane / redraw heatmap (`R`) | `#R` `index.html:834`, `script.js:5258` | One button with two unrelated meanings | Help > Random aircraft. With the heatmap on, `r` and a button under Layers > Heatmap redraw it |
| Follow (`F`) | `#F` `index.html:835`, `script.js:4858` | Any pan ends it without notice | Inspector action; a pan shows `FOLLOW ENDED` with Resume, key `f` |
| Fullscreen | `#fullscreenButton` `index.html:816` | Shown only when the user agent matches a mobile list | More menu; hidden where the API is missing |
| Settings cog | `#settingsCog` `index.html:817` | `div`, no keyboard access | Settings button with a label |
| Expand / shrink / hide sidebar | `index.html:814`, `index.html:866`, `index.html:811` | Three arrow icons whose meaning changes with state | One panel toggle, plus **Full table**, which gives the table the whole window. Esc returns to the map |
| Splitter | `#splitter` `index.html:859` | jQuery UI resizable; pixel width stored and not re-clamped on rotation (`script.js:1318`) | Pointer-events splitter, `role="separator"`, arrow keys, clamped on resize |
| Hide all buttons (`H` key) | `script.js:1180` | No visible way back on touch | Kept; one `SHOW UI` button always remains |
| Altitude chart | `#altitude_chart` `index.html:838`, `script.js:5244` | The legend is a picture in an unnamed button; hidden on mobile | Drawn legend that doubles as the altitude filter |
| Zoom level readout | `#zoomLevel` `index.html:795` | 10 px text that ignores the scale setting | Map corner in every concept, scales with text; also in Layers |

### 2.2 Search, filters and table

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Search callsign / ICAO / reg / type | `#search_input` `index.html:956`, `script.js:5414`, `script.js:6330` | Selects matches with no list to pick from; 15 px high input | Quick bar search with a ranked result list, `/` to focus |
| Jump to airport or lat,lon | `#jump_input` `index.html:966`, `script.js:5351` | Separate box that looks the same as search | Same search box: airports and coordinates appear as "Go to" results, key `j` |
| Search warning | `#search_warning` `index.html:973` | Not announced | `role="status"` under the field |
| Altitude min / max | `#altitude_filter_min` `index.html:983`, `script.js:5448` | Needs Enter or a button; nothing on the map shows a filter is on | Band control on the altitude legend plus number fields; live |
| Source filter | `#sourceFilter` `index.html:1004`, `script.js:1903` | jQuery UI selectable: Ctrl-click for more than one, impossible on touch | Toggle chips ADS-B, UAT, MLAT, TIS-B, MODE-S, ADS-C, OTHER |
| Flag filter (Military, PIA, LADD) | `#flagFilter` `index.html:1021`, `script.js:1942` | Same Ctrl-click problem | Chips `MIL`, `PIA`, `LADD` |
| Regex filters: callsign, squawk, type, description, ICAO, registration, route, country, category | `script.js:5600`, `script.js:5531`, `planeObject.js:252` | Nine rows with Update/Reset pairs; an invalid pattern gives no message; clearing one can drop the others (B23) | Filters form; live, and an invalid pattern is marked in the field with the reason |
| Ground vehicles, blocked MLAT | `#groundvehicle_filter` `index.html:781`, `#blockedmlat_filter` `index.html:785` | In Settings, away from the other filters | Filters form |
| Max range | `script.js:1202` | URL only | Filters form plus URL |
| TIS-B toggle (`T` key) | `script.js:5780` | Key only, no control, and no effect: the flag it flips is never read | Source chip `TIS-B`; `T` now selects it |
| No MLAT (`N` key), no GPS only (`G` key) | script.js lines 3317 and 3244 | Key or URL only; state invisible | Source chip `MLAT` and a `NO GPS` toggle in Filters; keys kept |
| Active filter summary | none | Filters can hide everything with no explanation | `n FILTERS` counter and removable chips; an empty result offers Reset filters |
| Reset filters | per-row buttons, e.g. `index.html:1008` | No single reset | One **Reset filters** button everywhere |
| Aircraft table, 22 columns | `#planesTable` `index.html:1043`, `script.js:4079` | Mouse only: rows and headers cannot take focus (`planeObject.js:2217`); 80-row silent cap in globe mode | Virtualised table: every row reachable, `aria-rowcount`, header buttons with `aria-sort`, arrow keys |
| Column show / hide / reorder | `#sortableColumns` `index.html:1039` | Reorder is drag only | Checkbox plus move buttons |
| More / even more / all lines | `script.js:919`, `script.js:933` | Three settings for one limit | Removed. Virtualisation makes the limit unnecessary |
| Row colours by source | `#legend` `index.html:1046` | ADS-B and UAT backgrounds differ by 1.02:1; the Source column is hidden by default | Tint kept in 01, and a text source code in every design |
| Double-click a row or icon to follow | `planeObject.js:2220` | Touch users cannot discover it | `Follow` button; double-click kept |
| Counts and message rate | `#dump1090_total_ac` `index.html:917`, `#dump1090_message_rate` `index.html:918` | In the sidebar, gone when it is hidden | Status, always visible |

### 2.3 Selected aircraft panel

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Callsign, hex, close | `index.html:87`, `index.html:89`, `index.html:82` | Close target is 20x20 px | Inspector header, 44 px close on touch |
| Copy link | `script.js:9147` | See finding 3 | Copy Share Link in the map controls and the Inspector, in every profile |
| Photo | `#selected_photo` `index.html:162`, `script.js:3478` | No failure handler on the default source, so a failed lookup stays on `Loading image...`. Separately, a reversed subtraction blocks any later retry for that aircraft (`script.js:3510`) | Fixed-ratio slot with four states: loading, loaded, held by Data Saver, failed with Retry |
| Photo credit | `#copyrightInfo` `index.html:163` | 10 px text | 12 px, always with the image |
| Registration, country, airline | `index.html:171`, `index.html:177`, `index.html:186` | Values wrap in a 200 px column | IDENT group |
| Type, long name, description | `index.html:200`, `index.html:205`, `index.html:216` | Three rows for one fact | IDENT group, code first |
| Owner / operator, year | `index.html:210` | Long names push the panel height | IDENT group, wraps to two lines at most |
| DB flags | `index.html:194` | Plain text links | `MIL` `PIA` `LADD` tags |
| Squawk | `index.html:225` | Emergency shown only by colour | Text tag `7700 EMERG`, plus the `emergency` field |
| Route | `index.html:235`, `planeObject.js:2981` | Arrives late and shifts the rows below | Reserved line, `--` until known |
| Trace viewer, day picker, legs, playback | `index.html:248`, `index.html:250`, `index.html:265`, `index.html:281` | Twelve small buttons in a 200 px panel | Inspector > Trace and legs: show, previous and next leg, play. Playing opens the replay dock, which has date, time, speed and scrubber |
| Receiver ID | `index.html:307` | Raw UUID | SIGNAL group, Global only |
| Speed, altitude, vertical rate, track, position, distance | `index.html:313`, `index.html:319`, `index.html:334`, `index.html:345`, `index.html:355`, `index.html:365` | Same visual weight as every other row | Primary readout: ALT, GS, V/S, TRK, DIST at a larger size |
| Source, RSSI, message rate and count, last position, last seen | `index.html:387`, `index.html:396`, `index.html:404`, `index.html:411`, `index.html:423`, `index.html:431` | Separate group far below | SIGNAL group |
| Position epoch | `index.html:731` | Unix seconds with no unit | INTEGRITY group |
| Export KML (geom, geom avg, baro) | `index.html:740`, `script.js:8979` | Three buttons with near-identical names | Inspector > Export KML with a three-way choice |
| Mouse-over card | `index.html:29`, `script.js:3956` | Hover only | Desktop extra. Everything in it is also one tap away |

### 2.4 Mode S EHS and ADS-B v2 fields

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Selected altitude | `index.html:448` | The FMS value silently wins over MCP/FCU, and the panel does not say which one it shows | Two fields: `SEL ALT MCP` and `SEL ALT FMS` |
| Selected heading | `index.html:456` | Far from actual heading | AUTOFLIGHT group |
| QNH | `index.html:575` | Under Altitude, away from selected altitude | AUTOFLIGHT group, hPa and inHg |
| Nav modes | `index.html:647` | Comma-separated text | Annunciators `AP VNAV LNAV ALT HOLD APP TCAS`; lit and unlit differ in shape as well as colour |
| IAS, TAS, Mach | `index.html:519`, `index.html:511`, `index.html:527` | `n/a` rows for aircraft that never send them | AIR DATA group; fields not sent collapse into one line |
| Roll, track rate | `index.html:631`, `index.html:623` | Sign only (negative means left) | Value plus `L` or `R` |
| Wind speed and direction | `index.html:472`, `index.html:480` | Nothing says the value is derived | AIR DATA, marked as derived |
| OAT / TAT | `index.html:488` | Same | AIR DATA, marked as derived |
| True / magnetic heading, declination | `index.html:599`, `index.html:607`, `index.html:615` | Four direction rows with similar names | DIRECTION group |
| Baro / geometric altitude and rates | `index.html:543`, `index.html:559`, `index.html:551`, `index.html:567` | Shown twice in the panel | ALTITUDE group, once |
| NACp, NACv, SIL, NICbaro, Rc | `index.html:684`, `index.html:700`, `index.html:692`, `index.html:708`, `index.html:716` | Meaning in hover titles only | INTEGRITY group with a field glossary in Help |
| NIC, SDA, GVA | not parsed, `planeObject.js:1407` | Missing although readsb sends them | **New.** INTEGRITY group |
| ADS-B version, category | `index.html:655`, `index.html:663` | Bare codes | IDENT and INTEGRITY groups |
| Ident (SPI) | not shown | Missing | **New.** `IDENT` tag while active |

### 2.5 Layers, basemaps and overlays

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Layer switcher | `layers.js:15` | 40-plus entries in nested lists with small checkboxes | Layers panel: common basemaps as large buttons, the rest in a grouped list |
| OSM family, OpenFreeMap (online and offline) | `layers.js:70`, `layers.js:194`, `layers.js:58` | Offline and online copies look alike | Tag `OFFLINE` or `ONLINE` |
| ESRI, CARTO, Mapbox, GIBS | `layers.js:231`, `layers.js:349`, `layers.js:407`, `layers.js:330` | Tile errors are silent; the map goes grey | Tile watchdog falls back to embedded outlines with a `TILES OFFLINE` notice |
| VFR sectional / terminal, IFR low / high, chartbundle | `layers.js:433`, `layers.js:475`, `layers.js:505` | Icons lose contrast on busy charts | Halo chosen from basemap luminance |
| openAIP, TFRs, special use airspace | `layers.js:520`, `layers.js:545`, `layers.js:571` | No legend | Layers > Airspace |
| NEXRAD, NOAA infrared and radar, RADOLAN, IMS, RainViewer | `layers.js:616`, `layers.js:659`, `layers.js:733`, `layers.js:766`, `layers.js:813` | The frame's age is not shown | Layers > Weather with frame time; off under Data Saver |
| US, UK and DE geojson sets, KML overlays | `layers.js:1007`, `early.js:866` | Same nested list | Layers > Reference |
| AIS-catcher ships | `layers.js:956`, `script.js:2272` | Mixed in with aircraft | Layers > Other traffic |
| Drones | `script.js:2217` | No toggle | Layers > Other traffic |
| Range rings and site dot | `script.js:1609`, `script.js:7245` | Black lines vanish on dark maps | Ink taken from the basemap record |
| Terrain outline (`upintheair.json`) | `script.js:7292` | Altitude rings are hard to tell apart | One line style per altitude, labelled on the line |
| Actual range outline | `script.js:7343` | No label | Layers > Coverage, labelled |
| Globe tile grid | `script.js:1051`, `script.js:8350` | URL only, and it persists after the visit | Layers > Globe tile grid, session only |
| Custom tiles | `early.js:269` | Written to storage from a link | Session only unless the user keeps it |

### 2.6 Tracks, history, heatmap and replay

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Selected trail coloured by altitude | `planeObject.js:1919` | The ramp fails for colour blindness | Same colouring plus the optional CVD-safe ramp |
| Estimated segments | `planeObject.js:368` | After a hidden tab, a line can bridge the gap | Gap drawn dashed, or filled from history before drawing |
| Last leg only | `script.js:1422`, script.js line 3287 | Setting with no context | Settings > Tracks, key `L` |
| Persistent trails `?pTracks` | `early.js:344` | URL only | Layers > Persistent trails; URL kept |
| Heatmap `?heatmap`, `?realHeat` | `early.js:287`, `script.js:7633` | URL only, ten parameters | Layers > Heatmap with opacity, point size and Redraw; all parameters kept |
| Replay `?replay` | `early.js:278`, `script.js:8017`, `index.html:841` | Date, hour, minute and speed as separate widgets | Replay dock: scrubber, native date input, speed 1x to 1000x with today's default of 30x, `REPLAY` banner so past data is never mistaken for live |
| Trace links `?showTrace`, `leg`, `startTime`, `endTime`, `timestamp` | `early.js:612`, `script.js:6180` | Work, but nothing in the interface mentions them | Kept; Help lists them. The mockups read `showTrace` and `leg` |
| Heading line | `planeObject.js:2114` | Config only, default 0 | Settings > Vector: off, 1, 2, 5 min |

### 2.7 Settings

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Units | `index.html:774` | Far from the numbers it changes | Settings > Units |
| UI and icon scale | `index.html:763`, `index.html:767` | jQuery UI sliders with no value shown | Native range inputs with values |
| Dark mode, darker colours, dim | `script.js:3076`, `script.js:3046`, `script.js:3130` | Three separate switches | Theme choice (Day, Dark, Night-Ops) plus Dim |
| Coloured planes / trails | `script.js:1648`, `script.js:1663` | None | Settings > Colour, with the CVD-safe ramp |
| Label units, slim wind labels, geometric labels | `script.js:1549`, `script.js:1534`, `script.js:1436` | Scattered | Settings > Labels |
| EGM conversion | `script.js:1449` | Fetches 1.87 MB gzipped with only "long load" as a warning | Settings > Altitude, states the size |
| QNH correction, altimeter box | `script.js:1479`, `index.html:930` | The box floats in the sidebar with no link to the setting | Settings > Altitude, one group |
| UTC live / historic | `script.js:1510`, `script.js:1522` | Two switches | Settings > Time |
| Photos: planespotters.net, planespotting.be | `script.js:1747`, `script.js:1733` | Two switches that exclude each other | One choice: planespotters.net, planespotting.be, off |
| Route lookup | `script.js:1767` | Sends the callsign and position to a remote service without saying so | Settings > Online lookups with one line on what is sent; off under Data Saver |
| Info block on / wide, mouse-over | `script.js:1795`, `script.js:1805`, `script.js:1821` | None | Settings > Panels |
| Include filters in URLs | `script.js:1574` | Off by default, so shared links lose filters | Copy Share Link always includes them; the setting controls only the address bar |
| Auto-select, update GPS | `script.js:1633`, `script.js:1622` | None | Settings > Map |
| WebGL | `script.js:2587` | None | Settings > Advanced |
| Debug tracks / all, keys `D` `P` `J` | `script.js:1584`, `script.js:1595` | The three keys flip three flags that have no control | Settings > Advanced, one switch for each; keys kept |
| Reset all settings | `early.js:214` | Clears everything with no confirmation | Confirmation first |

### 2.8 Keyboard shortcuts

All are in the `keydown` handler at `script.js:3157`. None is listed in the interface.

| Keys | script.js line | Action today | Redesign |
|---|---|---|---|
| `c`, `Esc` | 3174 | Deselect all | `Esc` closes the top panel first, then deselects. `c` unchanged |
| `q` `-` / `e` `+` | 3180 / 3185 | Zoom | Unchanged |
| `w a s d`, arrows | 3191 | Pan a quarter of the view and end Follow | Unchanged, and a notice says Follow ended; arrows move through rows when the table has focus |
| `b` `l` `o` `k` | 3223, 3277, 3280, 3283 | Dim, labels, label detail, track labels | Unchanged |
| `m` `v` `i` `p` `u` | 3226, 3229, 3269, 3273, 3266 | Multi, in view, isolate, persistence, military | Unchanged |
| `t` / `T` | 3241 / 3259 | All tracks / TIS-B, which does nothing today | `t` unchanged. `T` selects the TIS-B source |
| `f` `r` `R` | 3255, 3232, 3238 | Follow, random, fetch now | Unchanged |
| `h` / `H` | 3248 / 3251 | Home / hide buttons | Unchanged |
| `Y` `L` `N` `G` | 3263, 3287, 3317, 3244 | Replay, last leg, no MLAT, no GPS only | Unchanged |
| `j` / `J` `D` `P` | 3309 / 3312, 3290, 3295 | Jump / debug | `j` focuses search. Debug keys unchanged |
| `?` | 3300 | Logs the aircraft to the console | **Moved.** `?` opens Help. The dump becomes Inspector > Copy raw JSON |
| `/`, `Ctrl/Cmd+K` | none | none | **New.** Search; command palette (03) |
| all single keys | n/a | Cannot be turned off, which WCAG 2.1.4 asks for | Settings > Single-key shortcuts |

### 2.9 URL parameters

106 parameters are read in code. All stay valid with the same names and case-insensitive matching. `README-query.md` documents most of them.

| Group | Parameters | Read at | Redesign note |
|---|---|---|---|
| Selection | `icao` `reg` `callsign` `mil` `noIsolation` | `script.js:3326`, `script.js:2392`, `script.js:6197`, `script.js:6264`, `script.js:6227` | `icao` takes a comma list, used for multi-select links |
| Position | `lat` `lon` `zoom` `airport` `centerReceiver` `lockDotCentered` `mapOrientation` `SiteLat` `SiteLon` `SiteClear` | `script.js:3327`, `script.js:6200`, `script.js:3328`, `script.js:6304`, `script.js:6307`, `script.js:1208`, `script.js:955` | Copy Share Link writes `lat`, `lon`, `zoom`. It never writes the site position |
| Filters | `filterAltMin` `filterAltMax` `filterSources` `filterDbFlag` `filterMaxRange` `icaoFilter` `icaoBlacklist` `noRegOnly` `nogpsOnly` `badgps` and nine `filter*` text fields | `script.js:1231`, `script.js:1250`, `script.js:1254`, `script.js:1202`, `script.js:1194` | Always in the share link |
| Display | `enableLabels` `extendedLabels` `trackLabels` `labelsGeom` `geomEGM` `atcStyle` `darkerColors` `mapDim` `mapContrast` `labelScale` `iconScale` `scale` `largeMode` `outlineWidth` `outlineColor` `monochromeMarkers` `monochromeTracks` `altitudeChart` `rangeRings` `squareMania` `halloween` | `script.js:1268`, `script.js:1272`, `early.js:265`, `script.js:1108`, `script.js:1144`, `script.js:1133` | A URL value overrides storage in both directions, for this visit only |
| Layout | `kiosk` `mobile` `desktop` `hideSidebar` `sidebarWidth` `hideButtons` `tableInView` `sortBy` `sortByReverse` | `script.js:1065`, `script.js:1083`, `script.js:1085`, `script.js:1180`, `script.js:7182` | No more writes to storage |
| Layers | `baseMap` `overlays` `offlineMap` `customTiles` `tfrs` `uk_advisory` `aiscatcher_server` `showGrid` | `script.js:1183`, `script.js:1191`, `script.js:1187` | Names unchanged |
| Tracks | `allTracks` `tempTrails` `noVanish` `pTracks` `pTracksInterval` `leg` `showTrace` `startTime` `endTime` `timestamp` | `script.js:1090`, `script.js:1094`, `script.js:1294`, `early.js:340` | Unchanged |
| Heatmap | `heatmap` `realHeat` `heatDuration` `heatEnd` `heatLines` `heatfilters` `heatAlpha` `heatBlur` `heatWeight` `heatRadius` `heatManualRedraw` | `early.js:296`, `early.js:308` | Unchanged |
| Replay | `replay` or `r`, `replaySpeed` `replayPaused` | `script.js:7890`, `script.js:7897` | Unchanged |
| Data source | `feed` `uuid` `noglobe` `ift` `l3harris` `limitUpdates` `nowebgl` `routeDisplay` `autoselect` | `early.js:225`, `early.js:243`, `script.js:1037`, `script.js:1047` | `nowebgl` no longer sticks |
| Maintenance | `reset` `toggles` `showerrors` `jse` `debugFetch` `screenshot` `iconTest` `iconTestLabels` | `early.js:221`, `script.js:873`, `script.js:608` | Unchanged |

### 2.10 Status, errors and embedding

| Feature | Current DOM / file location | Current UX failure mode | Required redesign behaviour |
|---|---|---|---|
| Update error banner | `index.html:1058`, `script.js:365` | Red box on the first failed request; the zstd decode path leaves it up (`script.js:378`) | One connection state driven by time since good data |
| Paused notice | `index.html:1063` | Not announced | `CATCHING UP n s` until the first fresh response |
| Generic and JS errors | `index.html:1067`, `index.html:1072` | Cover the map centre | Dismissible, `role="alert"` |
| Loading progress | `index.html:747` | Blocks the page during history load | Map first; history fills in behind it |
| Inaccurate position warning | `index.html:1071` | None | Kept |
| Page title counts, `PlaneCountInTitle` and `MessageRateInTitle` | `script.js:3410` | Off unless set in `config.js` | Unchanged |
| Kiosk | `script.js:1065` | Stored scale overrides it | Chrome-free layout, wake lock where available |
| Aggregator header, version, links | `index.html:889`, `index.html:901`, `index.html:904` | Mixed with live counts | Help > About. `install.sh` edits `webinterface_version`, so that id stays |
| Audio player | `index.html:911` | None | More menu |
| Third-party anchors | `index.html:12`, `index.html:26`, `index.html:1076` | None | Kept. They are also how the redesign attaches |

### 2.11 Links out

| Link | Today | Redesign |
|---|---|---|
| planespotters.net | Default photo source and link (`script.js:5719`) | Kept |
| JetPhotos | Only if `jetphotoLinks` is set (`script.js:5713`) | Always in the link row |
| FlightAware | Only if `flightawareLinks` is set (`script.js:5487`) | Always in the link row |
| FAA and other national registries | `script.js:8752` | Kept |
| Airframes | Dead hook (`script.js:3795`) | **New** link |
| graphs1090 | Not present | **New**, Local profile only |

### 2.12 Where each home lives

| Home | 01 Mild | 02 Medium | 03 Wild |
|---|---|---|---|
| Quick bar | Toolbar above the map | Floating bar, top | Top strip plus command palette |
| Filters | Sidebar tab | Popover from the bar; sheet on phones | Dock tab and palette commands |
| Table | Sidebar, resizable | Right drawer; sheet on phones | Dock tab; triage cards on phones |
| Inspector | Pane beside the table; bottom sheet on phones | Left card, expandable; sheet on phones | Right dock; triage card on phones |
| Layers, Settings, Help | Layers is a sidebar tab; the others are toolbar buttons with a dialog | Control stack, dialog | Palette plus dialog |
| Altitude band | Legend strip on the map | Legend, bottom left | Altitude profile scope |
| Replay | Bar under the map | Dock, bottom centre | Strip above the profile |
| Status | Sidebar header | Pill, bottom left | Top strip |

### 2.13 Kept, but not shown in the mockups

These rows have a home above and must be built, but the mockups do not act them out. Nothing here is dropped.

| Capability | What the mockups show |
|---|---|
| Online basemaps, openAIP, special use airspace, non-US weather, KML and geojson sets | Named in Layers under the right heading, marked as not loaded. The map is drawn from built-in outlines, so no tile server is contacted |
| AIS-catcher ships and drones | Two disabled switches in Layers that name the `config.js` setting they need |
| `startTime`, `endTime`, `timestamp`, the finer heatmap parameters, `customTiles` | Listed in Help |
| Audio player, inaccurate position warning, page title counts | Not shown |
| Generic and JS error boxes | Not shown: the mock-ups have no failing server to report. Same `error_box` markup with `role="alert"` and a close button |
| Help > About: version, links to the aggregators, `webinterface_version` | Not shown. The id must stay, because the installer writes the version into it |
| Live photos and routes | A drawn placeholder and simulated routes. The real links are in the link row |

## 3. Performance, network and mobile bottlenecks

Sizes are bytes after `gzip -9`. Initial load today: application JS 185,599; libraries 397,765; CSS 16,631; HTML 7,838. That is 607,833 in total, plus a 78,874-byte sprite sheet and any database chunks.

| Id | Severity | Location | Root cause | Effect | Fix |
|---|---|---|---|---|---|
| B1 | High | `script.js:477` | The stale test can never be true, and does not run in globe mode | A dead feed looks live | Record wall-clock time when `now` advances; compare against it in one place |
| B2 | High | `script.js:636` | One counter gates all requests, so the slowest tile sets the pace. Only the binary formats have a timeout (`script.js:792`); the JSON request has none | One hung request stops a local map. Reproduced: no new request in 30 s after the server was healthy again, and no banner | Timeout on every request; in-flight state per tile |
| B3 | Medium | `script.js:378` | Several error paths with different clean-up rules | Banner flashes on one bad packet, or stays up | One connection-state function |
| B4 | Medium | `script.js:8608` | On wake with the server down, history retries every 500 ms with no backoff, and each hide/show adds another loop | Battery drain and request pile-up. Reproduced: 2.0 requests/s after one hide/show, 7.6 after four | Resume live first, then one guarded retry with backoff |
| B5 | Medium | `script.js:8645` | Repaints from pre-hide data before anything new arrives; gaps over 15 s are still joined by a line (`planeObject.js:535`) | Old positions shown as live | `CATCHING UP` state until the first response; break the trail or backfill it |
| B6 | Medium | `script.js:4503` | Every refresh moves all rows into a new body, with automatic table layout | Whole-table layout on each refresh (inferred, not profiled) | Fixed row height, virtual rows, move only changed rows |
| B7 | Medium | `script.js:4434` | The limit applies only in globe mode with the map visible | 80-row silent cap there, no cap elsewhere | Virtualise in every mode |
| B8 | Low | `script.js:4423` | The sort runs before the "is the sidebar visible" test | Wasted work on phones, where it is hidden | Return early |
| B9 | Medium | `script.js:2181` | 20 Hz polling to detect map movement that OpenLayers already reports | Constant wake-ups on battery | View events and one `requestAnimationFrame` batch |
| B10 | Medium | `script.js:6102` | All WebGL features are destroyed and rebuilt on each refresh to get altitude order | Garbage and frame drops with thousands of aircraft (inferred) | Keep features; rebuild only when the order changes |
| B11 | Medium | `script.js:2537` | Labels share the icon layer, so decluttering would hide aircraft | Overlapping labels | Separate label layer with priority |
| B12 | Low | `script.js:4056` | A memory workaround rebuilds every marker and row each five minutes | Periodic stall | Persistent features first, then test its removal |
| B13 | Low | `script.js:5165` | Dim is a canvas blend per base render | Extra fill cost at high pixel density | CSS filter on the base layer |
| B14 | Medium | `early.js:424` | Decoding, history parsing and all UI updates share one thread; one `refresh()` updates everything | Input delay during history load | Dirty flags per view, then a worker |
| B15 | Medium | `index.html:1079` | Named `.min` but is unminified, comments included (19,061 lines), for six widgets | 126,241 gzipped bytes, 32% of library weight | Replace the six widgets with native controls, then drop the file |
| B16 | Medium | `nginx.conf:137` | Only `db-*.js` is served pre-compressed. Other JS and CSS rely on the host's global gzip settings | Uncompressed JS on a server that only gzips HTML (inferred, not tested) | `gzip_types` in the `/INSTANCE` location |
| B17 | High | `index.html:10` | `user-scalable=no, maximum-scale=1.0`; no `viewport-fit`, safe-area or `touch-action` rule | Page zoom blocked where browsers honour it; no notch handling | Restrict gestures on the map element only; pad with `env(safe-area-inset-*)` |
| B18 | High | `style.css:413` | The only media query is malformed, and its one target, `.dateTime`, is no longer in the markup | No phone layout. The broken rule itself has no visible effect | Delete it; add real breakpoints |
| B19 | High | `style.css:471` | Mouse-sized controls: buttons 27 px, close 20 px, checkboxes 12 px | Mis-taps. WCAG 2.2 AA asks for 24 px, Apple for 44 pt | 44 px under `pointer: coarse` |
| B20 | Medium | `early.js:931` | User-agent sniffing with no iPad entry | Some tablets get the desktop hit radius and hover card | Decide by `pointer`, `hover` and width |
| B21 | High | `index.html:818` | Buttons, checkboxes and close boxes are `div`s with no role, name or focus | Unusable by keyboard or screen reader | Real `<button>` and `<input>` elements |
| B22 | Medium | `style.css:219` | Focus outlines removed | Keyboard users lose their place | One `:focus-visible` rule |
| B23 | Medium | `script.js:5569` | `splice` has no delete count, so clearing one text filter also drops every filter added after it. Reproduced: with callsign and type set, clearing callsign shows all aircraft while the type box still reads `B738` | The table shows aircraft the filters say are hidden | `splice(list_index, 1)`, or one filter state object |

### Already good, and must not regress

- Timers and history respect Page Visibility (`script.js:8613`).
- Cell writes are compared before writing (`script.js:4471`).
- Globe mode loads only tiles in view and limits parallel requests (`script.js:769`).
- Refresh slows down when the user is idle (`script.js:6769`).
- Gaps in reception are drawn as estimated segments (`planeObject.js:535`).
- There is no build step and no runtime beyond a static file server.

## 4. State matrix

"Try it" names the control in the mockups' Preview & Test Bar, or the URL parameter, that shows the state.

| State | Today | Required behaviour | Try it |
|---|---|---|---|
| Empty sky | Blank map, table headers only | `NO AIRCRAFT` with the reason: quiet feed, all filtered out (offers Reset filters) or isolated (offers Exit) | Empty Sky |
| Local Feeder with rings | Black rings, unlabelled terrain outline | Rings, terrain altitudes and actual range in basemap ink, each labelled | Local Feeder |
| Global Aggregator | 80-row table cap; no sign of loading areas | Virtual table; `AREAS n/m` loading count; receiver count and `rId` in the Inspector | Global Aggregator |
| Single selection | 200 px panel, or a 290 px strip on phones | Primary readout first, EHS on request; the aircraft stays in the uncovered part of the map | Tap an aircraft |
| Multi-selection (`M`) | Trails for all, panel for one | Compare table, one column per aircraft | `M`, long-press, or shift-click |
| Isolated | Others vanish, no banner | Banner `ISOLATED n` with Exit | `I` |
| Emergency 7500 / 7600 / 7700 | Red table row; map text only in ATC style | Banner once per aircraft, ring on the map, top of triage lists, one assertive announcement | KLT482 squawks 7700 |
| `?pTracks` | URL only | Layer toggle; other icons dimmed; trail count shown | Layers, or `?pTracks` |
| `?heatmap` | URL only | Layer toggle, opacity, point size, Redraw | Layers, or `?heatmap` |
| Replay | Bar with date, hour, minute | `REPLAY` banner with UTC time; live alerts muted | `Y`, or `?replay` |
| Stale (over 15 s) | Not detected (B1) | Seconds counter `FEED STALE 00:17`, icons fade, map stays usable, one polite announcement | Simulate Stale Feed |
| Disconnected (over 60 s) | Red box on the first error | Same place, `FEED OFFLINE`, Retry | Leave it stale for a minute |
| Basemap tile failure or timeout | Grey map | Embedded outlines within 2 s, `TILES OFFLINE`, Retry; aircraft unaffected | Simulate Tile Offline |
| Background-tab resume | Handled, with B4 and B5 | `CATCHING UP 90 s`, trail filled from history or broken, never a straight jump | Simulate Wake +90 s |
| Data Saver | None | No photos, weather or route lookups until asked; photo slot shows `HELD` with Load once | Data Saver |
| `?kiosk` | Scale 2 unless a stored scale wins | No chrome, larger text, status only | `?kiosk` |
| PWA standalone | `mobile-web-app-capable` metas only; no manifest | Manifest, `viewport-fit=cover`, safe-area padding | Mobile views simulate the insets |
| Phone, vertical 390x844 | Desktop layout squeezed | Bottom sheet or command bar, thumb-side controls | Mobile 390px |
| Phone, horizontal 844x390 | Button column taller than the screen (about 380 to 440 px, by calculation) | Side sheet, insets on both sides for the camera housing | Mobile Horizontal |
| Desktop 1080p | Works | Panels sized so the map keeps at least about 40% of the width | Desktop |
| Ultrawide | Sidebar percentage gets very wide | Panel widths capped | Widen the window |
