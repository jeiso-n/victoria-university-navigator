// Shared Professional SVG Iconography & Complete Map Legend / Map Key Module
// Single source of truth for:
// - Lucide-style Sun / Moon theme toggle SVG icons (zero text words, zero emojis)
// - Complete, accurately audited Map Legend categories matching js/2d/svg-map-engine.js
// - Reusable Desktop Collapsible Map Legend Panel & Mobile Accessible Bottom-Sheet Modal
// Zero Three.js dependency.

export const LUCIDE_SUN_SVG = `
<svg class="vu-theme-icon vu-icon-sun" data-icon="sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="4"></circle>
  <path d="M12 2v2"></path>
  <path d="M12 20v2"></path>
  <path d="m4.93 4.93 1.41 1.41"></path>
  <path d="m17.66 17.66 1.41 1.41"></path>
  <path d="M2 12h2"></path>
  <path d="M20 12h2"></path>
  <path d="m6.34 17.66-1.41 1.41"></path>
  <path d="m19.07 4.93-1.41 1.41"></path>
</svg>`;

export const LUCIDE_MOON_SVG = `
<svg class="vu-theme-icon vu-icon-moon" data-icon="moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
</svg>`;

export const LUCIDE_LAYERS_SVG = `
<svg class="vu-ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
  <polyline points="2 17 12 22 22 17"></polyline>
  <polyline points="2 12 12 17 22 12"></polyline>
</svg>`;

export const LUCIDE_EXPAND_SVG = `
<svg class="vu-ui-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <polyline points="15 3 21 3 21 9"></polyline>
  <polyline points="9 21 3 21 3 15"></polyline>
  <line x1="21" y1="3" x2="14" y2="10"></line>
  <line x1="3" y1="21" x2="10" y2="14"></line>
</svg>`;

export const LUCIDE_SEARCH_SVG = `
<svg class="vu-ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <circle cx="11" cy="11" r="8"></circle>
  <path d="m21 21-4.3-4.3"></path>
</svg>`;

export const THEME_ICON_BUTTON_INNER = `
  <span class="vu-theme-icon-stack" aria-hidden="true">
    ${LUCIDE_SUN_SVG}
    ${LUCIDE_MOON_SVG}
  </span>
`;

/**
 * Updates any theme toggle button to render the Sun/Moon icon state cleanly with
 * accessible labels, tooltip, aria-pressed state, and zero text words.
 * Requirement:
 *  - Light theme active -> Sun icon visible
 *  - Dark theme active  -> Moon icon visible
 */
export function syncThemeToggleButton(btn, isDark) {
  if (!btn) return;
  if (!btn.querySelector('.vu-theme-icon-stack')) {
    btn.innerHTML = THEME_ICON_BUTTON_INNER;
  }
  const activeIcon = isDark ? 'moon' : 'sun';
  const label = isDark
    ? 'Dark theme active. Switch to Light theme'
    : 'Light theme active. Switch to Dark theme';
  btn.classList.toggle('is-dark', Boolean(isDark));
  btn.setAttribute('data-theme-icon', activeIcon);
  btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', isDark ? 'Switch to Light theme' : 'Switch to Dark theme');
}

