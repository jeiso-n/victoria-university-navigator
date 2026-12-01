# Victoria University 2D + 3D Indoor Navigator — Current Report

- **Repository:** `d:\Projects\victoria-university-navigator` (Remote: `https://github.com/jeiso-n/victoria-university-navigator.git`)
- **Active Branch:** `main` (synchronized with `feat/3d-indoor-navigator`)
- **Last Updated:** 2026-12-01
- **Objective:** Deliver a production-ready, dual-experience indoor campus navigation application for **Victoria University, Market Plaza Tower** (Kampala, Uganda) across all 12 levels (`Basement 2` through `Floor 9`):
  - **Desktop:** Unified 2D SVG + Three.js 3D interactive multistorey navigator with 2D/3D switching.
  - **Mobile:** Dedicated, mobile-first **Interactive 2D SVG Navigator** (zero Three.js download or initialization on mobile) reusing the exact same room database, navigation graph, and multi-floor A* pathfinder.

---

## 1. Repository & Architectural Audit

### 1.1 Available Floor Plans & Coordinate Normalization
All 11 SVG floor plans in `floors/` were parsed with nested SVG affine transformations (`matrix(...)` / `translate(...)`) by `scripts/extract_svg_data.py` and normalized into a shared world coordinate system (`X ∈ [-16, +16]` m, `Z ∈ [-27, +27]` m, `32m × 54m`, `4.2m` floor-to-floor height), powering both the Desktop 3D building and the Mobile Interactive 2D SVG map engine:

| Floor | Display Label | HTML Page | SVG Floor Plan | Walls (Clean) | Doors (`#06c`) | Elevator & Stair Core | Notes |
|---|---|---|---|---:|---:|---|---|
| **B2** | Basement 2 | `floors/floor-b2.html` | `floors/basement-2.svg` | 28 | 13 | Dual Purple Elevators + Right UP Staircase | B201–B205, Mechanical lab, Music room, Changing room; B206/B210 estimated |
| **B1** | Basement 1 | `floors/floor-b1.html` | `floors/basement-1.svg` | 20 | 13 | Dual Purple Elevators + Right UP / Left DOWN Stairs | B101, B103–B107, B110–B112, `B118` (SVG typo for B108); B102/B109 estimated |
| **G** | Ground Floor | `floors/floor-g.html` | `floors/ground-floor.svg` | 20 | 10 | Dual Purple Elevators + Right UP / Left DOWN Stairs | `Main Entrance` between Marketing Office & Ground Floor Pharmacy (`[-10, 22, -6, 27]`, door `[-8, 24.5]`), South-East `Exit` (`[3.5, 22, 8.5, 27]`, door `[6, 24.5]`), Reception (`[-1.8, -18.5, 3.6, -11.0]`), G01–G06, Pharmacy, Stationery, Restrooms |
| **1** | Floor 1 | `floors/floor-1.html` | `floors/floor-1-map.svg` | 35 | 32 | Dual Purple Elevators + Right UP / Left DOWN Stairs | 101–127 (incl. 126), Boardrooms 1–3 (`B.Room1`, `B.r2`, `B.r3`), Restrooms |
| **2** | Floor 2 | `floors/floor-2.html` | `floors/floor-2-map.svg` | 39 | 16 | Dual Purple Elevators + Right UP / Left DOWN Stairs | Cosmetics lab (201), ICT Lab 1 & 2, H.O.D Sci & Tech, 203–208, 210, Restrooms |
| **3** | Floor 3 | `floors/floor-3.html` | `floors/floor-3-map.svg` | 19 | 16 | Dual Purple Elevators + Right UP / Left DOWN Stairs | 301–308, Art Room, Anatomy Lab, Skills Lab, Nutrition Lab |
| **4** | Floor 4 | `floors/floor-4.html` | *None* | 4 | 0 | Dual Purple Elevators + Right UP / Left DOWN Stairs | Department of Pharmacy under active renovation (rendered as explicit construction shell) |
| **5** | Floor 5 | `floors/floor-5.html` | `floors/floor-5-map.svg` | 29 | 10 | Dual Purple Elevators + Right UP / Left DOWN Stairs | Science Room 1 (501), Science Room 2 (502), Engineering & Graphics (503), Restrooms |
| **6** | Floor 6 | `floors/floor-6.html` | `floors/floor-6-map.svg` | 29 | 15 | Dual Purple Elevators + Right UP / Left DOWN Stairs | 6-01..6-06, Guild Office, Computer Lab 1, Server Room, Dean Institute, Exec. Assistant, Restrooms |
| **7** | Floor 7 | `floors/floor-7.html` | `floors/floor-7-map.svg` | 43 | 14 | Dual Purple Elevators + Right UP / Left DOWN Stairs | 7-01, Multi studio, Moot Court, 7-04, 7-08, Law Boardroom, Dean/Assoc Dean/Registrar, Restrooms |
| **8** | Floor 8 | `floors/floor-8.html` | `floors/floor-8-map.svg` | 55 | 16 | Dual Purple Elevators + Right UP / Left DOWN Stairs | 8-01..8-08, 8-10, Vice Chancellor Coordination, Quality Assurance, Restrooms |
| **9** | Floor 9 | `floors/floor-9.html` | `floors/floor-9-map.svg` | 25 | 11 | Dual Purple Elevators + Left DOWN Staircase | L-shaped Cafeteria (901: `[-16, -27, -10, -9.72]` + `[-16, -9.72, 5.88, -1.08]`, door `[-10, -21.53]`), Library (902), Computer Lab 2 (903), Silent Rooms 1–2, Law Society, Restrooms |

