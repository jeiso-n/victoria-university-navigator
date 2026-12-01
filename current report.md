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

## 2. Unified Blue Header, Theme Toggle Fit, Scrollbar Safety & Map Unification (Latest Milestone)

### 2.1 Header, Theme Colour & Viewport Overflow Corrections (`m1.png` Root-Cause Fixes)
1. **Removed Unnecessary `"2D MAP"` Header Wording (`js/3d/navigation-ui.js`):**
   - Removed the redundant `"2D MAP"` pill from the site header across both desktop and mobile (since the interactive 2D map is now the default 2D experience everywhere on the site).
   - Preserved full desktop 3D access via a sleek frosted **`3D View`** button (`#btn-mode-3d`) in the desktop header (returning to 2D via `#vu3d-back-2d` inside the 3D overlay), and kept `#btn-mode-3d` hidden on mobile so the mobile header cleanly prioritizes **VU Brand**, **Sun/Moon Theme Toggle**, and **Hamburger Menu (`☰`)**.
2. **Consistent Victoria University Blue Header in BOTH Light & Dark Modes (`css/style.css`):**
   - Unified `<header>` and `.nav-drawer-header` across **both Light and Dark modes** using the existing mobile drawer's Victoria University Blue palette (`--vu-header-blue: #0284c7`, `--vu-header-gradient: linear-gradient(135deg, #0369a1 0%, #0284c7 100%)`, `--vu-header-border: rgba(125, 211, 252, 0.36)`).
   - Styled the brand logo with a crisp white crest badge, white brand & nav typography, high-contrast active white pill (`#ffffff` / `#0369a1`), frosted translucent header search input (`#ffffff` on focus), frosted `3D View` pill, and crisp circular Sun/Moon toggle that remains unmistakable against the blue header in both themes while all page content continues to respect Light and Charcoal Dark themes.
3. **Eliminated `1365×768` (`m1.png`) Header Overflow, Theme Toggle Clipping & Scrollbar Overlap (`css/style.css`):**
   - **Root Cause Fixed:** At `1365×768`, the old `@media (max-width: 1360px)` breakpoint missed by 5px while fixed-width search + `[2D MAP | 3D MAP]` pushed `#vu-theme-toggle` past `clientWidth` underneath the Windows scrollbar.
   - **Permanent Fix:** Added `scrollbar-gutter: stable` on `html`, eliminated `100vw` width usage on fixed overlays (`.vu-mobile-2d-overlay` now uses `width: 100%`), made `.header-search-wrapper` flex gracefully (`flex: 0 1 205px; min-width: 135px`) with right-aligned `.search-results`, and calibrated clean responsive breakpoints (`<= 1400px`, `<= 1160px`, compact header `<= 1040px` / landscape phones).

### 2.2 Icon-Based Sun/Moon Theme Toggle (`js/2d/map-legend.js`, `js/3d/navigation-ui.js`, `js/2d/mobile-navigator.js`, `css/style.css`)
- Replaced all text-based `Light`/`Dark` buttons (`#vu-theme-toggle` header, `#vu3d-theme-toggle` Desktop 3D overlay, `#vu2d-theme-toggle` Mobile 2D overlay) with a consistent circular **Lucide SVG Sun/Moon icon toggle** (zero visible text words, zero emojis).
- **Behavior:** Light theme active → **Sun icon** (`data-theme-icon="sun"`, `aria-pressed="false"`); Dark theme active → **Moon icon** (`data-theme-icon="moon"`, `aria-pressed="true"`), with smooth animated crossfade/rotation (respecting `prefers-reduced-motion`), accessible `aria-label` + `title` tooltips, keyboard `:focus-visible` ring, `prefers-color-scheme` auto-detection, live OS theme listening, and `localStorage` (`vu_theme_v1`) persistence without disrupting active navigation.

### 2.2 Static Map Elimination Audit & Unified Interactive 2D Map (`js/2d/embedded-map-widget.js`)
- **Full Repository Audit Completed:**
  - Found `11` legacy `<object type="image/svg+xml" data="./...svg">` static floor embeds + outdated 3-dot `.map-legend` blocks across `floors/floor-b2.html`, `floor-b1.html`, `floor-g.html`, `floor-1.html`–`floor-3.html`, and `floor-5.html`–`floor-9.html`.
  - Found `1` static-only `.map-coming-soon` placeholder on `floors/floor-4.html`.
  - Confirmed zero static `<img>` floor map embeds (all `<img>` tags are real room photos in `images/*.jpeg` and the VU logo).
