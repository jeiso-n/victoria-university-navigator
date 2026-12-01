/* ===========================================
   VU Navigator – Enhanced Script
   =========================================== */

// ─── ROOM DATABASE ───────────────────────────────────────────────
const ROOM_DB = [
  // Basement 2
  { id:'room-b201', room:'B201', name:'Free Study Room',      floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b201' },
  { id:'dance',     room:'B202', name:'Dance Studio',         floor:'B2', floorClass:'basement', anchor:'../directions.html#dance' },
  { id:'room-b203', room:'B203', name:'Dance Studio (B203)',  floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b203' },
  { id:'room-b204', room:'B204', name:'Free Study Room',      floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b204' },
  { id:'room-b205', room:'B205', name:'Free Study Room',      floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b205' },
  { id:'room-b206', room:'B206', name:'Free Study Room',      floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b206' },
  { id:'custome',   room:'B207', name:'Changing / Costume Room', floor:'B2', floorClass:'basement', anchor:'../directions.html#custome' },
  { id:'music',     room:'B208', name:'Music Room',           floor:'B2', floorClass:'basement', anchor:'../directions.html#music' },
  { id:'mechanical-lab', room:'B209', name:'Mechanical Lab',  floor:'B2', floorClass:'basement', anchor:'../directions.html#mechanical-lab' },
  { id:'room-b210', room:'B210', name:'Free Study Room',      floor:'B2', floorClass:'basement', anchor:'../directions.html#room-b210' },
  // Basement 1
  { id:'room-b101', room:'B101', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b101' },
  { id:'room-b102', room:'B102', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b102' },
  { id:'room-b103', room:'B103', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b103' },
  { id:'staff',     room:'B104', name:"Staff Office",         floor:'B1', floorClass:'basement', anchor:'../directions.html#staff' },
  { id:'registration', room:'B105', name:'Registration Office', floor:'B1', floorClass:'basement', anchor:'../directions.html#registration' },
  { id:'room-b106', room:'B106', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b106' },
  { id:'principal-office', room:'B107', name:"Principal's Office", floor:'B1', floorClass:'basement', anchor:'../directions.html#principal-office' },
  { id:'room-b108', room:'B108', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b108', aliases:['b118'] },
  { id:'room-b109', room:'B109', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b109' },
  { id:'room-b110', room:'B110', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b110' },
  { id:'room-b111', room:'B111', name:'Study Room',           floor:'B1', floorClass:'basement', anchor:'../directions.html#room-b111' },
  { id:'room-b112', room:'B112', name:'Study Room (B112)',    floor:'B1', floorClass:'basement', anchor:'../floors/floor-b1.html' },
  // Ground Floor
  { id:'main-entrance', room:'Main Entrance', name:'Main Entrance', floor:'G', floorClass:'ground', anchor:'../floors/floor-g.html', aliases:['main entrance', 'main gate', 'entrance', 'lobby'] },
  { id:'ground-exit',   room:'Exit',          name:'Exit',          floor:'G', floorClass:'ground', anchor:'../floors/floor-g.html', aliases:['exit', 'ground exit', 'building exit', 'way out', 'south exit'] },
  { id:'reception',   room:'Reception', name:'Reception',              floor:'G', floorClass:'ground', anchor:'../directions.html#reception' },
  { id:'art-gallery', room:'G01',       name:'Art Gallery',            floor:'G', floorClass:'ground', anchor:'../directions.html#art-gallery' },
  { id:'student-support-office', room:'G02', name:'Student Support Office', floor:'G', floorClass:'ground', anchor:'../directions.html#student-support-office' },
  { id:'marketing-office', room:'G03',  name:'Marketing Office',       floor:'G', floorClass:'ground', anchor:'../directions.html#marketing-office' },
  { id:'cooperative-education-office', room:'G04', name:'Co-operative Education Office (CEO)', floor:'G', floorClass:'ground', anchor:'../directions.html#cooperative-education-office' },
  { id:'university-administrator', room:'G05', name:'University Administrator', floor:'G', floorClass:'ground', anchor:'../directions.html#university-administrator' },
  { id:'vu-law-clinic', room:'G06',     name:'VU Law Clinic',          floor:'G', floorClass:'ground', anchor:'../directions.html#vu-law-clinic' },
  { id:'restroom-g',  room:'Restroom',  name:'Ground Floor Restrooms (Toilets)', floor:'G', floorClass:'ground', anchor:'../floors/floor-g.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'mens toilets'] },
  // Floor 1
  { id:'room-101', room:'101', name:'Staff Office', floor:'1', anchor:'../directions.html#room-101' },
  { id:'room-102', room:'102', name:'Staff Office', floor:'1', anchor:'../directions.html#room-102' },
  { id:'room-103', room:'103', name:'Staff Office', floor:'1', anchor:'../directions.html#room-103' },
  { id:'room-104', room:'104', name:'Staff Office', floor:'1', anchor:'../directions.html#room-104' },
  { id:'room-105', room:'105', name:'Staff Office', floor:'1', anchor:'../directions.html#room-105' },
  { id:'room-106', room:'106', name:'Staff Office', floor:'1', anchor:'../directions.html#room-106' },
  { id:'room-107', room:'107', name:'Staff Office', floor:'1', anchor:'../directions.html#room-107' },
  { id:'room-108', room:'108', name:'Staff Office', floor:'1', anchor:'../directions.html#room-108' },
  { id:'room-109', room:'109', name:'Staff Office', floor:'1', anchor:'../directions.html#room-109' },
  { id:'room-110', room:'110', name:'Staff Office', floor:'1', anchor:'../directions.html#room-110' },
  { id:'room-111', room:'111', name:'Staff Office', floor:'1', anchor:'../directions.html#room-111' },
  { id:'room-112', room:'112', name:'Staff Office', floor:'1', anchor:'../directions.html#room-112' },
  { id:'room-113', room:'113', name:'Staff Office', floor:'1', anchor:'../directions.html#room-113' },
  { id:'room-114', room:'114', name:'Staff Office', floor:'1', anchor:'../directions.html#room-114' },
  { id:'room-115', room:'115', name:'Study Room', floor:'1', anchor:'../directions.html#room-115' },
  { id:'room-116', room:'116', name:'Study Room', floor:'1', anchor:'../directions.html#room-116' },
  { id:'room-117', room:'117', name:'Study Room', floor:'1', anchor:'../directions.html#room-117' },
  { id:'room-118', room:'118', name:'Study Room', floor:'1', anchor:'../directions.html#room-118' },
  { id:'room-119', room:'119', name:'Study Room', floor:'1', anchor:'../directions.html#room-119' },
  { id:'room-120', room:'120', name:'Study Room', floor:'1', anchor:'../directions.html#room-120' },
  { id:'room-121', room:'121', name:'Study Room', floor:'1', anchor:'../directions.html#room-121' },
  { id:'room-122', room:'122', name:'Study Room', floor:'1', anchor:'../directions.html#room-122' },
  { id:'room-123', room:'123', name:'Study Room', floor:'1', anchor:'../directions.html#room-123' },
  { id:'room-124', room:'124', name:'Study Room', floor:'1', anchor:'../directions.html#room-124' },
  { id:'room-125', room:'125', name:'Study Room', floor:'1', anchor:'../directions.html#room-125' },
  { id:'room-127', room:'127', name:'Study Room', floor:'1', anchor:'../directions.html#room-127' },
  { id:'boardroom-1', room:'—', name:'Boardroom 1', aliases:['boardroom 1', 'board room 1', 'room 207', '207'], floor:'1', anchor:'../directions.html#boardroom-1' },
  { id:'boardroom-2', room:'—', name:'Boardroom 2', aliases:['boardroom 2', 'board room 2', 'room 208', '208'], floor:'1', anchor:'../directions.html#boardroom-2' },
  { id:'boardroom-3', room:'—', name:'Boardroom 3', aliases:['boardroom 3', 'board room 3', 'room 209', '209'], floor:'1', anchor:'../directions.html#boardroom-3' },
  { id:'restroom-1',  room:'Restroom', name:'Floor 1 Restrooms (Toilets)', floor:'1', anchor:'../floors/floor-1.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'ladies toilets', 'mens toilets'] },
  // Floor 2
  { id:'cosmetic-lab', room:'201', name:'Cosmetic Lab',    floor:'2', anchor:'../directions.html#cosmetic-lab' },
  { id:'ict-lab-1',    room:'202', name:'ICT Lab 1',       floor:'2', anchor:'../directions.html#ICT-Lab-1', aliases:['ict-lab-1', 'room-202'] },
  { id:'room-203',     room:'203', name:'Study Room',      floor:'2', anchor:'../directions.html#room-203' },
  { id:'room-204',     room:'204', name:'Study Room',      floor:'2', anchor:'../directions.html#room-204' },
  { id:'room-205',     room:'205', name:'Study Room',      floor:'2', anchor:'../directions.html#room-205' },
  { id:'room-206',     room:'206', name:'Study Room',      floor:'2', anchor:'../directions.html#room-206' },
  { id:'ict-lab-2',    room:'ICT-2', name:'ICT Lab 2',     floor:'2', anchor:'../floors/floor-2.html', aliases:['ict lab 2', 'ict-lab2'] },
  { id:'room-210',     room:'210', name:'Storage Room',    floor:'2', anchor:'../directions.html#room-210' },
  { id:'restroom-2',   room:'Restroom', name:'Floor 2 Restrooms (Toilets)', floor:'2', anchor:'../floors/floor-2.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms'] },
  // Floor 3
  { id:'room-301', room:'301', name:'Study Room',                    floor:'3', anchor:'../directions.html#room-301' },
  { id:'room-302', room:'302', name:'Public Health Laboratory',      floor:'3', anchor:'../directions.html#room-302' },
  { id:'room-303', room:'303', name:'H.O.D Food & Nutrition',        floor:'3', anchor:'../directions.html#room-303' },
  { id:'room-304', room:'304', name:'Pharmacy Department Units',     floor:'3', anchor:'../directions.html#room-304' },
  { id:'room-305', room:'305', name:'H.O.D Pharmacy',               floor:'3', anchor:'../directions.html#room-305' },
  { id:'room-306', room:'306', name:'Dean Faculty of Health Science',floor:'3', anchor:'../directions.html#room-306' },
  { id:'sick-bay', room:'307', name:'Sick Bay',                      floor:'3', anchor:'../directions.html#sick-bay' },
  { id:'room-308', room:'308', name:'H.O.D Nursing & Midwifery',    floor:'3', anchor:'../directions.html#room-308' },
  { id:'anatomy-lab',   room:'—',  name:'Anatomy Laboratory',       floor:'3', anchor:'../directions.html#anatomy-lab' },
  { id:'nutrition-lab', room:'—',  name:'Nutrition Laboratory',     floor:'3', anchor:'../directions.html#nutrition-lab' },
  { id:'skills-lab',    room:'—',  name:'Skills Laboratory',        floor:'3', anchor:'../directions.html#skills-lab' },
  { id:'art-room',      room:'—',  name:'Art Room',                 floor:'3', anchor:'../directions.html#art-room' },
  // Floor 4
  { id:'floor-4-pharmacy', room:'Floor 4', name:'Department of Pharmacy (Under Renovation)', aliases:['floor 4', 'pharmacy floor 4'], floor:'4', anchor:'../floors/floor-4.html' },
  // Floor 5
  { id:'room-501', room:'501', name:'Laboratory 1',              floor:'5', anchor:'../directions.html#room-501' },
  { id:'room-502', room:'502', name:'Laboratory 2',              floor:'5', anchor:'../directions.html#room-502' },
  { id:'engineering-graphics-design', room:'503', name:'Engineering & Graphics Design', floor:'5', anchor:'../directions.html#engineering-graphics-design' },
  { id:'restroom-5', room:'Restroom', name:'Floor 5 Restrooms (Toilets)', floor:'5', anchor:'../floors/floor-5.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms'] },
  // Floor 6
  { id:'room-601',        room:'6-01', name:'Study Room 6-01',                 floor:'6', anchor:'../directions.html#room-601', aliases:['601', '60-1'] },
  { id:'room-602',        room:'6-02', name:'Study Room 6-02',                 floor:'6', anchor:'../directions.html#room-602', aliases:['602', '60-2'] },
  { id:'room-603',        room:'6-03', name:'Study Room 6-03',                 floor:'6', anchor:'../directions.html#room-603', aliases:['603', '60-3'] },
  { id:'room-604',        room:'6-04', name:'Study Room 6-04',                 floor:'6', anchor:'../directions.html#room-604', aliases:['604', '60-4'] },
  { id:'room-605',        room:'6-05', name:'Study Room 6-05',                 floor:'6', anchor:'../directions.html#room-605', aliases:['605', '60-5'] },
  { id:'room-606',        room:'6-06', name:'Study Room 6-06',                 floor:'6', anchor:'../directions.html#room-606', aliases:['606', '60-06'] },
  { id:'guild-office',    room:'6-07', name:'Guild Office',                    floor:'6', anchor:'../directions.html#guild-office' },
  { id:'server',          room:'6-09', name:'Server Room',                     floor:'6', anchor:'../directions.html#server' },
  { id:'computer-lab-1',  room:'6-08', name:'Computer Lab 1',                  floor:'6', anchor:'../directions.html#computer-lab-1' },
  { id:'dean-institute',  room:'6-10', name:'Dean Institute',                  floor:'6', anchor:'../directions.html#dean-institute' },
  { id: 'executive-assistant', room:'6-11', name:'Executive Assistant & H.O.D Education', floor:'6', anchor:'../directions.html#executive-assistant' },
  { id:'restroom-6',      room:'Restroom', name:'Floor 6 Restrooms (Washrooms)', floor:'6', anchor:'../floors/floor-6.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'wash'] },
  // Floor 7
  { id:'room-701',  room:'7-01', name:'Multimedia Studio',            floor:'7', anchor:'../directions.html#room-701' },
  { id:'room-702',  room:'7-02', name:'Film / Sound Studio',          floor:'7', anchor:'../directions.html#room-702' },
  { id:'hod-film-production', room:'—', name:'H.O.D TV Radio & Film Production', floor:'7', anchor:'../directions.html#hod-film-production' },
  { id:'room-703',  room:'7-03', name:'Moot Court',                   floor:'7', anchor:'../directions.html#room-703' },
  { id:'room-704',  room:'7-04', name:'Room 7-04',                    floor:'7', anchor:'../directions.html#room-704' },
  { id:'room-705',  room:'7-05', name:'Room 7-05',                    floor:'7', anchor:'../directions.html#room-705' },
  { id:'room-706',  room:'7-06', name:'Room 7-06',                    floor:'7', anchor:'../directions.html#room-706' },
  { id:'room-708',  room:'7-08', name:'Law School Board Room & Staff Lounge', floor:'7', anchor:'../directions.html#room-708' },
  { id:'office-registrar-law',  room:'—', name:'Office of Registrar – School of Law', floor:'7', anchor:'../directions.html#office-registrar-law' },
  { id:'office-associate-dean', room:'—', name:'Office of Associate Dean',   floor:'7', anchor:'../directions.html#office-associate-dean' },
  { id:'office-dean',           room:'—', name:'Office of the Dean',         floor:'7', anchor:'../directions.html#office-dean' },
  { id:'restroom-7',            room:'Restroom', name:'Floor 7 Restrooms (Toilets)', floor:'7', anchor:'../floors/floor-7.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'rest rooms'] },
  // Floor 8
  { id:'room-801', room:'8-01', name:'Room 8-01', floor:'8', anchor:'../directions.html#room-801' },
  { id:'room-802', room:'8-02', name:'Room 8-02', floor:'8', anchor:'../directions.html#room-802' },
  { id:'room-803', room:'8-03', name:'Room 8-03', floor:'8', anchor:'../directions.html#room-803' },
  { id:'room-804', room:'8-04', name:'Room 8-04', floor:'8', anchor:'../directions.html#room-804' },
  { id:'room-805', room:'8-05', name:'Room 8-05', floor:'8', anchor:'../directions.html#room-805' },
  { id:'room-806', room:'8-06', name:'Room 8-06', floor:'8', anchor:'../directions.html#room-806' },
  { id:'room-807', room:'8-07', name:'Room 8-07', floor:'8', anchor:'../directions.html#room-807' },
  { id:'room-808', room:'8-08', name:'Room 8-08', floor:'8', anchor:'../directions.html#room-808' },
  { id:'room-810', room:'8-10', name:'Room 8-10', floor:'8', anchor:'../directions.html#room-810' },
  { id:'vice-chancellor',  room:'—', name:"Vice Chancellor's Coordination Office", floor:'8', anchor:'../directions.html#vice-chancellor' },
  { id:'quality-assurance',room:'—', name:'Quality Assurance Office',       floor:'8', anchor:'../directions.html#quality-assurance' },
  { id:'restroom-8',       room:'Restroom', name:'Floor 8 Restrooms (Toilets)', floor:'8', anchor:'../floors/floor-8.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'ladies toilets', 'men toilets'] },
  // Floor 9
  { id:'cafeteria',     room:'901', name:'Cafeteria', aliases:['cafe', 'café', 'canteen', 'dining'], floor:'9', anchor:'../directions.html#cafeteria' },
  { id:'room-902',      room:'902', name:'Library',            floor:'9', anchor:'../directions.html#room-902' },
  { id:'computer-lab-2',room:'903', name:'Editing Suite/ Computer lab 2', aliases:['Editting Suite/ Computer lab 2', 'Editing Suite', 'Editting Suite', 'Computer Lab 2', 'Computer lab 2'], floor:'9', anchor:'../directions.html#computer-lab-2' },
  { id:'room-904',      room:'904', name:'IT Room',            floor:'9', anchor:'../directions.html#room-904' },
  { id:'room-905',      room:'905', name:'Silent Room 1',      floor:'9', anchor:'../directions.html#room-905' },
  { id:'room-906',      room:'906', name:'Silent Room 2',      floor:'9', anchor:'../directions.html#room-906' },
  { id:'room-907',      room:'907', name:'Law Society Office', floor:'9', anchor:'../directions.html#room-907' },
  { id:'room-908',      room:'908', name:'Program Administrators', floor:'9', anchor:'../directions.html#room-908' },
  { id:'room-909',      room:'909', name:'Meeting Room 1',     floor:'9', anchor:'../directions.html#room-909' },
  { id:'room-910',      room:'910', name:'Meeting Room 2',     floor:'9', anchor:'../directions.html#room-910' },
  { id:'restroom-9',    room:'Restroom', name:'Floor 9 Restrooms (Toilets)', floor:'9', anchor:'../floors/floor-9.html', aliases:['restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'womens toilets', 'mens toilets'] },
];

// ─── SEARCH ENGINE ────────────────────────────────────────────────
function bindSearchWidget(input, results, clearBtn = null) {
  if (!input || !results) return;

  let highlighted = -1;

  function floorLabel(r) {
    if (r.floor === 'B2') return 'Basement 2';
    if (r.floor === 'B1') return 'Basement 1';
    if (r.floor === 'G')  return 'Ground Floor';
    return `Floor ${r.floor}`;
  }

  function render(items) {
    highlighted = -1;
    if (!items.length) {
      results.innerHTML = '<div class="search-no-results">No rooms found. Try a room number or name.</div>';
      results.classList.add('open');
      return;
    }
    const isSubdir = window.location.pathname.includes('/floors/') || window.location.pathname.includes('\\floors\\');
    const targetBase = isSubdir ? '../directions.html' : './directions.html';
    results.innerHTML = items.slice(0, 12).map((r, i) => {
      let href = `${targetBase}#${r.id}`;
      if (r.anchor) {
        const cleanAnchor = r.anchor.replace(/^\.\.\//, '');
        href = isSubdir ? `../${cleanAnchor}` : `./${cleanAnchor}`;
      }
      const flName = floorLabel(r);
      return `
      <a class="search-result-item" href="${href}" data-idx="${i}" data-room-id="${r.id}">
        <span class="search-result-floor ${r.floorClass || ''}">${flName}</span>
        <div class="search-result-info">
          <div class="search-result-name">${r.name}</div>
          <div class="search-result-desc">${r.room && r.room !== '—' ? `Room ${r.room} · ` : ''}${flName}</div>
        </div>
        <span class="search-result-go">Go →</span>
      </a>`;
    }).join('');
    results.classList.add('open');
  }

  function normText(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/tt/g, 't');
  }

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (clearBtn) clearBtn.hidden = !q;
    if (!q) { results.classList.remove('open'); return; }
    const qNorm = normText(q);
    const matches = ROOM_DB.filter(r =>
      r.name.toLowerCase().includes(q) ||
      normText(r.name).includes(qNorm) ||
      r.room.toLowerCase().includes(q) ||
      r.floor.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q) ||
      (r.aliases && r.aliases.some(a => a.toLowerCase().includes(q) || normText(a).includes(qNorm)))
    );
    render(matches);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.hidden = true;
      results.classList.remove('open');
      input.focus();
    });
  }

  // Keyboard navigation
  input.addEventListener('keydown', (e) => {
    const items = results.querySelectorAll('.search-result-item');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlighted = Math.min(highlighted + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle('highlighted', i === highlighted));
      if (items[highlighted]) items[highlighted].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlighted = Math.max(highlighted - 1, 0);
      items.forEach((el, i) => el.classList.toggle('highlighted', i === highlighted));
      if (items[highlighted]) items[highlighted].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      if (highlighted >= 0 && items[highlighted]) {
        items[highlighted].click();
      }
    } else if (e.key === 'Escape') {
      results.classList.remove('open');
    }
  });

  // Close when clicking outside or clicking an item
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrapper, .header-search-wrapper, .home-mobile-search')) {
      results.classList.remove('open');
    }
  });
  results.addEventListener('click', (e) => {
    const item = e.target.closest('.search-result-item');
    if (!item) return;
    results.classList.remove('open');
    // On mobile homepage search, open directly inside Interactive 2D Navigator for instant wayfinding
    if (
      input.id === 'homeMobileSearch' &&
      window.__VU_NAVIGATOR__ &&
      window.__VU_NAVIGATOR__.isMobileMode &&
      typeof window.__VU_NAVIGATOR__.openRoomById === 'function'
    ) {
      e.preventDefault();
      window.__VU_NAVIGATOR__.openRoomById(item.dataset.roomId);
    }
  });
}

function initSearch() {
  bindSearchWidget(
    document.getElementById('globalSearch'),
    document.getElementById('searchResults')
  );
  bindSearchWidget(
    document.getElementById('homeMobileSearch'),
    document.getElementById('homeMobileSearchResults'),
    document.getElementById('homeMobileSearchClear')
  );
}

// ─── MAP / LIST TOGGLE ────────────────────────────────────────────
function initToggle() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      const section = btn.closest('.floor-plan-section');
      if (!section) return;
      section.querySelectorAll('.toggle-btn').forEach(b => b.classList.toggle('active', b === btn));
      const map  = section.querySelector('.svg-map-container');
      const list = section.querySelector('.list-view');
      if (view === 'map') {
        if (map)  map.classList.remove('hidden');
        if (list) list.classList.add('hidden');
      } else {
        if (map)  map.classList.add('hidden');
        if (list) list.classList.remove('hidden');
      }
    });
  });
}

// ─── HIGHLIGHT CARD ON ANCHOR NAVIGATION ─────────────────────────
let _activeHighlight = null;
let _highlightObserver = null;

function clearActiveHighlight() {
  if (_activeHighlight) {
    _activeHighlight.classList.remove('highlighted');
    const cancelBtn = _activeHighlight.querySelector('.card-cancel-highlight');
    if (cancelBtn) cancelBtn.remove();
    _activeHighlight = null;
  }
  if (_highlightObserver) {
    _highlightObserver.disconnect();
    _highlightObserver = null;
  }
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

window.__VU_CLEAR_2D_SELECTION__ = clearActiveHighlight;

function triggerHighlight(hash) {
  if (!hash) return;
  const target = document.querySelector(hash);
  if (target && target.classList.contains('direction-card')) {
    if (_activeHighlight && _activeHighlight !== target) {
      clearActiveHighlight();
    }
    if (_highlightObserver) {
      _highlightObserver.disconnect();
      _highlightObserver = null;
    }

    target.classList.add('highlighted');
    if (!target.querySelector('.card-cancel-highlight')) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'card-cancel-highlight';
      clearBtn.textContent = '✕ Clear Selection';
      clearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearActiveHighlight();
      });
      target.appendChild(clearBtn);
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    _activeHighlight = target;

    // Remove highlight only when the card scrolls out of view
    _highlightObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) {
          clearActiveHighlight();
        }
      });
    }, { threshold: 0.05 });
    _highlightObserver.observe(target);
  }
}