### 1.2 Room & Facility Verification Summary (`AUDIT_SUMMARY`)
- **Completed floors:** `12` (`Basement 2` through `Floor 9`)
- **Floors with SVG plans:** `11` (`B2`–`3`, `5`–`9`)
- **Total rooms/facilities mapped:** `138` (including `Main Entrance`, `Exit`, and `8` SVG-verified `Restroom` facilities across `G`, `1`, `2`, `5`, `6`, `7`, `8`, `9`)
- **Rooms/facilities with SVG-verified positions (`verified-svg`):** `126`
- **Rooms estimated from written directions (`estimated-from-directions`):** `10`
- **Rooms requiring physical verification (`requires-physical-verification`):** `1` (`room-210`)
- **Rooms under renovation (`under-construction`):** `1` (`floor-4-pharmacy`)

---

## 2. Professional UI/UX Redesign, Complete Dark Mode & Mobile Polish (Latest Milestone)

### 2.1 Screenshot Audit & Root-Cause Fixes (`a1.png`–`a4.png`)
1. **Mobile Interactive 2D Map (`a1.png`):**
   - **Giant Black Oval Focus Outline Fixed:** Removed browser default `:focus` outlines on `<g class="vu2d-room" tabindex="0">` (`outline: none !important; -webkit-tap-highlight-color: transparent;`) and replaced SVG user-space `filter: drop-shadow(...)` with clean SVG stroke highlighting (`#ff671f` / `#fb923c`, `0.52` units) plus warm tinted fills (`#ffedd5` light / `#3d2415` dark).
   - **Dynamic SVG Room Label Fitting (`js/2d/svg-map-engine.js`):** Computed primary and secondary `<text>` font sizes dynamically from room bounding box width and string length so labels (`Reception`, `G03 Marketing Office`, `G06 VU Law Clinic`, `Cafeteria`, etc.) remain legible inside their boundaries without border collisions.
   - **Unobstructed Map Stage & Safe-Area Sheet (`css/style.css`, `js/2d/mobile-navigator.js`):** Removed the redundant floating top-left `.vu2d-floor-banner` that overlapped `G02 Student Support`, repositioned `.vu2d-chip-dot` cleanly to the corner of active floor chips, and added `env(safe-area-inset-bottom)` padding to `.vu2d-bottom-sheet`.
