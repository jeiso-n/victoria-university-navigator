// Interactive 2D SVG Map Engine for Victoria University Navigator
// Renders normalized architectural floor plans from SVG_GEOMETRY_CACHE & ENHANCED_ROOM_DB
// inside a unified SVG coordinate system (X in [-16, +16], Z in [-27, +27]) with:
// - Pinch-to-zoom, drag-to-pan, double-tap zoom, mouse-wheel zoom, and reset-to-floor view
// - Tappable rooms & facilities with highlights and zoom-responsive typography
// - Zero-drift SVG route overlay (corridor path, animated directional arrows, active step highlight,
//   start marker, destination entrance ring, destination pin, and floor-transition badges)
// - Full Light & Dark theme support and zero Three.js dependency.

import {
  BUILDING_WIDTH,
  BUILDING_DEPTH,
  FLOOR_DEFINITIONS,
  FLOOR_MAP,
  ENHANCED_ROOM_DB,
  formatFloorLabel,
} from '../data/building-data.js';
import { SVG_GEOMETRY_CACHE } from '../data/svg-geometry-cache.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// World bounds with comfortable margin for exterior badges & entrance/exit portals
const VB_X = -19.5;
const VB_Y = -30.5;
const VB_W = 39.0;
const VB_H = 62.5;

const MIN_SCALE = 0.85;
const MAX_SCALE = 4.6;

const CATEGORY_STYLE = {
  office:   { light: '#dbeafe', lightStroke: '#1b365d', dark: '#1a2d47', darkStroke: '#60a5fa' },
  lab:      { light: '#d1fae5', lightStroke: '#059669', dark: '#14382c', darkStroke: '#34d399' },
  study:    { light: '#fef3c7', lightStroke: '#d97706', dark: '#3b2812', darkStroke: '#fbbf24' },
  meeting:  { light: '#e0f2fe', lightStroke: '#0284c7', dark: '#13314a', darkStroke: '#38bdf8' },
  medical:  { light: '#fee2e2', lightStroke: '#dc2626', dark: '#421922', darkStroke: '#f87171' },
  social:   { light: '#cffafe', lightStroke: '#0891b2', dark: '#153642', darkStroke: '#22d3ee' },
  studio:   { light: '#ede9fe', lightStroke: '#7c3aed', dark: '#2a1e4d', darkStroke: '#a78bfa' },
  utility:  { light: '#e2e8f0', lightStroke: '#64748b', dark: '#232c3a', darkStroke: '#94a3b8' },
  facility: { light: '#ccfbf1', lightStroke: '#0d9488', dark: '#143736', darkStroke: '#2dd4bf' },
  restroom: { light: '#bbf7d0', lightStroke: '#15803d', dark: '#173d28', darkStroke: '#4ade80' },
  exit:     { light: '#ffe4e6', lightStroke: '#e11d48', dark: '#441726', darkStroke: '#fb7185' },
};

function el(tag, attrs = {}, textContent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (textContent !== null) node.textContent = textContent;
  return node;
}

function splitWallAtDoors(wall, doors) {
  const [x1, z1, x2, z2] = wall;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return [];

  const isHorizontal = Math.abs(dx) >= Math.abs(dz);
  const start = isHorizontal ? Math.min(x1, x2) : Math.min(z1, z2);
  const end = isHorizontal ? Math.max(x1, x2) : Math.max(z1, z2);
  const fixedCoord = isHorizontal ? (z1 + z2) / 2 : (x1 + x2) / 2;

  const intervals = [];
  for (const d of doors) {
    if (isHorizontal && d.orient === 'H' && Math.abs(d.cz - fixedCoord) < 0.65) {
      const half = Math.max(d.width, 1.5) / 2;
      if (d.cx + half > start && d.cx - half < end) {
        intervals.push([Math.max(start, d.cx - half), Math.min(end, d.cx + half)]);
      }
    } else if (!isHorizontal && d.orient === 'V' && Math.abs(d.cx - fixedCoord) < 0.65) {
      const half = Math.max(d.width, 1.5) / 2;
      if (d.cz + half > start && d.cz - half < end) {
        intervals.push([Math.max(start, d.cz - half), Math.min(end, d.cz + half)]);
      }
    }
  }

  if (!intervals.length) return [wall];

  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const iv of intervals) {
    if (!merged.length || iv[0] > merged[merged.length - 1][1]) {
      merged.push(iv);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
  }

  const segments = [];
  let cursor = start;
  for (const [gStart, gEnd] of merged) {
    if (gStart - cursor > 0.22) {
      segments.push(
        isHorizontal
          ? [cursor, fixedCoord, gStart, fixedCoord]
          : [fixedCoord, cursor, fixedCoord, gStart]
      );
    }
    cursor = Math.max(cursor, gEnd);
  }
  if (end - cursor > 0.22) {
    segments.push(
      isHorizontal
        ? [cursor, fixedCoord, end, fixedCoord]
        : [fixedCoord, cursor, fixedCoord, end]
    );
  }
  return segments;
}