function initAnchorHighlight() {
  if (window.location.hash) {
    setTimeout(() => triggerHighlight(window.location.hash), 200);
  }
  window.addEventListener('hashchange', () => {
    triggerHighlight(window.location.hash);
  });
}

// ─── LIGHTBOX ────────────────────────────────────────────────────
function initLightbox() {
  if (!document.querySelector('.lightbox')) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = '<button class="close" aria-label="Close">&times;</button><img src="" alt="Full screen view">';
    document.body.appendChild(lb);
  }
  const lightbox    = document.querySelector('.lightbox');
  const lightboxImg = lightbox.querySelector('img');
  const closeBtn    = lightbox.querySelector('.close');

  document.querySelectorAll('.room-image, .room-image2').forEach(img => {
    img.addEventListener('click', e => {
      e.stopPropagation();
      lightboxImg.src = img.src;
      lightbox.style.display = 'flex';
    });
  });

  const closeLightbox = () => {
    lightbox.style.display = 'none';
    lightboxImg.src = '';
  };
  lightbox.addEventListener('click', closeLightbox);
  closeBtn.addEventListener('click', e => { e.stopPropagation(); closeLightbox(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && lightbox.style.display === 'flex') closeLightbox();
  });
}

// ─── SCROLL FADE-IN ───────────────────────────────────────────────
function initFadeIn() {
  const els = document.querySelectorAll(
    '.direction-card, .room-card, .floor-heading, .quick-index, .directions-intro, .building-info, .hero-search-section, .floor-grid, .svg-map-container, .quick-actions-section, .action-card, .info-card, .facility-card'
  );
  els.forEach(el => el.classList.add('fade-up'));
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.fade-up').forEach(el => observer.observe(el));
}

