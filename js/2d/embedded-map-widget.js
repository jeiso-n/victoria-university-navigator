// Embedded Interactive 2D SVG Map Workspace
// Replaces all legacy static <object>/<svg>/<img> floor map previews across
// index.html, floors/index.html, and all 12 individual floor pages (B2..Floor 9).
// Features:
// - Auto-loads the page's exact floor (including Floor 4 under-renovation interactive shell)
// - Full InteractiveSvgMapEngine (zoom, pan, pinch, double-tap, tap-to-select, A* route overlay)
// - Built-in live room & facility search (with Restroom & Cafeteria aliases)
// - Inline Destination Card & Step-by-Step Guided Follow Navigation
// - Desktop side-by-side collapsible Map Legend + Mobile Map Key bottom sheet
// - Zero Three.js dependency.

import {
  FLOOR_DEFINITIONS,
  ENHANCED_ROOM_DB,
  findRoomByIdOrAlias,
  searchRooms,
  formatFloorLabel,
} from '../data/building-data.js';
import { NavigationGraph } from '../3d/navigation-graph.js';
import { IndoorPathfinder } from '../3d/pathfinder.js';
import { InteractiveSvgMapEngine } from './svg-map-engine.js';
import {
  LUCIDE_LAYERS_SVG,
  LUCIDE_EXPAND_SVG,
  LUCIDE_SEARCH_SVG,
  renderLegendSectionsHtml,
  openMapLegendSheet,
} from './map-legend.js';

let sharedGraph = null;
let sharedPathfinder = null;

function getSharedPathfinder() {
  if (!sharedGraph) {
    sharedGraph = new NavigationGraph();
    sharedPathfinder = new IndoorPathfinder(sharedGraph);
  }
  return sharedPathfinder;
}

export class EmbeddedInteractiveMap {
  constructor(hostEl, options = {}) {
    this.hostEl = hostEl;
    this.initialFloor = options.initialFloor || hostEl.dataset.floor || 'G';
    this.showFloorStrip = options.showFloorStrip !== undefined
      ? Boolean(options.showFloorStrip)
      : hostEl.dataset.showFloorStrip === 'true';
    this.isDark = Boolean(options.isDark);
    this.onOpenFullScreen = options.onOpenFullScreen || null;

    this.activeFloor = this.initialFloor;
    this.selectedRoom = null;
    this.startRoomId = 'main-entrance';
    this.routeMode = 'elevator';
    this.currentRoute = null;
    this.activeStepIdx = 0;
    this.followMode = false;
    this.desktopLegendOpen = true;

    this.pathfinder = getSharedPathfinder();
    this.mapEngine = null;
    this.uid = `vu-emap-${Math.random().toString(36).slice(2, 7)}`;

    this.mount();
  }