2. **Mobile Homepage & Architectural Floor Directory (`a2.png`, `a3.png`):**
   - Replaced the busy photo-backed 3-column card wall in `index.html` with a crisp elevated architectural directory card featuring:
     - **Inline Mobile Quick Search Bar (`#homeMobileSearch`):** Bound directly to `ROOM_DB` (`js/script.js`) so mobile users can immediately search and launch directly into a room inside the Interactive 2D Navigator.
     - **Structured 3-Zone Floor Selector:** Featured full-width **Ground Level** card (`#btn-g`), compact 2-column **Basements** row (`#btn-b1`, `#btn-b2`), and a balanced **Upper Floors (1–9)** grid (`3×3` on phones, `5`-col on tablet, `9`-col single architectural row on desktop).
     - **Refined Building Info Grid:** Replaced awkward flex `<p>` rows with `.building-info-item` icon badges + clean wrapped text blocks.
3. **Mobile Header & Floor Map Pages (`a4.png`):**
   - **Zero Header Overflow Across All Viewports (`320px`–`1920px`):** Made `.header-brand` shrinkable with clean ellipsis truncation, hid `.brand-subtitle` below `400px`, unified the compact header breakpoint to `@media (max-width: 980px), (max-height: 500px) and (max-width: 960px)` (fixing `844×390` landscape clipping), and tightened desktop `<= 1360px` nav spacing so all 5 nav links, search bar, 2D/3D toggle, and Dark/Light button sit on a single crisp row at `1280px`.
   - **Fixed Missing `</nav>` Tag Across All 13 `floors/*.html` Pages:** Visual inspection revealed that `<button class="nav-hamburger">` was nested inside `<nav class="site-nav">` on all 13 floor pages, hiding the mobile menu drawer trigger. Closing `</nav>` restored the mobile hamburger menu across every floor page.
   - **Segmented 3-Button Floor Toggle:** Upgraded `.floor-plan-toggle` on mobile to a full-width equal 3-column grid (`Map View | Room List | Interactive Map`) with `>= 44px` touch height and clean single-row labels.

### 2.2 Complete Website Dark-Mode Design System (Charcoal Elevation Palette)
- Designed and applied a cohesive Apple HIG / Material Design 3 inspired Charcoal Elevation Dark Mode across every page, card, dropdown, modal, SVG map, bottom sheet, and Three.js 3D viewport (`css/style.css`, `js/2d/svg-map-engine.js`, `js/3d/scene-manager.js`, `js/3d/floor-generator.js`):
  - **Base Canvas:** `#0D1117` (including Three.js `0x0d1117` scene background/fog)
  - **Primary Surface:** `#161B22` (cards, header, bottom sheets, sidebar)
  - **Elevated Controls:** `#1E2530` (inputs, dropdowns, floor tiles, pills)
  - **Interactive Hover:** `#283241`
  - **Borders:** `rgba(240, 246, 252, 0.12)` (subtle) / `rgba(240, 246, 252, 0.22)` (strong)
  - **Typography:** `#F0F6FC` (primary), `#B1BAC4` (secondary), `#8B949E` (muted)
  - **Accents:** `#38BDF8` (sky primary), `#0284C7` (active button fills with white text), `#FB923C` (destination pin), `#34D399` (entrance), `#A78BFA` (elevators), `#FB7185` (exit/destructive).
- **System Preference & State-Preserving Theme Toggle (`js/3d/navigation-ui.js`):** Automatically honors `prefers-color-scheme: dark` when no explicit `vu_theme_v1` preference is saved, reacts live to OS theme changes, persists manual toggles in `localStorage`, and switches theme instantaneously without resetting active floor, search, room selection, or active route.

### 2.3 Developer Credits & Portfolio Integration
- Added understated, accessible attribution — **Designed & Developed by Joel Muganzi Jeison** linking to `https://jeiso-n.github.io/joel-muganzi-portfolio/` (`target="_blank" rel="noopener noreferrer"`) — consistently across all **18 HTML pages** (`.footer-bottom` and `.nav-drawer-footer`) and the Mobile 2D Navigator bottom sheet (`.vu2d-sheet-credit`), while preserving official Victoria University branding.