// ─── MOBILE SIDE DRAWER ───────────────────────────────────────────
function initMobileDrawer() {
  const hamburger = document.getElementById('nav-hamburger');
  const drawer    = document.getElementById('nav-drawer');
  const overlay   = document.getElementById('nav-overlay');
  if (!hamburger || !drawer || !overlay) return;

  const OPEN_ICON  = '\u2630'; // ☰
  const CLOSE_ICON = '\u2715'; // ✕

  function openDrawer() {
    drawer.classList.add('open');
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    hamburger.setAttribute('aria-expanded', 'true');
    hamburger.innerHTML = CLOSE_ICON;
    hamburger.setAttribute('aria-label', 'Close navigation menu');
  }

  function closeDrawer() {
    drawer.classList.remove('open');
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.innerHTML = OPEN_ICON;
    hamburger.setAttribute('aria-label', 'Open navigation menu');
  }

  hamburger.addEventListener('click', () => {
    if (drawer.classList.contains('open')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  overlay.addEventListener('click', closeDrawer);

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('open')) {
      closeDrawer();
    }
  });

  // Close when any drawer link is clicked
  drawer.querySelectorAll('.nav-drawer-links a').forEach(link => {
    link.addEventListener('click', closeDrawer);
  });

  // Close button inside drawer header
  const closeBtn = drawer.querySelector('.nav-drawer-close');
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
}