  mount() {
    const fullFloor = formatFloorLabel(this.activeFloor);
    const floorPillsHtml = this.showFloorStrip
      ? `
        <div class="vu-emap-floor-strip" role="tablist" aria-label="Switch building floor">
          ${FLOOR_DEFINITIONS.map(f => `
            <button type="button" class="vu2d-floor-chip ${f.floorClass}" data-floor="${f.code}" role="tab" aria-label="${f.name}" title="${f.name}">
              <span class="vu2d-chip-code">${f.shortName}</span>
              <span class="vu2d-chip-dot" aria-hidden="true"></span>
            </button>
          `).join('')}
        </div>
      `
      : '';

    const commonStarts = ENHANCED_ROOM_DB.filter(
      r => ['main-entrance', 'reception', 'student-support-office', 'registration', 'room-902', 'cafeteria'].includes(r.id) || r.floor === 'G'
    );
    const commonStartHtml = commonStarts
      .map(r => `<option value="${r.id}">${r.name} (${formatFloorLabel(r.floor)})</option>`)
      .join('');
    const allStartHtml = ENHANCED_ROOM_DB
      .map(r => `<option value="${r.id}">${r.room !== '—' ? r.room + ' · ' : ''}${r.name} (${formatFloorLabel(r.floor)})</option>`)
      .join('');

    this.hostEl.innerHTML = `
      <div class="vu-emap-shell" data-embedded-floor="${this.activeFloor}">
        <div class="vu-emap-toolbar">
          <div class="vu-emap-title-group">
            <span class="vu-emap-live-badge">Interactive 2D Map</span>
            <h3 class="vu-emap-floor-heading" data-el="floor-heading">${fullFloor}</h3>
          </div>

          <div class="vu-emap-search-wrap">
            <span class="vu-emap-search-ico" aria-hidden="true">${LUCIDE_SEARCH_SVG}</span>
            <input
              type="search"
              class="vu-emap-search-input"
              data-el="search-input"
              placeholder="Search room, restroom, cafe, lab…"
              autocomplete="off"
              spellcheck="false"
              aria-label="Search rooms on interactive map"
            >
            <button type="button" class="vu-emap-search-clear" data-el="search-clear" aria-label="Clear search" hidden>&times;</button>
            <div class="vu-emap-search-dropdown" data-el="search-results" role="listbox" hidden></div>
          </div>

          <div class="vu-emap-toolbar-actions">
            <button type="button" class="vu-legend-trigger-btn" data-el="legend-toggle" aria-expanded="true" title="Toggle Map Legend / Map Key">
              ${LUCIDE_LAYERS_SVG}
              <span>Map Key</span>
            </button>
            <button type="button" class="vu-emap-expand-btn" data-el="expand-btn" title="Open Full-Screen Interactive Navigator" aria-label="Open Full-Screen Interactive Navigator">
              ${LUCIDE_EXPAND_SVG}
              <span class="vu-emap-expand-label">Full Screen</span>
            </button>
          </div>
        </div>

        ${floorPillsHtml}

        <div class="vu-emap-body is-legend-open" data-el="emap-body">
          <div class="vu-emap-stage-wrap">
            <div class="vu-emap-stage" data-el="map-mount"></div>

            <div class="vu-emap-pinned-pill" data-el="pinned-pill" hidden>
              <span data-el="pinned-text"></span>
              <button type="button" data-el="jump-dest">Show</button>
            </div>

            <div class="vu2d-zoom-controls" aria-label="Map zoom controls">
              <button type="button" class="vu2d-zoom-btn" data-el="zoom-in" aria-label="Zoom in" title="Zoom in">+</button>
              <button type="button" class="vu2d-zoom-btn" data-el="zoom-out" aria-label="Zoom out" title="Zoom out">−</button>
              <button type="button" class="vu2d-zoom-btn" data-el="zoom-reset" aria-label="Reset floor view" title="Reset view">⌖</button>
            </div>
          </div>

          <aside class="vu-emap-legend-panel" data-el="legend-panel" aria-label="Map Legend">
            <div class="vu-emap-legend-header">
              <div class="vu-emap-legend-title">
                ${LUCIDE_LAYERS_SVG}
                <strong>Map Legend</strong>
              </div>
              <button type="button" class="vu-emap-legend-hide" data-el="legend-hide" aria-label="Hide Map Legend" title="Hide Map Legend">&times;</button>
            </div>
            <div class="vu-emap-legend-scroll">
              ${renderLegendSectionsHtml()}
            </div>
          </aside>
        </div>

        <div class="vu-emap-footer" data-el="emap-footer">
          <div class="vu-emap-idle" data-el="panel-idle">
            <p class="vu-emap-idle-text">Tap or click any room on the interactive floor plan to inspect details and get turn-by-turn directions.</p>
            <div class="vu2d-quick-chips">
              <button type="button" class="vu2d-qchip" data-quick="Restroom">Restrooms</button>
              <button type="button" class="vu2d-qchip" data-quick="Cafeteria">Cafeteria</button>
              <button type="button" class="vu2d-qchip" data-quick="Library">Library</button>
              <button type="button" class="vu2d-qchip" data-quick="Reception">Reception</button>
            </div>
          </div>

          <div class="vu-emap-dest" data-el="panel-dest" hidden>
            <div class="vu-emap-dest-info">
              <span class="vu2d-dest-floor-badge" data-el="dest-badge">${fullFloor}</span>
              <h4 data-el="dest-name">—</h4>
              <p data-el="dest-desc"></p>
            </div>
            <div class="vu-emap-dest-controls">
              <label class="vu-emap-from-wrap">
                <span>From:</span>
                <select data-el="start-select" aria-label="Starting location">
                  <optgroup label="Common Entrances &amp; Ground Floor">${commonStartHtml}</optgroup>
                  <optgroup label="All Rooms (Basement 2 – Floor 9)">${allStartHtml}</optgroup>
                </select>
              </label>
              <div class="vu-emap-dest-btns">
                <button type="button" class="vu2d-primary-btn" data-el="btn-follow">Follow Navigation</button>
                <button type="button" class="vu2d-secondary-btn" data-el="btn-cancel">Cancel</button>
              </div>
            </div>
          </div>

          <div class="vu-emap-follow" data-el="panel-follow" hidden>
            <div class="vu2d-follow-header">
              <div class="vu2d-follow-title-wrap">
                <span class="vu2d-guided-tag">Guided Walkthrough</span>
                <strong data-el="follow-dest">—</strong>
                <span class="vu2d-follow-floors" data-el="follow-floors">Ground Floor → Floor 3</span>
              </div>
              <button type="button" class="vu2d-cancel-pill" data-el="follow-cancel">Cancel</button>
            </div>
            <div class="vu2d-progress-track">
              <div class="vu2d-progress-fill" data-el="progress-fill" style="width:0%"></div>
            </div>
            <div class="vu2d-current-step-box">
              <div class="vu2d-step-meta-row">
                <span class="vu2d-step-floor-tag" data-el="follow-cur-floor">${fullFloor}</span>
                <span class="vu2d-step-counter" data-el="follow-counter">Step 1 of 1</span>
              </div>
              <p class="vu2d-step-instruction" data-el="follow-instruction">—</p>
            </div>
            <div class="vu2d-follow-controls">
              <button type="button" class="vu2d-nav-step-btn" data-el="follow-prev">‹ Prev</button>
              <button type="button" class="vu2d-nav-step-btn vu2d-steps-toggle-btn" data-el="toggle-steps">All Steps</button>
              <button type="button" class="vu2d-nav-step-btn is-next" data-el="follow-next">Next ›</button>
            </div>
            <ol class="vu2d-steps-drawer" data-el="steps-list" hidden></ol>
          </div>
        </div>
      </div>
    `;

    const mountEl = this.q('map-mount');
    this.mapEngine = new InteractiveSvgMapEngine(mountEl, {
      isDark: this.isDark,
      onRoomTap: (roomId) => {
        const rm = findRoomByIdOrAlias(roomId);
        if (rm) this.selectRoom(rm, { autoRoute: true, enterFollow: false });
      },
    });

    this.bindEvents();
    this.setFloor(this.activeFloor, { resetZoom: true });
    this.updateFooter();
  }