function isExteriorWall([x1, z1, x2, z2]) {
  const halfW = BUILDING_WIDTH / 2 - 0.35;
  const halfD = BUILDING_DEPTH / 2 - 0.35;
  const onWestEast = Math.abs(x1) > halfW && Math.abs(x2) > halfW && Math.sign(x1) === Math.sign(x2);
  const onNorthSouth = Math.abs(z1) > halfD && Math.abs(z2) > halfD && Math.sign(z1) === Math.sign(z2);
  return onWestEast || onNorthSouth;
}

export class InteractiveSvgMapEngine {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.onRoomTap = options.onRoomTap || (() => {});
    this.onTransformChange = options.onTransformChange || (() => {});
    this.isDark = Boolean(options.isDark);

    this.floorCode = 'G';
    this.selectedRoomId = null;
    this.currentRoute = null;
    this.activeStep = null;

    // Pan/zoom transform in SVG screen pixels relative to container center
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;

    // Active pointer tracking for touch drag & pinch-to-zoom
    this.pointers = new Map();
    this.dragStart = null;
    this.pinchStart = null;
    this.pointerMoved = false;
    this.lastTapTime = 0;
    this.lastTapPos = { x: 0, y: 0 };

    this.svg = null;
    this.worldGroup = null;
    this.floorLayer = null;
    this.roomsLayer = null;
    this.wallsLayer = null;
    this.coreLayer = null;
    this.routeLayer = null;
    this.labelsLayer = null;
    this.pinsLayer = null;