// ─── BACK TO TOP BUTTON ───────────────────────────────────────────
function initBackToTop() {
  // Create the button
  const btn = document.createElement('button');
  btn.id = 'back-to-top';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = '↑';
  document.body.appendChild(btn);

  // Show/hide based on scroll position
  const SHOW_THRESHOLD = 400;
  function onScroll() {
    btn.classList.toggle('visible', window.scrollY > SHOW_THRESHOLD);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Scroll to top on click
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ─── BOOT ─────────────────────────────────────────────────────────
// ─── FLOOR MAP LINKS ON DIRECTION CARDS ──────────────────────────
function initFloorMapLinks() {
  // Only run on the directions page
  if (!document.querySelector('.direction-card')) return;

  // Map floor tag labels → floor page URL (relative to directions.html)
  const FLOOR_PAGES = {
    'B2':   'floors/floor-b2.html',
    'B1':   'floors/floor-b1.html',
    'G':    'floors/floor-g.html',
    '1':    'floors/floor-1.html',
    '2':    'floors/floor-2.html',
    '3':    'floors/floor-3.html',
    '4':    'floors/floor-4.html',
    '5':    'floors/floor-5.html',
    '6':    'floors/floor-6.html',
    '7':    'floors/floor-7.html',
    '8':    'floors/floor-8.html',
    '9':    'floors/floor-9.html',
  };

  document.querySelectorAll('.direction-card').forEach(card => {
    // Read the first span in .card-tag which holds the floor label (B2, G, 1, 2 …)
    const floorLabel = card.querySelector('.card-tag span:first-child')?.textContent.trim();
    const floorPage  = FLOOR_PAGES[floorLabel];
    if (!floorPage) return;

    // Don't add a second link if one already exists
    if (card.querySelector('.card-floor-link')) return;

    const link = document.createElement('a');
    link.href = floorPage;
    link.className = 'card-floor-link';
    link.title = `View Floor ${floorLabel} Map`;
    link.innerHTML = `<span class="card-floor-link-icon">🗺️</span> View Floor Map`;
    card.appendChild(link);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    const savedTheme = localStorage.getItem('vu_theme_v1');
    if (savedTheme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.body.classList.add('dark-mode');
    }
  } catch (_) {}
  initSearch();
  initToggle();
  initAnchorHighlight();
  initLightbox();
  initFadeIn();
  initMobileDrawer();
  initBackToTop();
  initFloorMapLinks();
});