  q(name) {
    return this.hostEl.querySelector(`[data-el="${name}"]`);
  }

  bindEvents() {
    // Zoom controls
    this.q('zoom-in').addEventListener('click', () => this.mapEngine.zoomBy(1.35));
    this.q('zoom-out').addEventListener('click', () => this.mapEngine.zoomBy(0.74));
    this.q('zoom-reset').addEventListener('click', () => this.mapEngine.resetView());

    // Legend toggle: Desktop toggles side panel; Mobile/Tablet opens accessible bottom sheet without interrupting navigation
    const legendToggleBtn = this.q('legend-toggle');
    const legendHideBtn = this.q('legend-hide');
    const emapBody = this.q('emap-body');

    const isCompactLayout = () => window.matchMedia('(max-width: 980px)').matches;

    legendToggleBtn.addEventListener('click', () => {
      if (isCompactLayout()) {
        openMapLegendSheet(legendToggleBtn);
      } else {
        this.desktopLegendOpen = !this.desktopLegendOpen;
        emapBody.classList.toggle('is-legend-open', this.desktopLegendOpen);
        legendToggleBtn.setAttribute('aria-expanded', this.desktopLegendOpen ? 'true' : 'false');
      }
    });

    legendHideBtn.addEventListener('click', () => {
      this.desktopLegendOpen = false;
      emapBody.classList.remove('is-legend-open');
      legendToggleBtn.setAttribute('aria-expanded', 'false');
    });

    // Full-screen expand button
    this.q('expand-btn').addEventListener('click', () => {
      if (typeof this.onOpenFullScreen === 'function') {
        this.onOpenFullScreen({
          floor: this.activeFloor,
          room: this.selectedRoom,
          enterFollow: this.followMode,
        });
      }
    });

    // Floor strip tabs (if shown)
    this.hostEl.querySelectorAll('.vu-emap-floor-strip .vu2d-floor-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setFloor(btn.dataset.floor, { resetZoom: true });
      });
    });

    // Search input
    const searchInput = this.q('search-input');
    const clearBtn = this.q('search-clear');
    const searchResults = this.q('search-results');

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim();
      clearBtn.hidden = !q;
      this.renderSearchResults(q);
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.hidden = true;
      searchResults.innerHTML = '';
      searchResults.hidden = true;
    });
    document.addEventListener('click', (e) => {
      if (!this.hostEl.contains(e.target)) {
        searchResults.hidden = true;
      }
    });

    // Quick-pick chips
    this.hostEl.querySelectorAll('.vu2d-qchip').forEach(chip => {
      chip.addEventListener('click', () => {
        searchInput.value = chip.dataset.quick;
        clearBtn.hidden = false;
        this.renderSearchResults(chip.dataset.quick);
      });
    });

    // Start room selector
    const startSel = this.q('start-select');
    startSel.value = this.startRoomId;
    startSel.addEventListener('change', () => {
      this.startRoomId = startSel.value;
      if (this.selectedRoom) {
        this.calculateRouteTo(this.selectedRoom, { enterFollow: this.followMode });
      }
    });

    // Destination & Follow controls
    this.q('btn-follow').addEventListener('click', () => {
      if (this.selectedRoom) {
        this.calculateRouteTo(this.selectedRoom, { enterFollow: true });
      }
    });
    this.q('btn-cancel').addEventListener('click', () => this.cancelNavigation());
    this.q('follow-cancel').addEventListener('click', () => this.cancelNavigation());
    this.q('follow-prev').addEventListener('click', () => this.goToStep(this.activeStepIdx - 1));
    this.q('follow-next').addEventListener('click', () => this.goToStep(this.activeStepIdx + 1));
    this.q('toggle-steps').addEventListener('click', () => {
      const list = this.q('steps-list');
      list.hidden = !list.hidden;
    });

    this.q('jump-dest').addEventListener('click', () => {
      if (this.selectedRoom) {
        this.setFloor(this.selectedRoom.floor, { resetZoom: false });
        const [fx, fz] = this.selectedRoom.pinPos || this.selectedRoom.door || this.selectedRoom.center;
        this.mapEngine.focusPoint(fx, fz, 1.65);
      }
    });
  }

  setTheme(isDark) {
    this.isDark = Boolean(isDark);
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

    const heading = this.q('floor-heading');
    if (heading) heading.textContent = fullFloor;

    const strip = this.hostEl.querySelector('.vu-emap-floor-strip');
    this.hostEl.querySelectorAll('.vu-emap-floor-strip .vu2d-floor-chip').forEach(btn => {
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

  updatePinnedPill() {
    const pill = this.q('pinned-pill');
    const txt = this.q('pinned-text');
    if (!pill || !txt) return;
    if (this.selectedRoom && this.selectedRoom.floor !== this.activeFloor) {
      txt.textContent = `Pinned on ${formatFloorLabel(this.selectedRoom.floor)}`;
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  renderSearchResults(query) {
    const box = this.q('search-results');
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
    this.selectedRoom = rm;
    this.followMode = Boolean(options.enterFollow);

    this.mapEngine.setSelectedRoom(rm.id);
    this.setFloor(rm.floor, { resetZoom: false });
    const [fx, fz] = rm.pinPos || rm.door || rm.center;
    this.mapEngine.focusPoint(fx, fz, 1.55);

    if (options.autoRoute && rm.id !== this.startRoomId) {
      this.calculateRouteTo(rm, { enterFollow: Boolean(options.enterFollow), stayOnDestFloor: !options.enterFollow });
    } else {
      this.currentRoute = null;
      this.activeStepIdx = 0;
      this.mapEngine.setRoute(null, null);
      this.updateFooter();
    }
  }

  calculateRouteTo(destRoom, options = {}) {
    if (!destRoom) return null;
    const route = this.pathfinder.findRoute(this.startRoomId, destRoom.id, { mode: this.routeMode });
    if (!route) return null;

    this.currentRoute = route;
    this.activeStepIdx = 0;
    this.followMode = Boolean(options.enterFollow);

    const firstStep = route.steps[0] || null;
    this.mapEngine.setRoute(route, firstStep);

    const list = this.q('steps-list');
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
      this.setFloor(this.activeFloor, { resetZoom: false });
    }

    this.updateFooter();
    return route;
  }

  goToStep(idx) {
    if (!this.currentRoute || !this.currentRoute.steps.length) return;
    const steps = this.currentRoute.steps;
    this.activeStepIdx = Math.max(0, Math.min(idx, steps.length - 1));
    const step = steps[this.activeStepIdx];

    const targetFloor = step.toFloor && step.kind !== 'elevator' && step.kind !== 'stairs'
      ? step.toFloor
      : step.floor;
    if (this.activeFloor !== targetFloor) {
      this.setFloor(targetFloor, { resetZoom: true });
    }
    this.mapEngine.setActiveStep(step);

    const focusNode = step.endNode && step.endNode.floor === this.activeFloor ? step.endNode : step.node;
    if (focusNode && focusNode.floor === this.activeFloor) {
      this.mapEngine.focusPoint(focusNode.x, focusNode.z, 1.5);
    }

    this.updateFooter();
  }

  updateFooter() {
    const idleEl = this.q('panel-idle');
    const destEl = this.q('panel-dest');
    const followEl = this.q('panel-follow');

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

      this.q('follow-dest').textContent = this.selectedRoom.name;
      this.q('follow-floors').textContent = `${formatFloorLabel(this.activeFloor)} → ${formatFloorLabel(this.selectedRoom.floor)}`;
      this.q('progress-fill').style.width = `${pct}%`;
      this.q('follow-cur-floor').textContent = formatFloorLabel(step.floor);
      this.q('follow-counter').textContent = `Step ${this.activeStepIdx + 1} of ${steps.length}`;
      this.q('follow-instruction').textContent = step.instruction;

      this.q('follow-prev').disabled = this.activeStepIdx === 0;
      this.q('follow-next').disabled = this.activeStepIdx >= steps.length - 1;

      this.hostEl.querySelectorAll('.vu2d-step-li').forEach((li, i) => {
        li.classList.toggle('active', i === this.activeStepIdx);
      });
    } else {
      idleEl.hidden = true;
      destEl.hidden = false;
      followEl.hidden = true;

      const rm = this.selectedRoom;
      this.q('dest-badge').textContent = `${formatFloorLabel(rm.floor)}${rm.room && rm.room !== '—' ? ` · ${rm.room}` : ''}`;
      this.q('dest-name').textContent = rm.name;
      this.q('dest-desc').textContent = rm.directionsText || '';
      this.q('btn-follow').disabled = rm.id === this.startRoomId;
    }

    this.updatePinnedPill();
  }

  cancelNavigation() {
    this.selectedRoom = null;
    this.currentRoute = null;
    this.activeStepIdx = 0;
    this.followMode = false;

    if (this.mapEngine) {
      this.mapEngine.clearRouteAndSelection();
    }
    const searchInput = this.q('search-input');
    const clearBtn = this.q('search-clear');
    const results = this.q('search-results');
    const stepsList = this.q('steps-list');
    if (searchInput) searchInput.value = '';
    if (clearBtn) clearBtn.hidden = true;
    if (results) {
      results.innerHTML = '';
      results.hidden = true;
    }
    if (stepsList) {
      stepsList.innerHTML = '';
      stepsList.hidden = true;
    }
    this.setFloor(this.activeFloor, { resetZoom: false });
    this.updateFooter();
  }

  dispose() {
    if (this.mapEngine) this.mapEngine.dispose();
  }
}