// Audited directly against CATEGORY_STYLE & SVG rendering layers in js/2d/svg-map-engine.js
export const MAP_LEGEND_SECTIONS = [
  {
    id: 'navigation',
    title: 'Navigation & Route Indicators',
    note: 'Symbols shown while selecting destinations or following step-by-step directions.',
    items: [
      {
        id: 'selected-room',
        label: 'Selected Room',
        desc: 'Currently highlighted room boundary & warm tint.',
        visual: `<svg viewBox="0 0 32 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="2" width="28" height="18" rx="4" class="vu-leg-swatch-selected" stroke-width="2.4"/>
          <text x="16" y="14" text-anchor="middle" font-size="8" font-weight="800" class="vu-leg-txt-selected">SEL</text>
        </svg>`,
      },
      {
        id: 'destination-pin',
        label: 'Destination Pin',
        desc: 'Target room entrance beacon & dashed doorway ring.',
        visual: `<svg viewBox="0 0 32 24" class="vu-leg-svg" aria-hidden="true">
          <circle cx="16" cy="19" r="3.5" fill="rgba(255,103,31,0.22)" stroke="#ff671f" stroke-width="1.2" stroke-dasharray="2 1.5"/>
          <path d="M16 19 C11 13.8 10 10.6 10 7.8 A6 6 0 1 1 22 7.8 C22 10.6 21 13.8 16 19 Z" fill="#ff671f" stroke="#ffffff" stroke-width="1.2"/>
          <circle cx="16" cy="7.8" r="2.2" fill="#ffffff"/>
        </svg>`,
      },
      {
        id: 'start-marker',
        label: 'Starting Point (S)',
        desc: 'Origin point where your walking route begins.',
        visual: `<svg viewBox="0 0 32 22" class="vu-leg-svg" aria-hidden="true">
          <circle cx="16" cy="11" r="9.5" fill="#10b981" opacity="0.28"/>
          <circle cx="16" cy="11" r="6.8" fill="#059669" stroke="#ffffff" stroke-width="1.5"/>
          <text x="16" y="13.8" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffffff">S</text>
        </svg>`,
      },
      {
        id: 'route-line',
        label: 'Route Line & Arrows',
        desc: 'Animated corridor path and cyan directional arrows showing travel direction.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <line x1="2" y1="11" x2="34" y2="11" stroke="rgba(2,132,199,0.28)" stroke-width="6" stroke-linecap="round"/>
          <line x1="2" y1="11" x2="34" y2="11" class="vu-leg-route-stroke" stroke-width="2.6" stroke-dasharray="5 3" stroke-linecap="round"/>
          <path d="M14 7.5 L22 11 L14 14.5 L16.5 11 Z" fill="#00f5d4" stroke="#0f172a" stroke-width="0.9"/>
        </svg>`,
      },
      {
        id: 'active-step',
        label: 'Active Follow Step',
        desc: 'Solid orange segment & focus marker for your current guided step.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <line x1="3" y1="11" x2="25" y2="11" stroke="#ff671f" stroke-width="3.6" stroke-linecap="round"/>
          <circle cx="27" cy="11" r="6" fill="rgba(255,103,31,0.24)" stroke="#ff671f" stroke-width="1.3"/>
          <circle cx="27" cy="11" r="3" fill="#ff671f" stroke="#ffffff" stroke-width="1.1"/>
        </svg>`,
      },
      {
        id: 'floor-transition',
        label: 'Floor Transition Badge',
        desc: 'Indicates where to take an elevator or stairs to another level.',
        visual: `<svg viewBox="0 0 38 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="3" width="34" height="16" rx="6" fill="#7c3aed" stroke="#ffffff" stroke-width="1.2"/>
          <text x="19" y="13.8" text-anchor="middle" font-size="7.2" font-weight="800" fill="#ffffff">Lift ↑</text>
        </svg>`,
      },
    ],
  },
  {
    id: 'structure',
    title: 'Building Access, Vertical Core & Status',
    note: 'Core circulation points, doors, entrances, and building notices.',
    items: [
      {
        id: 'elevators',
        label: 'Elevators (LIFTS)',
        desc: 'Central dual-elevator core serving Basement 2 through Floor 9.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="2" width="15" height="18" rx="2.5" fill="#9333ea" stroke="#6b21a8" stroke-width="1.3"/>
          <rect x="19" y="2" width="15" height="18" rx="2.5" fill="#9333ea" stroke="#6b21a8" stroke-width="1.3"/>
          <text x="18" y="13.5" text-anchor="middle" font-size="6.8" font-weight="800" fill="#ffffff">LIFTS</text>
        </svg>`,
      },
      {
        id: 'stairs-up',
        label: 'Staircase Up (UP ↑)',
        desc: 'Right-hand staircase beside elevators leading up to the next floor.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="2" width="32" height="18" rx="3" class="vu-leg-stair-up" stroke-width="1.5"/>
          <line x1="6" y1="7" x2="18" y2="7" class="vu-leg-tread" stroke-width="1.2"/>
          <line x1="6" y1="11" x2="18" y2="11" class="vu-leg-tread" stroke-width="1.2"/>
          <line x1="6" y1="15" x2="18" y2="15" class="vu-leg-tread" stroke-width="1.2"/>
          <text x="26" y="13.5" text-anchor="middle" font-size="7" font-weight="800" class="vu-leg-stair-up-txt">↑</text>
        </svg>`,
      },
      {
        id: 'stairs-down',
        label: 'Staircase Down (↓ DN)',
        desc: 'Left-hand staircase beside elevators leading down to the floor below.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="2" width="32" height="18" rx="3" class="vu-leg-stair-dn" stroke-width="1.5"/>
          <line x1="6" y1="7" x2="18" y2="7" class="vu-leg-tread" stroke-width="1.2"/>
          <line x1="6" y1="11" x2="18" y2="11" class="vu-leg-tread" stroke-width="1.2"/>
          <line x1="6" y1="15" x2="18" y2="15" class="vu-leg-tread" stroke-width="1.2"/>
          <text x="26" y="13.5" text-anchor="middle" font-size="7" font-weight="800" class="vu-leg-stair-dn-txt">↓</text>
        </svg>`,
      },
      {
        id: 'restrooms',
        label: 'Restrooms (WC)',
        desc: 'Public washrooms & toilets across mapped floors.',
        visual: `<svg viewBox="0 0 32 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="2" width="28" height="18" rx="4" class="vu-leg-cat vu-leg-cat-restroom" stroke-width="1.8"/>
          <text x="16" y="14" text-anchor="middle" font-size="8.2" font-weight="800" class="vu-leg-txt-restroom">WC</text>
        </svg>`,
      },
      {
        id: 'entrance',
        label: 'Main Entrance (▲ IN)',
        desc: 'Primary Ground Floor entry between Marketing Office & Pharmacy.',
        visual: `<svg viewBox="0 0 38 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="3" width="34" height="16" rx="4" fill="#059669"/>
          <text x="19" y="13.8" text-anchor="middle" font-size="7.4" font-weight="800" fill="#ffffff">▲ IN</text>
        </svg>`,
      },
      {
        id: 'exit',
        label: 'Building Exit (▼ EXIT)',
        desc: 'Ground Floor South-East exit portal.',
        visual: `<svg viewBox="0 0 38 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2" y="3" width="34" height="16" rx="4" fill="#e11d48"/>
          <text x="19" y="13.8" text-anchor="middle" font-size="6.8" font-weight="800" fill="#ffffff">▼ EXIT</text>
        </svg>`,
      },
      {
        id: 'doorway',
        label: 'Doorway & Entry Point',
        desc: 'Blue wall gap & dot marking room entrance doors.',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <line x1="2" y1="11" x2="11" y2="11" class="vu-leg-wall" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="12" y1="11" x2="24" y2="11" class="vu-leg-door" stroke-width="3" stroke-linecap="round"/>
          <line x1="25" y1="11" x2="34" y2="11" class="vu-leg-wall" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="18" cy="11" r="3" class="vu-leg-door-dot" stroke="#ffffff" stroke-width="1"/>
        </svg>`,
      },
      {
        id: 'construction',
        label: 'Under Renovation',
        desc: 'Amber dashed zone indicating active upgrades (Floor 4 Pharmacy).',
        visual: `<svg viewBox="0 0 36 22" class="vu-leg-svg" aria-hidden="true">
          <rect x="2.5" y="2.5" width="31" height="17" rx="4" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="4 2.5"/>
          <text x="18" y="13.8" text-anchor="middle" font-size="7" font-weight="800" fill="#d97706">WORK</text>
        </svg>`,
      },
    ],
  },
  {
    id: 'rooms',
    title: 'Room Colors (Category-Coded by Space Type)',
    note: 'Room fills indicate functional category rather than floor level.',
    items: [
      {
        id: 'cat-office',
        label: 'Offices & Administration',
        desc: 'Faculty offices, Student Support, Deans, Marketing & Registry.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-office" aria-hidden="true">OFF</span>`,
      },
      {
        id: 'cat-study',
        label: 'Study Rooms & Library',
        desc: 'Lecture & study rooms, University Library & Silent Rooms.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-study" aria-hidden="true">STD</span>`,
      },
      {
        id: 'cat-lab',
        label: 'Laboratories & Computing',
        desc: 'ICT Labs, Mechanical, Science, Anatomy, Nutrition & Skills Labs.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-lab" aria-hidden="true">LAB</span>`,
      },
      {
        id: 'cat-meeting',
        label: 'Boardrooms & Meetings',
        desc: 'Boardrooms 1–3, Law Boardroom & Meeting Rooms.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-meeting" aria-hidden="true">MTG</span>`,
      },
      {
        id: 'cat-medical',
        label: 'Medical & Pharmacy',
        desc: 'Sick Bay (Floor 3) and Ground Floor Pharmacy.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-medical" aria-hidden="true">MED</span>`,
      },
      {
        id: 'cat-social',
        label: 'Cafeteria & Dining',
        desc: 'Floor 9 Cafeteria & social spaces.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-social" aria-hidden="true">CAF</span>`,
      },
      {
        id: 'cat-studio',
        label: 'Studios & Creative',
        desc: 'Dance, Music, Film/Sound & Multimedia Studios.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-studio" aria-hidden="true">STU</span>`,
      },
      {
        id: 'cat-facility',
        label: 'Campus Services',
        desc: 'Reception, Stationery Shop, Art Gallery & Law Clinic.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-facility" aria-hidden="true">SVC</span>`,
      },
      {
        id: 'cat-utility',
        label: 'Utility & Storage',
        desc: 'Server Room, Storage & support spaces.',
        visual: `<span class="vu-leg-cat-pill vu-leg-cat-utility" aria-hidden="true">UTL</span>`,
      },
    ],
  },
];

