// Mobile-First Interactive 2D Indoor Navigator Controller
// Reuses the canonical ENHANCED_ROOM_DB, NavigationGraph, and IndoorPathfinder without
// importing or initializing Three.js. Provides:
// - Mobile-optimized top search bar with live suggestions (including Restroom/Toilet/Washroom & Cafeteria aliases)
// - Compact horizontal 12-level floor selector (Basement 2 -> Floor 9) with active/destination/route badges
// - Full-screen interactive SVG map (pinch-zoom, pan, double-tap, tap-to-select, zero-drift route overlay)
// - Collapsible bottom sheet with Destination Card and Step-by-Step Follow Navigation walkthrough

import {
  FLOOR_DEFINITIONS,
  ENHANCED_ROOM_DB,
  AUDIT_SUMMARY,
  findRoomByIdOrAlias,
  searchRooms,
  formatFloorLabel,
} from '../data/building-data.js';
import { NavigationGraph } from '../3d/navigation-graph.js';
import { IndoorPathfinder } from '../3d/pathfinder.js';
import { InteractiveSvgMapEngine } from './svg-map-engine.js';
import {
  syncThemeToggleButton,
  THEME_ICON_BUTTON_INNER,
  LUCIDE_LAYERS_SVG,
  LUCIDE_SEARCH_SVG,
  openMapLegendSheet,
} from './map-legend.js';

export class Mobile2DNavigator {
  constructor(options = {}) {
    this.basePath = options.basePath || '.';
    this.isDark = Boolean(options.isDark);
    this.onClose = options.onClose || (() => {});
    this.onThemeToggle = options.onThemeToggle || (() => {});

    this.isOpen = false;
    this.activeFloor = options.initialFloor || 'G';
    this.selectedRoom = null;
    this.startRoomId = 'main-entrance';
    this.routeMode = 'elevator';
    this.currentRoute = null;
    this.activeStepIdx = 0;
    this.followMode = false;
    this.sheetExpanded = false;

    this.graph = null;
    this.pathfinder = null;
    this.mapEngine = null;
    this.overlayEl = null;
  }

  ensureEngine() {
    if (!this.graph) {
      this.graph = new NavigationGraph();
      this.pathfinder = new IndoorPathfinder(this.graph);
    }
    if (!this.overlayEl) {
      this.mountDom();
    }
  }