    this.boundHandlers = {};
    this.mountSvg();
    this.bindGestures();
  }

  mountSvg() {
    this.container.innerHTML = '';
    const svg = el('svg', {
      class: 'vu2d-svg',
      viewBox: `${VB_X} ${VB_Y} ${VB_W} ${VB_H}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': 'Interactive Victoria University floor plan',
    });

    // Defs: subtle corridor grid pattern & glow filter
    const defs = el('defs');
    const pattern = el('pattern', {
      id: 'vu2d-grid-pat',
      width: '2',
      height: '2',
      patternUnits: 'userSpaceOnUse',
    });
    pattern.appendChild(
      el('path', {
        d: 'M 2 0 L 0 0 0 2',
        fill: 'none',
        class: 'vu2d-grid-line',
        'stroke-width': '0.07',
      })
    );
    defs.appendChild(pattern);
    svg.appendChild(defs);

    const worldGroup = el('g', { id: 'vu2d-map-world', class: 'vu2d-map-world' });
    this.floorLayer = el('g', { class: 'vu2d-layer-floor' });
    this.roomsLayer = el('g', { class: 'vu2d-layer-rooms' });
    this.wallsLayer = el('g', { class: 'vu2d-layer-walls' });
    this.coreLayer = el('g', { class: 'vu2d-layer-core' });
    this.routeLayer = el('g', { class: 'vu2d-layer-route' });
    this.labelsLayer = el('g', { class: 'vu2d-layer-labels' });
    this.pinsLayer = el('g', { class: 'vu2d-layer-pins' });

    worldGroup.append(
      this.floorLayer,
      this.roomsLayer,
      this.wallsLayer,
      this.coreLayer,
      this.routeLayer,
      this.labelsLayer,
      this.pinsLayer
    );
    svg.appendChild(worldGroup);
    this.container.appendChild(svg);

    this.svg = svg;
    this.worldGroup = worldGroup;
    this.applyTransform();
  }

  setTheme(isDark) {
    this.isDark = Boolean(isDark);
    this.renderFloor(this.floorCode);
  }

  getFloorGeometry(floorCode) {
    const cached = SVG_GEOMETRY_CACHE[floorCode];
    if (cached) return cached;
    const def = FLOOR_MAP[floorCode] || FLOOR_DEFINITIONS[2];
    return {
      code: def.code,
      name: def.name,
      levelIndex: def.levelIndex,
      isUnderConstruction: !def.hasSvg,
      walls: [
        [-16, -27, 16, -27],
        [16, -27, 16, 27],
        [-16, 27, 16, 27],
        [-16, -27, -16, 27],
      ],
      doors: [],
      elevator: [-4.0, -25.0, 4.0, -21.0],
      toilets: [],
      roomPolygons: [],
      labels: [],
    };
  }

  renderFloor(floorCode) {
    this.floorCode = floorCode;
    const floorDef = FLOOR_MAP[floorCode] || FLOOR_DEFINITIONS[2];
    const geom = this.getFloorGeometry(floorCode);
    const fullFloorName = formatFloorLabel(floorCode);

    if (this.svg) {
      this.svg.setAttribute('aria-label', `${fullFloorName} interactive floor plan`);
    }

    this.floorLayer.innerHTML = '';
    this.roomsLayer.innerHTML = '';
    this.wallsLayer.innerHTML = '';
    this.coreLayer.innerHTML = '';
    this.labelsLayer.innerHTML = '';

    const dark = this.isDark;

    // 1. Floor slab & architectural grid
    this.floorLayer.appendChild(
      el('rect', {
        x: -BUILDING_WIDTH / 2 - 0.35,
        y: -BUILDING_DEPTH / 2 - 0.35,
        width: BUILDING_WIDTH + 0.7,
        height: BUILDING_DEPTH + 0.7,
        rx: 0.7,
        class: 'vu2d-slab',
      })
    );
    this.floorLayer.appendChild(
      el('rect', {
        x: -BUILDING_WIDTH / 2,
        y: -BUILDING_DEPTH / 2,
        width: BUILDING_WIDTH,
        height: BUILDING_DEPTH,
        fill: 'url(#vu2d-grid-pat)',
      })
    );

    // Subtle floor title watermark at top north margin
    this.floorLayer.appendChild(
      el(
        'text',
        {
          x: 0,
          y: -28.3,
          'text-anchor': 'middle',
          class: 'vu2d-floor-title-svg',
        },
        fullFloorName.toUpperCase()
      )
    );

    // 2. Floor 4 under-construction banner shell
    if (!floorDef.hasSvg) {
      this.floorLayer.appendChild(
        el('rect', {
          x: -14,
          y: -14,
          width: 28,
          height: 34,
          rx: 1.2,
          fill: dark ? 'rgba(245, 158, 11, 0.16)' : 'rgba(245, 158, 11, 0.18)',
          stroke: '#f59e0b',
          'stroke-width': 0.35,
          'stroke-dasharray': '1.2 0.8',
        })
      );
    }

    // 3. Tappable Rooms from ENHANCED_ROOM_DB
    const floorRooms = ENHANCED_ROOM_DB.filter(rm => rm.floor === floorCode);
    for (const rm of floorRooms) {
      const isRestroom = rm.id.startsWith('restroom-');
      const isExit = rm.id === 'ground-exit';
      const isEntrance = rm.id === 'main-entrance';
      const styleKey = isRestroom ? 'restroom' : isExit ? 'exit' : rm.category;
      const palette = CATEGORY_STYLE[styleKey] || CATEGORY_STYLE.facility;
      const isSelected = rm.id === this.selectedRoomId;

      const roomGroup = el('g', {
        class: `vu2d-room${isSelected ? ' is-selected' : ''}${isRestroom ? ' is-restroom' : ''}`,
        'data-room-id': rm.id,
        role: 'button',
        tabindex: '0',
        'aria-label': `${rm.name}${rm.room && rm.room !== '—' ? ` (${rm.room})` : ''}, ${fullFloorName}`,
      });

      const boxes = Array.isArray(rm.subBounds) && rm.subBounds.length ? rm.subBounds : [rm.bounds];
      const fillCol = isSelected
        ? (dark ? '#3d2415' : '#ffedd5')
        : (dark ? palette.dark : palette.light);
      const strokeCol = isSelected
        ? (dark ? '#fb923c' : '#ff671f')
        : (dark ? palette.darkStroke : palette.lightStroke);
      for (const [rx1, rz1, rx2, rz2] of boxes) {
        const w = Math.max(1.0, rx2 - rx1 - 0.16);
        const h = Math.max(1.0, rz2 - rz1 - 0.16);
        roomGroup.appendChild(
          el('rect', {
            x: rx1 + 0.08,
            y: rz1 + 0.08,
            width: w,
            height: h,
            rx: 0.35,
            fill: fillCol,
            stroke: strokeCol,
            'stroke-width': isSelected ? 0.52 : 0.22,
            class: 'vu2d-room-shape',
          })
        );
      }

      // Doorway indicator tick on the room perimeter
      if (rm.door && !isEntrance && !isExit) {
        roomGroup.appendChild(
          el('circle', {
            cx: rm.door[0],
            cy: rm.door[1],
            r: 0.42,
            class: 'vu2d-door-dot',
          })
        );
      }

      this.roomsLayer.appendChild(roomGroup);

      // Room Labels (responsive: primary code always visible; secondary name shown on larger rooms or zoomed in)
      const [bx1, bz1, bx2, bz2] = rm.bounds;
      const bw = bx2 - bx1;
      const bh = bz2 - bz1;
      const [cx, cz] = rm.center;
      const hasShortCode = rm.room && rm.room !== '—' && rm.room.length <= 12;
      const primaryText = isRestroom
        ? 'WC'
        : isEntrance
          ? 'ENTRY'
          : isExit
            ? 'EXIT'
            : hasShortCode
              ? rm.room
              : rm.name.slice(0, 14);
      const secondaryText = isRestroom
        ? 'Restrooms'
        : isEntrance
          ? 'Main'
          : hasShortCode && rm.name !== rm.room
            ? rm.name
            : '';

      const lblGroup = el('g', {
        class: `vu2d-room-label${bw < 5.6 || bh < 4.8 ? ' is-compact' : ''}`,
        'data-room-id': rm.id,
        'pointer-events': 'none',
      });

      const usableW = Math.max(2.4, bw - 0.9);
      const primaryFit = usableW / Math.max(primaryText.length * 0.62, 1);
      const primaryFont = Number(Math.min(bw < 4.8 ? 1.0 : 1.18, Math.max(0.68, primaryFit)).toFixed(2));
      lblGroup.appendChild(
        el(
          'text',
          {
            x: cx,
            y: secondaryText ? cz - 0.28 : cz + primaryFont * 0.34,
            'text-anchor': 'middle',
            'font-size': primaryFont,
            class: `vu2d-lbl-title${isEntrance ? ' is-entrance' : ''}${isExit ? ' is-exit' : ''}${isRestroom ? ' is-restroom' : ''}`,
          },
          primaryText
        )
      );

      if (secondaryText) {
        const maxChars = Math.max(10, Math.min(18, Math.floor(usableW / 0.44)));
        const clipped = secondaryText.length > maxChars ? `${secondaryText.slice(0, maxChars - 1)}…` : secondaryText;
        const secFit = usableW / Math.max(clipped.length * 0.54, 1);
        const secFont = Number(Math.min(0.76, Math.max(0.55, secFit)).toFixed(2));
        lblGroup.appendChild(
          el(
            'text',
            {
              x: cx,
              y: cz + secFont + 0.26,
              'text-anchor': 'middle',
              'font-size': secFont,
              class: 'vu2d-lbl-sub',
            },
            clipped
          )
        );
      }
      this.labelsLayer.appendChild(lblGroup);
    }

    // 4. Walls & Doorways (matching exact 3D doorway cuts)
    const doors = [...(geom.doors || [])];
    if (floorCode === '9') {
      doors.push({ cx: 7.0, cz: 16.2, width: 2.0, orient: 'H' });
    }
    const elevBox = geom.elevator || [-4.0, -25.0, 4.0, -21.0];

    for (const wall of geom.walls || []) {
      const isExt = isExteriorWall(wall);
      const subSegs = isExt
        ? (floorCode === 'G'
            ? splitWallAtDoors(wall, [
                { cx: -8.0, cz: 27.0, width: 4.0, orient: 'H' },
                { cx: 6.0, cz: 27.0, width: 4.5, orient: 'H' },
              ])
            : [wall])
        : splitWallAtDoors(wall, doors);

      for (const [x1, z1, x2, z2] of subSegs) {
        this.wallsLayer.appendChild(
          el('line', {
            x1,
            y1: z1,
            x2,
            y2: z2,
            class: isExt ? 'vu2d-wall-ext' : 'vu2d-wall-int',
            'stroke-linecap': 'round',
          })
        );
      }
    }

    // Draw clean blue doorway openings (skipping stray SVG strokes inside the elevator core)
    for (const d of doors) {
      if (
        d.cx >= elevBox[0] - 2.2 &&
        d.cx <= elevBox[2] + 2.2 &&
        d.cz >= elevBox[1] - 2.2 &&
        d.cz <= elevBox[3] + 2.2
      ) {
        continue;
      }
      const half = Math.min(Math.max(d.width, 1.3), 2.2) / 2;
      const x1 = d.orient === 'H' ? d.cx - half : d.cx;
      const y1 = d.orient === 'H' ? d.cz : d.cz - half;
      const x2 = d.orient === 'H' ? d.cx + half : d.cx;
      const y2 = d.orient === 'H' ? d.cz : d.cz + half;
      this.wallsLayer.appendChild(
        el('line', {
          x1,
          y1,
          x2,
          y2,
          class: 'vu2d-door-opening',
          'stroke-linecap': 'round',
        })
      );
    }

    // Ground Floor Exterior Portals: Main Entrance (-8, 27) & Exit (6, 27)
    if (floorCode === 'G') {
      // Main Entrance threshold arrow & label
      this.coreLayer.appendChild(
        el('rect', {
          x: -10.1,
          y: 26.5,
          width: 4.2,
          height: 2.2,
          rx: 0.4,
          fill: '#059669',
          opacity: 0.9,
        })
      );
      this.coreLayer.appendChild(
        el('text', { x: -8.0, y: 28.0, 'text-anchor': 'middle', 'font-size': 0.95, fill: '#ffffff', 'font-weight': '800' }, '▲ IN')
      );
      // Exit threshold arrow & label
      this.coreLayer.appendChild(
        el('rect', {
          x: 3.9,
          y: 26.5,
          width: 4.2,
          height: 2.2,
          rx: 0.4,
          fill: '#e11d48',
          opacity: 0.9,
        })
      );
      this.coreLayer.appendChild(
        el('text', { x: 6.0, y: 28.0, 'text-anchor': 'middle', 'font-size': 0.95, fill: '#ffffff', 'font-weight': '800' }, '▼ EXIT')
      );
    }

    // 5. Dual-Elevator Core & Attached Directional Staircases (Right = UP, Left = DOWN)
    const [ex1, ez1, ex2, ez2] = elevBox;
    const ecx = (ex1 + ex2) / 2;
    const ecz = (ez1 + ez2) / 2;
    const coreW = 4.2;
    const coreD = 2.6;
    const stairW = 1.65;

    // Unified core platform
    this.coreLayer.appendChild(
      el('rect', {
        x: ecx - coreW / 2 - stairW,
        y: ecz - coreD / 2 - 0.25,
        width: coreW + stairW * 2,
        height: coreD + 0.5,
        rx: 0.35,
        class: 'vu2d-core-deck',
      })
    );

    // Two side-by-side purple elevators
    for (const side of [-1, 1]) {
      const ux = ecx + side * 1.02 - 0.9;
      this.coreLayer.appendChild(
        el('rect', {
          x: ux,
          y: ecz - coreD / 2,
          width: 1.8,
          height: coreD,
          rx: 0.22,
          class: 'vu2d-elevator-unit',
        })
      );
      // Center door seam
      this.coreLayer.appendChild(
        el('line', {
          x1: ux + 0.9,
          y1: ecz + coreD / 2 - 0.35,
          x2: ux + 0.9,
          y2: ecz + coreD / 2 + 0.05,
          stroke: '#ffffff',
          'stroke-width': 0.14,
        })
      );
    }
    this.coreLayer.appendChild(
      el('text', { x: ecx, y: ecz + 0.35, 'text-anchor': 'middle', 'font-size': 0.95, class: 'vu2d-core-text' }, 'LIFTS')
    );

    // Right-hand staircase (UP for B2..8)
    const hasUp = floorDef.levelIndex < 9;
    const rxStair = ecx + coreW / 2 + 0.1;
    this.coreLayer.appendChild(
      el('rect', {
        x: rxStair,
        y: ecz - coreD / 2,
        width: stairW - 0.2,
        height: coreD,
        rx: 0.2,
        class: `vu2d-stair-box${hasUp ? ' is-up' : ' is-closed'}`,
      })
    );
    for (let s = 1; s <= 4; s++) {
      const sy = ecz - coreD / 2 + (coreD * s) / 5;
      this.coreLayer.appendChild(
        el('line', { x1: rxStair + 0.15, y1: sy, x2: rxStair + stairW - 0.35, y2: sy, class: 'vu2d-stair-tread' })
      );
    }
    if (hasUp) {
      this.coreLayer.appendChild(
        el('text', { x: rxStair + (stairW - 0.2) / 2, y: ecz + coreD / 2 + 1.05, 'text-anchor': 'middle', 'font-size': 0.78, class: 'vu2d-stair-lbl-up' }, 'UP ↑')
      );
    }

    // Left-hand staircase (DOWN for B1..9)
    const hasDown = floorDef.levelIndex > -2;
    const lxStair = ecx - coreW / 2 - stairW + 0.1;
    this.coreLayer.appendChild(
      el('rect', {
        x: lxStair,
        y: ecz - coreD / 2,
        width: stairW - 0.2,
        height: coreD,
        rx: 0.2,
        class: `vu2d-stair-box${hasDown ? ' is-down' : ' is-closed'}`,
      })
    );
    for (let s = 1; s <= 4; s++) {
      const sy = ecz - coreD / 2 + (coreD * s) / 5;
      this.coreLayer.appendChild(
        el('line', { x1: lxStair + 0.15, y1: sy, x2: lxStair + stairW - 0.35, y2: sy, class: 'vu2d-stair-tread' })
      );
    }
    if (hasDown) {
      this.coreLayer.appendChild(
        el('text', { x: lxStair + (stairW - 0.2) / 2, y: ecz + coreD / 2 + 1.05, 'text-anchor': 'middle', 'font-size': 0.78, class: 'vu2d-stair-lbl-down' }, '↓ DN')
      );
    }

    // Re-render route & pins on top of the floor geometry
    this.renderRouteOverlay();
    this.updateZoomLabelClasses();
  }

  setSelectedRoom(roomId) {
    this.selectedRoomId = roomId || null;
    this.renderFloor(this.floorCode);
  }

  setRoute(route, activeStep = null) {
    this.currentRoute = route || null;
    this.activeStep = activeStep || null;
    this.renderRouteOverlay();
  }

  setActiveStep(step) {
    this.activeStep = step || null;
    this.renderRouteOverlay();
  }

  clearRouteAndSelection() {
    this.selectedRoomId = null;
    this.currentRoute = null;
    this.activeStep = null;
    this.renderFloor(this.floorCode);
  }

  renderRouteOverlay() {
    this.routeLayer.innerHTML = '';
    this.pinsLayer.innerHTML = '';

    const route = this.currentRoute;
    const curFloor = this.floorCode;

    // Render destination pin if a room is selected on the current floor (even before route starts)
    if (this.selectedRoomId) {
      const selRoom = ENHANCED_ROOM_DB.find(r => r.id === this.selectedRoomId);
      if (selRoom && selRoom.floor === curFloor) {
        const [px, pz] = selRoom.pinPos || selRoom.door || selRoom.center;
        // Entrance doorway highlight ring
        if (selRoom.door) {
          this.pinsLayer.appendChild(
            el('circle', {
              cx: selRoom.door[0],
              cy: selRoom.door[1],
              r: 1.05,
              class: 'vu2d-dest-door-ring',
            })
          );
        }
        // Teardrop destination pin anchored at exact entrance/pinPos
        const pinGroup = el('g', {
          class: 'vu2d-dest-pin',
          transform: `translate(${px}, ${pz})`,
        });
        pinGroup.appendChild(el('circle', { cx: 0, cy: 0, r: 0.7, class: 'vu2d-pin-pulse' }));
        pinGroup.appendChild(
          el('path', {
            d: 'M 0 0 C -1.2 -1.4 -1.6 -2.4 -1.6 -3.3 A 1.6 1.6 0 1 1 1.6 -3.3 C 1.6 -2.4 1.2 -1.4 0 0 Z',
            fill: '#ff671f',
            stroke: '#ffffff',
            'stroke-width': 0.25,
          })
        );
        pinGroup.appendChild(el('circle', { cx: 0, cy: -3.3, r: 0.58, fill: '#ffffff' }));
        this.pinsLayer.appendChild(pinGroup);
      }
    }

    if (!route || !route.path || route.path.length < 2) return;

    // 1. Render all route segments on the current floor
    for (let i = 0; i < route.path.length - 1; i++) {
      const a = route.path[i];
      const b = route.path[i + 1];
      if (a.floor !== curFloor || b.floor !== curFloor) continue;

      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 0.08) continue;

      // Under-glow halo
      this.routeLayer.appendChild(
        el('line', {
          x1: a.x,
          y1: a.z,
          x2: b.x,
          y2: b.z,
          class: 'vu2d-route-glow',
          'stroke-linecap': 'round',
        })
      );
      // Main animated dashed corridor path
      this.routeLayer.appendChild(
        el('line', {
          x1: a.x,
          y1: a.z,
          x2: b.x,
          y2: b.z,
          class: 'vu2d-route-line',
          'stroke-linecap': 'round',
        })
      );

      // Directional chevron arrows along segment
      const spacing = 2.6;
      const count = Math.max(1, Math.floor(segLen / spacing));
      const angleDeg = (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const ax = a.x + (b.x - a.x) * t;
        const az = a.z + (b.z - a.z) * t;
        this.routeLayer.appendChild(
          el('path', {
            d: 'M -0.55 -0.42 L 0.55 0 L -0.55 0.42 L -0.22 0 Z',
            transform: `translate(${ax}, ${az}) rotate(${angleDeg})`,
            class: 'vu2d-route-arrow',
          })
        );
      }
    }

    // 2. Highlight current Follow Mode active segment (if on this floor)
    if (this.activeStep && this.activeStep.node) {
      const sNode = this.activeStep.node;
      const eNode = this.activeStep.endNode || sNode;
      if (sNode.floor === curFloor && eNode.floor === curFloor && (sNode.x !== eNode.x || sNode.z !== eNode.z)) {
        this.routeLayer.appendChild(
          el('line', {
            x1: sNode.x,
            y1: sNode.z,
            x2: eNode.x,
            y2: eNode.z,
            class: 'vu2d-active-segment',
            'stroke-linecap': 'round',
          })
        );
      }
      const markerNode = eNode.floor === curFloor ? eNode : sNode.floor === curFloor ? sNode : null;
      if (markerNode) {
        this.pinsLayer.appendChild(
          el('circle', {
            cx: markerNode.x,
            cy: markerNode.z,
            r: 0.95,
            class: 'vu2d-step-focus-ring',
          })
        );
        this.pinsLayer.appendChild(
          el('circle', {
            cx: markerNode.x,
            cy: markerNode.z,
            r: 0.48,
            class: 'vu2d-step-focus-dot',
          })
        );
      }
    }

    // 3. Start Marker on start floor
    const startNode = route.path[0];
    if (startNode && startNode.floor === curFloor) {
      const sg = el('g', { class: 'vu2d-start-marker', transform: `translate(${startNode.x}, ${startNode.z})` });
      sg.appendChild(el('circle', { cx: 0, cy: 0, r: 1.05, fill: '#10b981', opacity: 0.28 }));
      sg.appendChild(el('circle', { cx: 0, cy: 0, r: 0.68, fill: '#059669', stroke: '#ffffff', 'stroke-width': 0.22 }));
      sg.appendChild(el('text', { x: 0, y: 0.26, 'text-anchor': 'middle', 'font-size': 0.72, fill: '#ffffff', 'font-weight': '800' }, 'S'));
      this.pinsLayer.appendChild(sg);
    }

    // 4. Vertical Transition Callout Badge on departure floor
    for (let i = 0; i < route.path.length - 1; i++) {
      const a = route.path[i];
      const b = route.path[i + 1];
      if (a.floor === curFloor && b.floor !== curFloor) {
        let endIdx = i + 1;
        while (endIdx + 1 < route.path.length && route.path[endIdx + 1].floor !== route.path[endIdx].floor) {
          endIdx++;
        }
        const destFloor = route.path[endIdx].floor;
        const isElev = route.edges?.[i]?.kind === 'elevator';
        const dirWord = route.path[endIdx].levelIndex > a.levelIndex ? '↑' : '↓';
        const badgeText = `${isElev ? 'Lift' : 'Stairs'} ${dirWord} ${formatFloorLabel(destFloor)}`;

        const bg = el('g', { class: 'vu2d-transition-badge', transform: `translate(${a.x}, ${a.z - 2.1})` });
        bg.appendChild(
          el('rect', {
            x: -5.2,
            y: -1.15,
            width: 10.4,
            height: 2.1,
            rx: 0.8,
            fill: isElev ? '#7c3aed' : '#0284c7',
            stroke: '#ffffff',
            'stroke-width': 0.18,
          })
        );
        bg.appendChild(
          el('text', { x: 0, y: 0.25, 'text-anchor': 'middle', 'font-size': 0.92, fill: '#ffffff', 'font-weight': '800' }, badgeText)
        );
        this.pinsLayer.appendChild(bg);
        break;
      }
    }
  }

  // ─── PAN & ZOOM CONTROLS ──────────────────────────────────────────
  applyTransform() {
    if (!this.worldGroup) return;
    // Scale and translate around SVG origin (0, 0) cleanly inside the SVG coordinate space
    this.worldGroup.setAttribute(
      'transform',
      `translate(${this.tx.toFixed(3)} ${this.ty.toFixed(3)}) scale(${this.scale.toFixed(4)})`
    );
    this.updateZoomLabelClasses();
    this.onTransformChange({ scale: this.scale, tx: this.tx, ty: this.ty });
  }

  updateZoomLabelClasses() {
    if (!this.svg) return;
    this.svg.classList.toggle('is-zoomed-in', this.scale >= 1.55);
  }

  clampTranslation() {
    const maxOffsetX = (BUILDING_WIDTH * 0.65) * this.scale;
    const maxOffsetY = (BUILDING_DEPTH * 0.65) * this.scale;
    this.tx = Math.max(-maxOffsetX, Math.min(maxOffsetX, this.tx));
    this.ty = Math.max(-maxOffsetY, Math.min(maxOffsetY, this.ty));
  }

  zoomBy(factor, clientX = null, clientY = null) {
    const prevScale = this.scale;
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prevScale * factor));
    if (Math.abs(nextScale - prevScale) < 0.001) return;

    if (clientX !== null && clientY !== null) {
      const svgPt = this.clientToSvgPoint(clientX, clientY);
      const ratio = nextScale / prevScale;
      this.tx = svgPt.x - (svgPt.x - this.tx) * ratio;
      this.ty = svgPt.y - (svgPt.y - this.ty) * ratio;
    } else {
      const ratio = nextScale / prevScale;
      this.tx *= ratio;
      this.ty *= ratio;
    }
    this.scale = nextScale;
    this.clampTranslation();
    this.applyTransform();
  }

  resetView() {
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.applyTransform();
  }

  focusPoint(worldX, worldZ, targetScale = 1.85) {
    this.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
    this.tx = -worldX * this.scale;
    this.ty = -worldZ * this.scale;
    this.clampTranslation();
    this.applyTransform();
  }

  clientToSvgPoint(clientX, clientY) {
    const rect = this.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    // Map client pixel to viewBox units preserving xMidYMid meet aspect ratio
    const vbAspect = VB_W / VB_H;
    const elAspect = rect.width / rect.height;
    let renderW = rect.width;
    let renderH = rect.height;
    let offsetX = 0;
    let offsetY = 0;
    if (elAspect > vbAspect) {
      renderW = rect.height * vbAspect;
      offsetX = (rect.width - renderW) / 2;
    } else {
      renderH = rect.width / vbAspect;
      offsetY = (rect.height - renderH) / 2;
    }
    const nx = (clientX - rect.left - offsetX) / renderW;
    const ny = (clientY - rect.top - offsetY) / renderH;
    return {
      x: VB_X + nx * VB_W,
      y: VB_Y + ny * VB_H,
    };
  }

  pixelsToSvgDelta(dxPx, dyPx) {
    const rect = this.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { dx: 0, dy: 0 };
    const unitPerPx = Math.max(VB_W / rect.width, VB_H / rect.height);
    return { dx: dxPx * unitPerPx, dy: dyPx * unitPerPx };
  }

  bindGestures() {
    const svg = this.svg;

    this.boundHandlers.onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.pointerMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        this.pinchStart = null;
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        this.pinchStart = { dist: Math.max(dist, 1), scale: this.scale, midX, midY, tx: this.tx, ty: this.ty };
        this.dragStart = null;
        this.pointerMoved = true;
      }
    };

    this.boundHandlers.onPointerMove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 2 && this.pinchStart) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const ratio = dist / this.pinchStart.dist;
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, this.pinchStart.scale * ratio));
        const anchorSvg = this.clientToSvgPoint(this.pinchStart.midX, this.pinchStart.midY);
        const panDelta = this.pixelsToSvgDelta(midX - this.pinchStart.midX, midY - this.pinchStart.midY);
        const scaleRatio = nextScale / this.pinchStart.scale;
        this.scale = nextScale;
        this.tx = anchorSvg.x - (anchorSvg.x - this.pinchStart.tx) * scaleRatio + panDelta.dx;
        this.ty = anchorSvg.y - (anchorSvg.y - this.pinchStart.ty) * scaleRatio + panDelta.dy;
        this.clampTranslation();
        this.applyTransform();
        return;
      }

      if (this.pointers.size === 1 && this.dragStart) {
        const dxPx = e.clientX - this.dragStart.x;
        const dyPx = e.clientY - this.dragStart.y;
        if (Math.hypot(dxPx, dyPx) > 6) {
          this.pointerMoved = true;
        }
        if (this.pointerMoved) {
          const { dx, dy } = this.pixelsToSvgDelta(dxPx, dyPx);
          this.tx = this.dragStart.tx + dx;
          this.ty = this.dragStart.ty + dy;
          this.clampTranslation();
          this.applyTransform();
        }
      }
    };

    this.boundHandlers.onPointerUp = (e) => {
      const wasSingleTap = this.pointers.size === 1 && !this.pointerMoved;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchStart = null;
      if (this.pointers.size === 0) this.dragStart = null;

      if (!wasSingleTap) return;

      const now = Date.now();
      const tapDist = Math.hypot(e.clientX - this.lastTapPos.x, e.clientY - this.lastTapPos.y);
      const roomEl = e.target && e.target.closest ? e.target.closest('.vu2d-room[data-room-id]') : null;

      if (now - this.lastTapTime < 300 && tapDist < 32 && !roomEl) {
        // Double-tap empty corridor/canvas to zoom in or reset
        if (this.scale > 1.8) this.resetView();
        else this.zoomBy(1.75, e.clientX, e.clientY);
        this.lastTapTime = 0;
        return;
      }
      this.lastTapTime = now;
      this.lastTapPos = { x: e.clientX, y: e.clientY };

      if (roomEl) {
        this.onRoomTap(roomEl.getAttribute('data-room-id'));
      }
    };

    this.boundHandlers.onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      this.zoomBy(factor, e.clientX, e.clientY);
    };

    this.boundHandlers.onKeyDown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const roomEl = e.target && e.target.closest ? e.target.closest('.vu2d-room[data-room-id]') : null;
        if (roomEl) {
          e.preventDefault();
          this.onRoomTap(roomEl.getAttribute('data-room-id'));
        }
      }
    };

    svg.addEventListener('pointerdown', this.boundHandlers.onPointerDown);
    svg.addEventListener('pointermove', this.boundHandlers.onPointerMove);
    svg.addEventListener('pointerup', this.boundHandlers.onPointerUp);
    svg.addEventListener('pointercancel', this.boundHandlers.onPointerUp);
    svg.addEventListener('wheel', this.boundHandlers.onWheel, { passive: false });
    svg.addEventListener('keydown', this.boundHandlers.onKeyDown);
  }

  dispose() {
    if (this.svg) {
      this.svg.removeEventListener('pointerdown', this.boundHandlers.onPointerDown);
      this.svg.removeEventListener('pointermove', this.boundHandlers.onPointerMove);
      this.svg.removeEventListener('pointerup', this.boundHandlers.onPointerUp);
      this.svg.removeEventListener('pointercancel', this.boundHandlers.onPointerUp);
      this.svg.removeEventListener('wheel', this.boundHandlers.onWheel);
      this.svg.removeEventListener('keydown', this.boundHandlers.onKeyDown);
    }
    this.pointers.clear();
  }
}