export function renderLegendSectionsHtml() {
  return MAP_LEGEND_SECTIONS.map(sec => `
    <section class="vu-legend-group" data-legend-group="${sec.id}">
      <h4 class="vu-legend-group-title">${sec.title}</h4>
      <p class="vu-legend-group-note">${sec.note}</p>
      <ul class="vu-legend-list">
        ${sec.items.map(item => `
          <li class="vu-legend-row" data-legend-item="${item.id}">
            <span class="vu-legend-visual">${item.visual}</span>
            <span class="vu-legend-copy">
              <strong>${item.label}</strong>
              <span>${item.desc}</span>
            </span>
          </li>
        `).join('')}
      </ul>
    </section>
  `).join('');
}

let sharedLegendModal = null;

/**
 * Opens the shared, accessible Map Key bottom sheet / modal without interrupting
 * any active navigation state, selected floor, or route.
 */
export function openMapLegendSheet(triggerEl = null) {
  if (!sharedLegendModal) {
    const backdrop = document.createElement('div');
    backdrop.id = 'vu-legend-modal';
    backdrop.className = 'vu-legend-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'vu-legend-modal-title');
    backdrop.hidden = true;

    backdrop.innerHTML = `
      <div class="vu-legend-backdrop" data-close-legend="true"></div>
      <div class="vu-legend-sheet" tabindex="-1">
        <div class="vu-legend-sheet-handle" aria-hidden="true"><span></span></div>
        <div class="vu-legend-sheet-header">
          <div class="vu-legend-sheet-title-wrap">
            <span class="vu-legend-title-ico">${LUCIDE_LAYERS_SVG}</span>
            <div>
              <h3 id="vu-legend-modal-title">Map Key &amp; Legend</h3>
              <p>Symbols, room color categories &amp; route markers</p>
            </div>
          </div>
          <button type="button" class="vu-legend-close-btn" id="vu-legend-close-btn" aria-label="Close Map Key">&times;</button>
        </div>
        <div class="vu-legend-sheet-body">
          ${renderLegendSectionsHtml()}
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const closeModal = () => {
      backdrop.classList.remove('open');
      backdrop.hidden = true;
      if (sharedLegendModal && sharedLegendModal.lastTrigger && typeof sharedLegendModal.lastTrigger.focus === 'function') {
        sharedLegendModal.lastTrigger.focus();
      }
    };

    backdrop.querySelector('[data-close-legend]').addEventListener('click', closeModal);
    backdrop.querySelector('#vu-legend-close-btn').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.hidden) {
        closeModal();
      }
    });

    sharedLegendModal = { el: backdrop, close: closeModal, lastTrigger: null };
  }

  sharedLegendModal.lastTrigger = triggerEl || document.activeElement;
  sharedLegendModal.el.hidden = false;
  // Ensure open class applies smoothly
  requestAnimationFrame(() => {
    sharedLegendModal.el.classList.add('open');
    const closeBtn = sharedLegendModal.el.querySelector('#vu-legend-close-btn');
    if (closeBtn) closeBtn.focus();
  });
  return sharedLegendModal;
}

export function closeMapLegendSheet() {
  if (sharedLegendModal) sharedLegendModal.close();
}