  mountDom() {
    const overlay = document.createElement('section');
    overlay.id = 'vu-mobile-2d-overlay';
    overlay.className = 'vu-mobile-2d-overlay';
    overlay.setAttribute('aria-label', 'Interactive 2D Mobile Indoor Navigator');

    const floorPillsHtml = FLOOR_DEFINITIONS.map(f => `
      <button type="button" class="vu2d-floor-chip ${f.floorClass}" data-floor="${f.code}" aria-label="${f.name}" title="${f.name}">
        <span class="vu2d-chip-code">${f.shortName}</span>
        <span class="vu2d-chip-dot" aria-hidden="true"></span>
      </button>
    `).join('');

    const commonStarts = ENHANCED_ROOM_DB.filter(
      r => ['main-entrance', 'reception', 'student-support-office', 'registration', 'room-902', 'cafeteria'].includes(r.id) || r.floor === 'G'
    );
    const commonStartHtml = commonStarts
      .map(r => `<option value="${r.id}">${r.name} (${formatFloorLabel(r.floor)})</option>`)
      .join('');
    const allStartHtml = ENHANCED_ROOM_DB
      .map(r => `<option value="${r.id}">${r.room !== '—' ? r.room + ' · ' : ''}${r.name} (${formatFloorLabel(r.floor)})</option>`)
      .join('');

    overlay.innerHTML = `
      <div class="vu2d-top-chrome">
        <div class="vu2d-header-row">
          <button type="button" class="vu2d-icon-btn" id="vu2d-close-btn" aria-label="Close Interactive Map" title="Back to Page">←</button>
          <div class="vu2d-identity">
            <strong>VU Navigator</strong>
            <span id="vu2d-active-floor-sub">Ground Floor · Interactive 2D Map</span>
          </div>
          <div class="vu2d-header-actions">
            <button type="button" class="vu-legend-trigger-btn vu2d-legend-btn" id="vu2d-legend-btn" aria-label="Open Map Key and Legend" title="Map Key &amp; Legend">
              ${LUCIDE_LAYERS_SVG}
              <span class="vu2d-legend-label">Map Key</span>
            </button>
            <button type="button" class="vu-theme-btn vu2d-theme-btn" id="vu2d-theme-toggle" aria-label="Toggle theme">${THEME_ICON_BUTTON_INNER}</button>
          </div>
        </div>

        <div class="vu2d-search-row">
          <div class="vu2d-search-field">
            <span class="vu2d-search-ico" aria-hidden="true">${LUCIDE_SEARCH_SVG}</span>
            <input type="search" id="vu2d-search-input" placeholder="Search room, restroom, cafe, lab…" autocomplete="off" spellcheck="false" aria-label="Search destination">
            <button type="button" class="vu2d-search-clear" id="vu2d-search-clear" aria-label="Clear search" hidden>&times;</button>
          </div>
          <div class="vu2d-search-dropdown" id="vu2d-search-results" role="listbox" hidden></div>
        </div>

        <div class="vu2d-floor-strip" id="vu2d-floor-strip" role="tablist" aria-label="Select floor">
          ${floorPillsHtml}
        </div>
      </div>

      <div class="vu2d-map-stage" id="vu2d-map-stage">
        <div class="vu2d-map-mount" id="vu2d-map-mount"></div>

        <div class="vu2d-floor-banner" id="vu2d-floor-banner">Ground Floor</div>

        <div class="vu2d-pinned-pill" id="vu2d-pinned-pill" hidden>
          <span id="vu2d-pinned-text"></span>
          <button type="button" id="vu2d-jump-dest">Show</button>
        </div>

        <div class="vu2d-zoom-controls" aria-label="Map zoom controls">
          <button type="button" class="vu2d-zoom-btn" id="vu2d-zoom-in" aria-label="Zoom in" title="Zoom in">+</button>
          <button type="button" class="vu2d-zoom-btn" id="vu2d-zoom-out" aria-label="Zoom out" title="Zoom out">−</button>
          <button type="button" class="vu2d-zoom-btn" id="vu2d-zoom-reset" aria-label="Reset floor view" title="Reset view">⌖</button>
        </div>
      </div>

      <div class="vu2d-bottom-sheet" id="vu2d-bottom-sheet">
        <button type="button" class="vu2d-sheet-handle" id="vu2d-sheet-handle" aria-label="Toggle navigation panel">
          <span class="vu2d-handle-bar"></span>
        </button>

        <div class="vu2d-sheet-idle" id="vu2d-sheet-idle">
          <p class="vu2d-idle-hint">Tap any room on the map or search above (${AUDIT_SUMMARY.totalRoomsMapped} rooms &amp; facilities).</p>
          <div class="vu2d-quick-chips">
            <button type="button" class="vu2d-qchip" data-quick="Restroom">Restrooms</button>
            <button type="button" class="vu2d-qchip" data-quick="Cafeteria">Cafeteria</button>
            <button type="button" class="vu2d-qchip" data-quick="Library">Library</button>
            <button type="button" class="vu2d-qchip" data-quick="Reception">Reception</button>
          </div>
          <div class="vu2d-sheet-credit">
            Designed &amp; Developed by <a href="https://jeiso-n.github.io/joel-muganzi-portfolio/" target="_blank" rel="noopener noreferrer">Joel Muganzi Jeison</a>
          </div>
        </div>

        <div class="vu2d-sheet-dest" id="vu2d-sheet-dest" hidden>
          <div class="vu2d-dest-top">
            <div class="vu2d-dest-meta">
              <span class="vu2d-dest-floor-badge" id="vu2d-dest-floor-badge">Ground Floor</span>
              <h3 id="vu2d-dest-name">—</h3>
              <p id="vu2d-dest-desc"></p>
            </div>
            <button type="button" class="vu2d-clear-x" id="vu2d-clear-dest" aria-label="Clear destination" title="Clear destination">&times;</button>
          </div>

          <div class="vu2d-start-picker-row">
            <label for="vu2d-start-select">From:</label>
            <select id="vu2d-start-select" aria-label="Starting location">
              <optgroup label="Common Entrances &amp; Ground Floor">${commonStartHtml}</optgroup>
              <optgroup label="All Rooms (Basement 2 – Floor 9)">${allStartHtml}</optgroup>
            </select>
          </div>

          <div class="vu2d-dest-actions">
            <button type="button" class="vu2d-primary-btn" id="vu2d-btn-follow">🧭 Follow Navigation</button>
            <button type="button" class="vu2d-secondary-btn" id="vu2d-btn-cancel-dest">Cancel</button>
          </div>
        </div>

        <div class="vu2d-sheet-follow" id="vu2d-sheet-follow" hidden>
          <div class="vu2d-follow-header">
            <div class="vu2d-follow-title-wrap">
              <span class="vu2d-guided-tag">Guided Walkthrough</span>
              <strong id="vu2d-follow-dest-name">—</strong>
              <span class="vu2d-follow-floors" id="vu2d-follow-floors">Ground Floor → Floor 3</span>
            </div>
            <button type="button" class="vu2d-cancel-pill" id="vu2d-follow-cancel">Cancel</button>
          </div>

          <div class="vu2d-progress-track">
            <div class="vu2d-progress-fill" id="vu2d-progress-fill" style="width:0%"></div>
          </div>

          <div class="vu2d-current-step-box">
            <div class="vu2d-step-meta-row">
              <span class="vu2d-step-floor-tag" id="vu2d-follow-cur-floor">Ground Floor</span>
              <span class="vu2d-step-counter" id="vu2d-follow-counter">Step 1 of 1</span>
            </div>
            <p class="vu2d-step-instruction" id="vu2d-follow-instruction">—</p>
          </div>

          <div class="vu2d-follow-controls">
            <button type="button" class="vu2d-nav-step-btn" id="vu2d-follow-prev">‹ Prev</button>
            <button type="button" class="vu2d-nav-step-btn vu2d-steps-toggle-btn" id="vu2d-toggle-all-steps">All Steps</button>
            <button type="button" class="vu2d-nav-step-btn is-next" id="vu2d-follow-next">Next ›</button>
          </div>

          <ol class="vu2d-steps-drawer" id="vu2d-steps-list" hidden></ol>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlayEl = overlay;

    const mount = overlay.querySelector('#vu2d-map-mount');
    this.mapEngine = new InteractiveSvgMapEngine(mount, {
      isDark: this.isDark,
      onRoomTap: (roomId) => {
        const rm = findRoomByIdOrAlias(roomId);
        if (rm) this.selectRoom(rm, { autoRoute: true, enterFollow: false });
      },
    });

    this.bindEvents();
  }

  bindEvents() {
    const el = this.overlayEl;

    el.querySelector('#vu2d-close-btn').addEventListener('click', () => this.close());
    const themeBtn = el.querySelector('#vu2d-theme-toggle');
    syncThemeToggleButton(themeBtn, this.isDark);
    themeBtn.addEventListener('click', () => this.onThemeToggle());
    const legendBtn = el.querySelector('#vu2d-legend-btn');
    legendBtn.addEventListener('click', () => openMapLegendSheet(legendBtn));

    // Floor strip buttons
    el.querySelectorAll('.vu2d-floor-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setFloor(btn.dataset.floor, { resetZoom: true });
      });
    });

    // Zoom & reset buttons
    el.querySelector('#vu2d-zoom-in').addEventListener('click', () => this.mapEngine.zoomBy(1.35));
    el.querySelector('#vu2d-zoom-out').addEventListener('click', () => this.mapEngine.zoomBy(0.74));
    el.querySelector('#vu2d-zoom-reset').addEventListener('click', () => this.mapEngine.resetView());

    // Search input
    const searchInput = el.querySelector('#vu2d-search-input');
    const clearSearchBtn = el.querySelector('#vu2d-search-clear');
    const searchBox = el.querySelector('#vu2d-search-results');

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim();
      clearSearchBtn.hidden = !q;
      this.renderSearchResults(q);
    });
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearSearchBtn.hidden = true;
      searchBox.innerHTML = '';
      searchBox.hidden = true;
    });

    // Quick-pick chips
    el.querySelectorAll('.vu2d-qchip').forEach(chip => {
      chip.addEventListener('click', () => {
        searchInput.value = chip.dataset.quick;
        clearSearchBtn.hidden = false;
        this.renderSearchResults(chip.dataset.quick);
      });
    });

    // Start room selector
    const startSel = el.querySelector('#vu2d-start-select');
    startSel.value = this.startRoomId;
    startSel.addEventListener('change', () => {
      this.startRoomId = startSel.value;
      if (this.selectedRoom) {
        this.calculateRouteTo(this.selectedRoom, { enterFollow: this.followMode });
      }
    });

    // Bottom sheet handle & controls
    el.querySelector('#vu2d-sheet-handle').addEventListener('click', () => {
      this.sheetExpanded = !this.sheetExpanded;
      el.querySelector('#vu2d-bottom-sheet').classList.toggle('is-expanded', this.sheetExpanded);
      if (this.followMode) {
        el.querySelector('#vu2d-steps-list').hidden = !this.sheetExpanded;
      }
    });

    el.querySelector('#vu2d-btn-follow').addEventListener('click', () => {
      if (this.selectedRoom) {
        this.calculateRouteTo(this.selectedRoom, { enterFollow: true });
      }
    });
    el.querySelector('#vu2d-clear-dest').addEventListener('click', () => this.cancelNavigation());
    el.querySelector('#vu2d-btn-cancel-dest').addEventListener('click', () => this.cancelNavigation());
    el.querySelector('#vu2d-follow-cancel').addEventListener('click', () => this.cancelNavigation());

    el.querySelector('#vu2d-follow-prev').addEventListener('click', () => this.goToStep(this.activeStepIdx - 1));
    el.querySelector('#vu2d-follow-next').addEventListener('click', () => this.goToStep(this.activeStepIdx + 1));
    el.querySelector('#vu2d-toggle-all-steps').addEventListener('click', () => {
      const list = el.querySelector('#vu2d-steps-list');
      list.hidden = !list.hidden;
      this.sheetExpanded = !list.hidden;
      el.querySelector('#vu2d-bottom-sheet').classList.toggle('is-expanded', this.sheetExpanded);
    });

    el.querySelector('#vu2d-jump-dest').addEventListener('click', () => {
      if (this.selectedRoom) {
        this.setFloor(this.selectedRoom.floor, { resetZoom: false });
        const [fx, fz] = this.selectedRoom.pinPos || this.selectedRoom.door || this.selectedRoom.center;
        this.mapEngine.focusPoint(fx, fz, 1.75);
      }
    });
  }

  open(options = {}) {
    this.ensureEngine();
    this.isOpen = true;
    this.overlayEl.classList.add('open');
    document.body.classList.add('vu-mobile-2d-open');

    if (options.room) {
      this.selectRoom(options.room, { autoRoute: true, enterFollow: Boolean(options.enterFollow) });
    } else {
      this.setFloor(options.floor || this.activeFloor || 'G', { resetZoom: true });
      this.updateBottomSheet();
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.overlayEl) this.overlayEl.classList.remove('open');
    document.body.classList.remove('vu-mobile-2d-open');
    this.onClose();
  }

  setTheme(isDark) {
    this.isDark = Boolean(isDark);
    if (this.overlayEl) {
      const btn = this.overlayEl.querySelector('#vu2d-theme-toggle');
      syncThemeToggleButton(btn, this.isDark);
    }
    if (this.mapEngine) {
      this.mapEngine.setTheme(this.isDark);
    }
  }

  setFloor(floorCode, opts = {}) {
    if (!floorCode) return;
    this.activeFloor = floorCode;
    const fullFloor = formatFloorLabel(floorCode);

    if (this.mapEngine) {
      this.mapEngine.renderFloor(floorCode);
      if (opts.resetZoom) this.mapEngine.resetView();
    }

    if (this.overlayEl) {
      const sub = this.overlayEl.querySelector('#vu2d-active-floor-sub');
      const banner = this.overlayEl.querySelector('#vu2d-floor-banner');
      if (sub) sub.textContent = `${fullFloor} · Interactive 2D Map`;
      if (banner) banner.textContent = fullFloor;

      const strip = this.overlayEl.querySelector('#vu2d-floor-strip');
      this.overlayEl.querySelectorAll('.vu2d-floor-chip').forEach(btn => {
        const fc = btn.dataset.floor;
        const isActive = fc === floorCode;
        const isDest = Boolean(this.selectedRoom && this.selectedRoom.floor === fc);
        const inRoute = Boolean(this.currentRoute && this.currentRoute.floorsVisited.includes(fc));
        btn.classList.toggle('active', isActive);
        btn.classList.toggle('is-dest', isDest);
        btn.classList.toggle('in-route', inRoute);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        if (isActive && strip) {
          const targetLeft = btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
          strip.scrollLeft = Math.max(0, targetLeft);
        }
      });

      this.updatePinnedPill();
    }
  }

  updatePinnedPill() {
    if (!this.overlayEl) return;
    const pill = this.overlayEl.querySelector('#vu2d-pinned-pill');
    const txt = this.overlayEl.querySelector('#vu2d-pinned-text');
    if (this.selectedRoom && this.selectedRoom.floor !== this.activeFloor) {
      txt.textContent = `Pinned on ${formatFloorLabel(this.selectedRoom.floor)}`;
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  renderSearchResults(query) {
    const box = this.overlayEl.querySelector('#vu2d-search-results');
    if (!query) {
      box.innerHTML = '';
      box.hidden = true;
      return;
    }
    const matches = searchRooms(query).slice(0, 14);
    if (!matches.length) {
      box.innerHTML = '<div class="vu2d-search-empty">No matching rooms or facilities found.</div>';
      box.hidden = false;
      return;
    }
    box.innerHTML = matches.map(rm => `
      <button type="button" class="vu2d-search-item" data-room-id="${rm.id}" role="option">
        <span class="vu2d-si-floor ${rm.floorClass || ''}">${formatFloorLabel(rm.floor)}</span>
        <span class="vu2d-si-info">
          <strong>${rm.name}</strong>
          <small>${rm.room !== '—' ? `Room ${rm.room} · ` : ''}${rm.category}</small>
        </span>
        <span class="vu2d-si-go">Go →</span>
      </button>
    `).join('');
    box.hidden = false;

    box.querySelectorAll('.vu2d-search-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const rm = findRoomByIdOrAlias(btn.dataset.roomId);
        if (rm) {
          box.innerHTML = '';
          box.hidden = true;
          this.selectRoom(rm, { autoRoute: true, enterFollow: false });
        }
      });
    });
  }

  selectRoom(rm, options = {}) {
    if (!rm) return;
    this.ensureEngine();
    this.selectedRoom = rm;
    this.followMode = Boolean(options.enterFollow);

    this.mapEngine.setSelectedRoom(rm.id);
    this.setFloor(rm.floor, { resetZoom: false });
    const [fx, fz] = rm.pinPos || rm.door || rm.center;
    this.mapEngine.focusPoint(fx, fz, 1.65);

    if (options.autoRoute && rm.id !== this.startRoomId) {
      this.calculateRouteTo(rm, { enterFollow: Boolean(options.enterFollow), stayOnDestFloor: !options.enterFollow });
    } else {
      this.currentRoute = null;
      this.activeStepIdx = 0;
      this.mapEngine.setRoute(null, null);
      this.updateBottomSheet();
    }
  }

  setRouteMode(mode) {
    this.routeMode = mode === 'stairs' ? 'stairs' : 'elevator';
    if (this.selectedRoom) {
      this.calculateRouteTo(this.selectedRoom, { enterFollow: this.followMode });
    }
  }

  calculateRouteTo(destRoom, options = {}) {
    if (!destRoom) return null;
    this.ensureEngine();
    const route = this.pathfinder.findRoute(this.startRoomId, destRoom.id, { mode: this.routeMode });
    if (!route) return null;

    this.currentRoute = route;
    this.activeStepIdx = 0;
    this.followMode = Boolean(options.enterFollow);

    const firstStep = route.steps[0] || null;
    this.mapEngine.setRoute(route, firstStep);

    // Populate step drawer list
    const list = this.overlayEl.querySelector('#vu2d-steps-list');
    list.innerHTML = route.steps.map((s, idx) => `
      <li class="vu2d-step-li ${idx === 0 ? 'active' : ''} ${s.kind === 'notice' ? 'notice' : ''}" data-step-idx="${idx}">
        <span class="vu2d-step-li-fl">${formatFloorLabel(s.floor)}</span>
        <span>${s.instruction}</span>
      </li>
    `).join('');
    list.querySelectorAll('.vu2d-step-li').forEach(li => {
      li.addEventListener('click', () => this.goToStep(Number(li.dataset.stepIdx)));
    });

    if (this.followMode) {
      this.goToStep(0);
    } else if (!options.stayOnDestFloor) {
      this.setFloor(route.startRoom.floor, { resetZoom: true });
    } else {
      // Refresh floor strip route indicators while keeping destination floor visible
      this.setFloor(this.activeFloor, { resetZoom: false });
    }

    this.updateBottomSheet();
    return route;
  }

  goToStep(idx) {
    if (!this.currentRoute || !this.currentRoute.steps.length) return;
    const steps = this.currentRoute.steps;
    this.activeStepIdx = Math.max(0, Math.min(idx, steps.length - 1));
    const step = steps[this.activeStepIdx];

    // Switch floor automatically when stepping onto a different floor
    const targetFloor = step.toFloor && step.kind !== 'elevator' && step.kind !== 'stairs'
      ? step.toFloor
      : step.floor;
    if (this.activeFloor !== targetFloor) {
      this.setFloor(targetFloor, { resetZoom: true });
    }
    this.mapEngine.setActiveStep(step);

    // Focus camera gently on active step node
    const focusNode = step.endNode && step.endNode.floor === this.activeFloor ? step.endNode : step.node;
    if (focusNode && focusNode.floor === this.activeFloor) {
      this.mapEngine.focusPoint(focusNode.x, focusNode.z, 1.55);
    }

    this.updateBottomSheet();
  }

  updateBottomSheet() {
    if (!this.overlayEl) return;
    const idleEl = this.overlayEl.querySelector('#vu2d-sheet-idle');
    const destEl = this.overlayEl.querySelector('#vu2d-sheet-dest');
    const followEl = this.overlayEl.querySelector('#vu2d-sheet-follow');

    if (!this.selectedRoom) {
      idleEl.hidden = false;
      destEl.hidden = true;
      followEl.hidden = true;
      this.updatePinnedPill();
      return;
    }

    if (this.followMode && this.currentRoute) {
      idleEl.hidden = true;
      destEl.hidden = true;
      followEl.hidden = false;

      const steps = this.currentRoute.steps;
      const step = steps[this.activeStepIdx] || steps[0];
      const pct = steps.length > 1 ? Math.round(((this.activeStepIdx + 1) / steps.length) * 100) : 100;

      this.overlayEl.querySelector('#vu2d-follow-dest-name').textContent = this.selectedRoom.name;
      this.overlayEl.querySelector('#vu2d-follow-floors').textContent =
        `${formatFloorLabel(this.activeFloor)} → ${formatFloorLabel(this.selectedRoom.floor)}`;
      this.overlayEl.querySelector('#vu2d-progress-fill').style.width = `${pct}%`;
      this.overlayEl.querySelector('#vu2d-follow-cur-floor').textContent = formatFloorLabel(step.floor);
      this.overlayEl.querySelector('#vu2d-follow-counter').textContent = `Step ${this.activeStepIdx + 1} of ${steps.length}`;
      this.overlayEl.querySelector('#vu2d-follow-instruction').textContent = step.instruction;

      const prevBtn = this.overlayEl.querySelector('#vu2d-follow-prev');
      const nextBtn = this.overlayEl.querySelector('#vu2d-follow-next');
      prevBtn.disabled = this.activeStepIdx === 0;
      nextBtn.disabled = this.activeStepIdx >= steps.length - 1;

      this.overlayEl.querySelectorAll('.vu2d-step-li').forEach((li, i) => {
        li.classList.toggle('active', i === this.activeStepIdx);
      });
    } else {
      idleEl.hidden = true;
      destEl.hidden = false;
      followEl.hidden = true;

      const rm = this.selectedRoom;
      this.overlayEl.querySelector('#vu2d-dest-floor-badge').textContent =
        `${formatFloorLabel(rm.floor)}${rm.room && rm.room !== '—' ? ` · ${rm.room}` : ''}`;
      this.overlayEl.querySelector('#vu2d-dest-name').textContent = rm.name;
      this.overlayEl.querySelector('#vu2d-dest-desc').textContent = rm.directionsText || '';
      const followBtn = this.overlayEl.querySelector('#vu2d-btn-follow');
      followBtn.disabled = rm.id === this.startRoomId;
    }

    this.updatePinnedPill();
  }

  cancelNavigation() {
    this.selectedRoom = null;
    this.currentRoute = null;
    this.activeStepIdx = 0;
    this.followMode = false;
    this.sheetExpanded = false;

    if (this.mapEngine) {
      this.mapEngine.clearRouteAndSelection();
    }
    if (this.overlayEl) {
      const searchInput = this.overlayEl.querySelector('#vu2d-search-input');
      const searchClear = this.overlayEl.querySelector('#vu2d-search-clear');
      const searchResults = this.overlayEl.querySelector('#vu2d-search-results');
      const stepsList = this.overlayEl.querySelector('#vu2d-steps-list');
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      if (searchResults) {
        searchResults.innerHTML = '';
        searchResults.hidden = true;
      }
      if (stepsList) {
        stepsList.innerHTML = '';
        stepsList.hidden = true;
      }
      this.overlayEl.querySelector('#vu2d-bottom-sheet').classList.remove('is-expanded');
      this.setFloor(this.activeFloor, { resetZoom: false });
      this.updateBottomSheet();
    }
  }

  dispose() {
    if (this.mapEngine) this.mapEngine.dispose();
    if (this.overlayEl) this.overlayEl.remove();
  }
}