- **Unified Replacement (`EmbeddedInteractiveMap`):**
  - Replaced all 11 static `<object>` embeds and upgraded `floors/floor-4.html` so every floor page auto-loads its exact **Interactive 2D SVG Map** (`B2` through `Floor 9`, including Floor 4's interactive under-renovation shell) immediately on page load with zoom/pan/pinch, room selection, search, A* routing, Follow Navigation, and full-screen expansion.
  - Added the unified **Interactive 2D Campus Map** workspace (`#home-interactive-map-host` / `#floors-interactive-map-host`, pre-loaded to Ground Floor with 12-level floor tabs) to `index.html` and `floors/index.html` so Desktop 2D mode always displays a full interactive 2D map alongside preserved Three.js 3D switching.
  - Mobile remains strictly **2D-only** (`0` Three.js downloads or WebGL initialization).
- **Source Geometry Preserved:** All `11` original `.svg` floor-plan files in `floors/` (`basement-2.svg`, `basement-1.svg`, `ground-floor.svg`, `floor-1-map.svg`–`floor-9-map.svg`) remain untouched for `scripts/extract_svg_data.py` and `js/data/svg-geometry-cache.js`.

### 2.3 Complete, Accurately Audited Map Legend / Map Key (`js/2d/map-legend.js`, `css/style.css`)
- Audited directly against `CATEGORY_STYLE` and SVG rendering layers in `js/2d/svg-map-engine.js`, grouping `23` accurately matched visual symbols across 3 sections (using both icons/labels and Light/Dark swatches so color is never the sole communicator):
  1. **Navigation & Route Indicators (6):** Selected Room, Destination Pin, Starting Point (`S`), Route Line & Cyan Directional Arrows, Active Follow Step, Floor Transition Badge (`Lift ↑` / `Stairs ↑`).
  2. **Building Access, Vertical Core & Status (8):** Elevators (`LIFTS`), Staircase Up (`UP ↑`), Staircase Down (`↓ DN`), Restrooms (`WC`), Main Entrance (`▲ IN`), Building Exit (`▼ EXIT`), Doorway & Entry Point, Under Renovation (`WORK` dashed amber zone for Floor 4).
  3. **Room Colors — Category-Coded by Space Type (9):** Offices & Administration, Study Rooms & Library, Laboratories & Computing, Boardrooms & Meetings, Medical & Pharmacy, Cafeteria & Dining, Studios & Creative, Campus Services, Utility & Storage.
- **Desktop:** Collapsible side-by-side `.vu-emap-legend-panel` docked cleanly next to the interactive 2D map (never obscuring rooms) + clickable `Map Key` trigger in the 3D overlay toolbar.
- **Mobile:** Accessible **Map Key** button (`#vu2d-legend-btn` / `.vu-legend-trigger-btn`) opening a scrollable Light/Dark bottom sheet (`#vu-legend-modal`, `role="dialog"`, Escape & `×` close) that remains accessible during active **Follow Navigation** without ever resetting floors, clearing routes, or interrupting guidance.

---

## 3. Previous Milestone Highlights (Professional UI/UX Redesign, Charcoal Dark Mode & Credits)

- **Screenshot Audit Fixes (`a1.png`–`a4.png`):** Fixed SVG room focus oval (`outline: none`, no user-space `drop-shadow`), dynamic SVG label sizing, unobstructed map stage, compact 3-zone homepage floor directory with inline `#homeMobileSearch`, restored missing `</nav>` across all 13 `floors/*.html` pages, and zero-overflow header across `320px`–`1920px`.
- **Complete Charcoal Elevation Dark Mode:** `#0D1117` base canvas & 3D scene/fog (`0x0d1117`), `#161B22` surface, `#1E2530` elevated controls, `#283241` hover, `rgba(240, 246, 252, 0.12)` borders, `#F0F6FC`/`#B1BAC4`/`#8B949E` WCAG AA/AAA text.
- **Developer Attribution:** **Designed & Developed by Joel Muganzi Jeison** linking to `https://jeiso-n.github.io/joel-muganzi-portfolio/` (`target="_blank" rel="noopener noreferrer"`) across all 18 HTML pages and the Mobile 2D Navigator bottom sheet.

---

## 4. Verification Results (Run After Final Edit)

### 4.1 Node Architecture, Audit, Search, Cafeteria, Restroom, Entrance/Exit & Wall-Collision Suite (`node tests/verify-navigator.mjs`)
- **Result:** `19 passed`, `0 failed` (exit code `0`)
  - All 12 levels, 11 SVG geometry caches, `138` mapped rooms/facilities, Ground Floor `Main Entrance` (between Marketing Office and Pharmacy) & `Exit`, Floor 9 L-shaped `Cafeteria` & doorway `(-10.0, -21.53)`, `8` SVG-verified restrooms, dual elevators, directional staircases (`Right = UP`, `Left = DOWN`), zero distance suffixes, **0 wall crossings**, and 100% reachability verified.

### 4.2 Expanded Multi-Viewport Headless Chrome E2E Suite (`node tests/verify-browser-e2e.mjs`)
- **Result:** `11 passed`, `0 failed` (exit code `0`) in headless Chromium:
  - **Sun/Moon Icon Theme Toggle:** Verified zero text inside `#vu-theme-toggle`, `#vu3d-theme-toggle`, and `#vu2d-theme-toggle`; Sun icon active in Light mode, Moon icon active in Dark mode; automatic `prefers-color-scheme: dark` detection, live OS switching, and `localStorage` persistence.
  - **Unified Interactive 2D Maps & Zero Static Embeds:** Verified `0` `<object type="image/svg+xml">` embeds across `index.html`, `floors/floor-b2.html`, `floor-g.html`, `floor-4.html`, `floor-5.html`, and `floor-9.html`; verified each floor auto-loads its exact interactive `.vu2d-svg` with idle hidden states cleanly collapsed (`pinnedHiddenWhenIdle && destHiddenWhenIdle`).
  - **Map Legend / Map Key Verification:** Verified Desktop side-by-side `.vu-emap-legend-panel` (`legendRect.left >= stageRect.right - 2`) with all `23` audited visual entries; verified Mobile **Map Key** bottom sheet (`#vu-legend-modal`) opens and closes cleanly **during active Follow Navigation** (Ground Floor → Floor 9 Cafeteria) without changing floor, step, room, or route.
  - **Full Responsive Viewport Matrix (`320×568`, `360×800`, `375×812`, `390×844`, `430×932`, `768×1024`, `844×390` landscape, `1280×800`, `1365×768`, `1920×1080`):**
    - Verified `scrollbar-gutter: stable` on `html`, zero horizontal overflow (`scrollWidth <= clientWidth + 1`), zero header item overlap (`hasOverlap === false`), zero `"2D MAP"` wording in `<header>`, identical VU Blue header & drawer header (`rgb(2, 132, 199)`) in both Light and Dark modes, and `#vu-theme-toggle` fully inside `clientWidth` (never under scrollbar) across all 10 viewports.
    - Verified mobile drawer opens/closes cleanly, zero Three.js downloads on mobile, and full desktop Three.js 3D + WebGL fallback intact.
    - Visually inspected captured Light & Dark screenshots (`fix_home_desktop_1365_light.png`, `fix_home_desktop_1365_dark.png`, `fix_home_desktop_1280_dark.png`, `fix_home_390_light.png`, `fix_home_390_dark.png`, `fix_home_320_light.png`, `fix_home_320_dark.png`, `fix_mobile_drawer_390_dark.png`, plus interactive map & legend captures).

### 4.3 Redesign Documentation Report
- Updated structured Word report: [`VICTORIA-UNIVERSITY-NAVIGATOR-UI-UX-REDESIGN-REPORT.docx`](VICTORIA-UNIVERSITY-NAVIGATOR-UI-UX-REDESIGN-REPORT.docx) (excluded from GitHub Pages static publishing by `.github/workflows/deploy-pages.yml`).

---

## 4. Known Limitations & Next Steps

1. **Physical Campus Walkthrough Recommended:** Confirm physical doors and signage for `room-210` (`requires-physical-verification`), the `10` estimated rooms lacking room-number labels in source SVGs, and on-site Floor 4 once renovation finishes and a Floor 4 SVG is authored.
2. **Deployment:** Branch `main` and `feat/3d-indoor-navigator` synchronized and pushed to `origin` (`https://github.com/jeiso-n/victoria-university-navigator.git`) and verified on GitHub Pages (`https://jeiso-n.github.io/victoria-university-navigator/`).