### 2.4 Core Mobile-First Interactive 2D Navigation Architecture (Preserved & Enhanced)
- Mobile remains strictly **2D-only** (`0` Three.js downloads or WebGL initialization); desktop 2D + 3D switching and all Three.js 3D features remain 100% functional.
- All verified SVG geometry, room coordinates, doorway positions, dual elevators, directional stairs, Ground Floor Entrance/Exit, Cafeteria L-shape, and A* pathfinding logic remain completely untouched.

---

## 3. Verification Results (Run After Final Edit)

### 3.1 Node Architecture, Audit, Search, Cafeteria, Restroom, Entrance/Exit & Wall-Collision Suite (`node tests/verify-navigator.mjs`)
- **Result:** `19 passed`, `0 failed` (exit code `0`)
  - All 12 levels, 11 SVG geometry caches, `138` mapped rooms/facilities, Ground Floor `Main Entrance` (between Marketing Office and Pharmacy) & `Exit`, Floor 9 L-shaped `Cafeteria` & doorway `(-10.0, -21.53)`, `8` SVG-verified restrooms, dual elevators, directional staircases (`Right = UP`, `Left = DOWN`), zero distance suffixes, **0 wall crossings**, and 100% reachability verified.

### 3.2 Expanded Multi-Viewport Headless Chrome E2E Suite (`node tests/verify-browser-e2e.mjs`)
- **Result:** `10 passed`, `0 failed` (exit code `0`) in headless Chromium:
  - **System Dark Mode Auto-Detection:** Verified automatic Dark Mode activation when `prefers-color-scheme: dark` is emulated and live switch back to Light Mode when OS theme changes without explicit override.
  - **Desktop (`1280×800` & `1920×1080`):** Single-row desktop header (`themeRightFits === true`), 2D/3D toggle, WebGL 3D building (`12` floors, `138` rooms), view modes (`Isolate Floor`, `Exploded`, `Full Building`, `Map View`, `Reset View`), `Cutaway` & `Vertical Travel` removal, Cafeteria L-bounds/doorway pin, destination cancellation, Charcoal Dark Mode (`0x0d1117`), and WebGL-disabled fallback all passed with zero regressions.
  - **Full Responsive Viewport Matrix (`320×568`, `360×800`, `375×812`, `390×844`, `430×932`, `768×1024`, `844×390` landscape, `1280×800`, `1920×1080`):**
    - Verified **0 requests** to `three.module.js` / `scene-manager.js` and `sceneManager === null` on mobile.
    - Verified **zero horizontal overflow** (`scrollWidth <= innerWidth + 1`) and `headerRightFits && themeRightFits` across all 9 tested viewports on `index.html` and `floors/floor-b2.html`.
    - Verified mobile homepage inline search (`#homeMobileSearch`), `outline: none` / `filter: none` on selected SVG rooms (no black oval), theme toggle preserving active room & floor, `>= 44px` floor toggle buttons, and exact developer credit text + `https://jeiso-n.github.io/joel-muganzi-portfolio/` link with `target="_blank" rel="noopener noreferrer"`.
    - Visually inspected captured Light & Dark screenshots across `320×568`, `360×800`, `390×844`, `844×390`, and `1280×800`.

### 3.3 Redesign Documentation Report
- Generated structured professional redesign report: [`VICTORIA-UNIVERSITY-NAVIGATOR-UI-UX-REDESIGN-REPORT.docx`](VICTORIA-UNIVERSITY-NAVIGATOR-UI-UX-REDESIGN-REPORT.docx) (excluded from GitHub Pages static publishing by `.github/workflows/deploy-pages.yml`).

---

## 4. Known Limitations & Next Steps

1. **Physical Campus Walkthrough Recommended:** Confirm physical doors and signage for `room-210` (`requires-physical-verification`), the `10` estimated rooms lacking room-number labels in source SVGs, and on-site Floor 4 once renovation finishes and a Floor 4 SVG is authored.
2. **Deployment:** Branch `main` and `feat/3d-indoor-navigator` synchronized and pushed to `origin` (`https://github.com/jeiso-n/victoria-university-navigator.git`) and verified on GitHub Pages (`https://jeiso-n.github.io/victoria-university-navigator/`).
