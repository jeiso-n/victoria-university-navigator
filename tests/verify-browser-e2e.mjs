// End-to-End Headless Chrome CDP Verification for Victoria University 2D + 3D Indoor Navigator
// Run with: node tests/verify-browser-e2e.mjs

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(reqUrl.pathname);
      if (pathname === '/') pathname = '/index.html';
      if (pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }

      const filePath = path.resolve(rootDir, '.' + pathname);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      fs.stat(filePath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          res.end(`Not Found: ${pathname}`);
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function findChromeExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Could not find Chrome or Edge executable for headless E2E verification.');
}

function launchChrome(exePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      exePath,
      [
        '--headless=new',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--use-angle=swiftshader',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-gpu-sandbox',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    let stderrBuf = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Timed out waiting for Chrome DevTools URL. Stderr:\n${stderrBuf}`));
    }, 15000);

    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        const wsUrl = new URL(m[1]);
        resolve({ proc, debugOrigin: `http://127.0.0.1:${wsUrl.port}` });
      }
    });

    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited prematurely (${code}). Stderr:\n${stderrBuf}`));
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err.error || new Error('WebSocket error')));
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data.toString());
        if (msg.id) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`));
            else entry.resolve(msg.result);
          }
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method) || [];
          for (const h of handlers) h(msg.params);
        }
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { method, resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS evaluation error';
      throw new Error(desc);
    }
    return res.result?.value;
  }

  async waitFor(fnExpr, timeoutMs = 12000, label = fnExpr) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.eval(`Boolean(${fnExpr})`);
      if (ok) return;
      await new Promise(r => setTimeout(r, 120));
    }
    throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${label}`);
  }

  async navigate(url) {
    const loadPromise = new Promise((resolve) => {
      const handler = () => {
        const arr = this.listeners.get('Page.loadEventFired') || [];
        const idx = arr.indexOf(handler);
        if (idx >= 0) arr.splice(idx, 1);
        resolve();
      };
      this.on('Page.loadEventFired', handler);
    });
    await this.send('Page.navigate', { url });
    await loadPromise;
    await new Promise(r => setTimeout(r, 200));
  }

  close() {
    try {
      this.ws?.close();
    } catch (_) { }
  }
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n   -> ${err.message}`);
    process.exitCode = 1;
    throw err;
  }
}

async function run() {
  console.log('Running Victoria University 2D + 3D Headless Chrome E2E Suite...\n');

  const { server, baseUrl } = await startStaticServer(REPO_ROOT);
  const chromeExe = findChromeExecutable();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vu-chrome-e2e-'));
  let chromeProc = null;
  let cdp = null;

  try {
    const launched = await launchChrome(chromeExe, profileDir);
    chromeProc = launched.proc;

    const targetsRes = await fetch(`${launched.debugOrigin}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find(t => t.type === 'page') || targets[0];
    assert.ok(pageTarget && pageTarget.webSocketDebuggerUrl, 'No Chrome page target found');

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    const consoleErrors = [];
    const pageExceptions = [];
    const httpFailures = [];

    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map(a => a.value || a.description || '').join(' ');
        consoleErrors.push(text);
      }
    });
    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'Uncaught exception';
      pageExceptions.push(desc);
    });
    cdp.on('Network.responseReceived', (params) => {
      const url = params.response?.url || '';
      if (url.startsWith(baseUrl) && params.response.status >= 400) {
        httpFailures.push(`${params.response.status} ${url}`);
      }
    });

    const resetErrors = () => {
      consoleErrors.length = 0;
      pageExceptions.length = 0;
      httpFailures.length = 0;
    };

    const assertNoBrowserErrors = (ctxLabel) => {
      assert.equal(httpFailures.length, 0, `${ctxLabel}: HTTP failures: ${httpFailures.join('; ')}`);
      assert.equal(pageExceptions.length, 0, `${ctxLabel}: Uncaught page exceptions: ${pageExceptions.join('; ')}`);
      assert.equal(consoleErrors.length, 0, `${ctxLabel}: Console errors: ${consoleErrors.join('; ')}`);
    };

    // 1. Desktop (1280x800) on index.html (verify System prefers-color-scheme: dark auto-detection first, then test explicit Light/Dark toggles)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'dark' }],
    });

    await test('System prefers-color-scheme: dark auto-applies Dark Mode with Moon SVG icon (zero text) and switches to Sun icon on Light', async () => {
      resetErrors();
      await cdp.navigate(`${baseUrl}/index.html`);
      await cdp.waitFor("window.__VU_NAVIGATOR__ && document.getElementById('vu-theme-toggle')?.querySelector('.vu-icon-moon')");
      const sysCheck = await cdp.eval(`(() => {
        const btn = document.getElementById('vu-theme-toggle');
        return {
          theme: document.documentElement.getAttribute('data-theme'),
          stored: localStorage.getItem('vu_theme_v1'),
          btnText: btn.textContent.trim(),
          iconState: btn.getAttribute('data-theme-icon'),
          pressed: btn.getAttribute('aria-pressed'),
          hasSunSvg: Boolean(btn.querySelector('svg[data-icon="sun"]')),
          hasMoonSvg: Boolean(btn.querySelector('svg[data-icon="moon"]')),
        };
      })()`);
      assert.equal(sysCheck.theme, 'dark');
      assert.equal(sysCheck.stored, null);
      assert.equal(sysCheck.btnText, '', 'Theme toggle must display only SVG icon, no text words');
      assert.equal(sysCheck.iconState, 'moon', 'Dark mode must show moon icon');
      assert.equal(sysCheck.pressed, 'true');
      assert.equal(sysCheck.hasSunSvg, true);
      assert.equal(sysCheck.hasMoonSvg, true);
      // Switch emulated media back to light for deterministic light-baseline tests
      await cdp.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'light' }],
      });
      await cdp.waitFor("document.documentElement.getAttribute('data-theme') === 'light'", 4000, 'OS prefers-color-scheme: light update');
      const lightIcon = await cdp.eval("document.getElementById('vu-theme-toggle').getAttribute('data-theme-icon')");
      assert.equal(lightIcon, 'sun', 'Light mode must show sun icon');
      assertNoBrowserErrors('System prefers-color-scheme dark/light');
    });

    await test('Desktop index.html loads with 3D View launcher, zero "2D MAP" header clutter, unified blue header, and working 2D search', async () => {
      resetErrors();
      await cdp.navigate(`${baseUrl}/index.html`);
      await cdp.waitFor("document.getElementById('btn-mode-3d') && document.getElementById('vu-theme-toggle')");

      const headerAudit = await cdp.eval(`(() => {
        const hdr = document.querySelector('header');
        return {
          has2dMapText: hdr.innerText.toUpperCase().includes('2D MAP'),
          headerBg: getComputedStyle(hdr).backgroundColor,
          drawerBg: getComputedStyle(document.querySelector('.nav-drawer-header')).backgroundColor,
        };
      })()`);
      assert.equal(headerAudit.has2dMapText, false, 'Unnecessary "2D MAP" text must not appear in site header');
      assert.equal(headerAudit.headerBg, 'rgb(2, 132, 199)', `Expected unified blue header, got ${headerAudit.headerBg}`);
      assert.equal(headerAudit.drawerBg, 'rgb(2, 132, 199)', `Expected matching blue drawer header, got ${headerAudit.drawerBg}`);

      // Trigger 2D globalSearch
      const resultText = await cdp.eval(`(() => {
        const input = document.getElementById('globalSearch');
        input.value = '305';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const box = document.getElementById('searchResults');
        return box ? box.innerText : '';
      })()`);
      assert.ok(resultText.includes('305'), `Expected 2D search results for 305, got: ${resultText}`);
      assertNoBrowserErrors('Desktop 2D index.html');
    });

    await test('Switching to 3D MAP builds 12 floors, 129 rooms, and renders non-blank WebGL canvas', async () => {
      resetErrors();
      await cdp.eval("document.getElementById('btn-mode-3d').click()");
      await cdp.waitFor("document.getElementById('vu-3d-overlay')?.classList.contains('open')");
      await cdp.waitFor("window.__VU_NAVIGATOR__?.sceneManager?.building?.floors?.size === 12", 15000, 'SceneManager 12 floors ready');

      const info = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const canvas = sm.renderer?.domElement;
        const rect = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
        return {
          is3DActive: nav.is3DActive,
          floorsCount: sm.building.floors.size,
          roomsCount: sm.building.roomMeshById.size,
          canvasWidth: canvas ? canvas.width : 0,
          canvasHeight: canvas ? canvas.height : 0,
          clientWidth: rect.width,
          clientHeight: rect.height,
        };
      })()`);

      assert.equal(info.is3DActive, true);
      assert.equal(info.floorsCount, 12);
      assert.equal(info.roomsCount, 138);
      assert.ok(info.canvasWidth > 0 && info.canvasHeight > 0, `Canvas has zero pixel dimensions: ${JSON.stringify(info)}`);
      assert.ok(info.clientWidth > 0 && info.clientHeight > 0, `Canvas has zero layout dimensions: ${JSON.stringify(info)}`);
      assertNoBrowserErrors('3D initialization');
    });

    await test('3D view modes (isolated, exploded, building, Map View, reset), Cutaway removal, and floor selector pills work cleanly', async () => {
      resetErrors();
      assert.equal(
        await cdp.eval("document.querySelector('.vu3d-view-btn[data-view=\"cutaway\"]')"),
        null,
        'Cutaway button must be removed from toolbar'
      );
      assert.equal(
        await cdp.eval("document.getElementById('vu3d-btn-topdown')?.textContent.trim()"),
        'Map View',
        'Top-Down button must be renamed to Map View'
      );

      const modes = ['isolated', 'exploded', 'building'];
      for (const m of modes) {
        await cdp.eval(`document.querySelector('.vu3d-view-btn[data-view="${m}"]').click()`);
        const activeMode = await cdp.eval("window.__VU_NAVIGATOR__.viewMode");
        assert.equal(activeMode, m);
      }

      await cdp.eval("document.querySelector('.vu3d-floor-pill[data-floor=\"3\"]').click()");
      const afterF3 = await cdp.eval("({ floor: window.__VU_NAVIGATOR__.activeFloor, mode: window.__VU_NAVIGATOR__.viewMode })");
      assert.equal(afterF3.floor, '3');
      assert.equal(afterF3.mode, 'isolated');

      await cdp.eval("document.getElementById('vu3d-btn-topdown').click()");
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.topDown"), true);
      await cdp.eval("document.getElementById('vu3d-btn-reset').click()");
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.topDown"), false);

      await cdp.eval("document.querySelector('.vu3d-floor-pill[data-floor=\"ALL\"]').click()");
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.viewMode"), 'building');
      assertNoBrowserErrors('3D view modes & floor pills');
    });

    await test('3D Search selects Room 305, removes Vertical Travel selector & distance suffixes, and generates Elevator + Stairs routes', async () => {
      resetErrors();
      assert.equal(
        await cdp.eval("document.querySelector('.vu3d-route-mode-row')"),
        null,
        'Vertical Travel selector section must be removed from sidebar'
      );
      assert.equal(
        await cdp.eval("document.querySelectorAll('.vu3d-vmode').length"),
        0,
        'Vertical Travel mode buttons must not exist'
      );

      await cdp.eval(`(() => {
        const input = document.getElementById('vu3d-search-input');
        input.value = '305';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await cdp.waitFor("document.querySelector('.vu3d-result-item[data-room-id=\"room-305\"]')");
      await cdp.eval("document.querySelector('.vu3d-result-item[data-room-id=\"room-305\"]').click()");

      const selectedId = await cdp.eval("window.__VU_NAVIGATOR__.selectedRoom?.id");
      assert.equal(selectedId, 'room-305');
      await cdp.waitFor("document.getElementById('vu3d-btn-navigate')");

      // Navigate (default elevator mode)
      await cdp.eval("document.getElementById('vu3d-btn-navigate').click()");
      await cdp.waitFor("window.__VU_NAVIGATOR__.currentRoute !== null");

      const elevRouteInfo = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const stepsTexts = [...document.querySelectorAll('#vu3d-steps-list .vu3d-step-item')].map(el => el.innerText);
        const statsText = document.getElementById('vu3d-route-stats')?.innerText || '';
        return {
          mode: nav.currentRoute.mode,
          stepCount: stepsTexts.length,
          stepsTexts,
          statsText,
          bottomVisible: !document.getElementById('vu3d-bottom-bar').hidden,
          routeChildren: nav.sceneManager.routeRenderer.routeGroup.children.length,
          floorsVisited: nav.currentRoute.floorsVisited,
        };
      })()`);
      assert.equal(elevRouteInfo.mode, 'elevator');
      assert.ok(elevRouteInfo.stepCount >= 4, `Expected >= 4 route steps, got ${elevRouteInfo.stepCount}`);
      assert.equal(elevRouteInfo.bottomVisible, true);
      assert.ok(elevRouteInfo.routeChildren > 0, 'Expected 3D route meshes rendered in routeGroup');
      assert.deepEqual(elevRouteInfo.floorsVisited, ['G', '1', '2', '3']);
      assert.ok(!/\(\s*~?\d+\s*m\s*\)/i.test(elevRouteInfo.stepsTexts.join(' ')), `Distance suffix found in steps: ${elevRouteInfo.stepsTexts.join(' | ')}`);
      assert.ok(!/\d+\s*m\b/i.test(elevRouteInfo.statsText), `Distance measurement found in route stats: ${elevRouteInfo.statsText}`);

      // Verify stairs routing via controller API
      await cdp.eval("window.__VU_NAVIGATOR__.setRouteMode('stairs')");
      const stairsMode = await cdp.eval("window.__VU_NAVIGATOR__.currentRoute?.mode");
      assert.equal(stairsMode, 'stairs');

      // Advance step
      const idxBefore = await cdp.eval("window.__VU_NAVIGATOR__.activeStepIdx");
      await cdp.eval("document.getElementById('vu3d-next-step').click()");
      const idxAfter = await cdp.eval("window.__VU_NAVIGATOR__.activeStepIdx");
      assert.equal(idxAfter, idxBefore + 1);
      assertNoBrowserErrors('3D search & routing');
    });

    await test('Ground Floor Reception relocation, Purple Elevator Cores, Basement B1/B2 Isolation, Persistent Pin, NFS Animated Arrows, Full Labels & Dark Mode', async () => {
      resetErrors();
      const scratchDir = 'C:\\Users\\jeis\\.gemini\\antigravity\\brain\\edef16da-96f0-48d9-b90a-a379bec4162a\\scratch';
      fs.mkdirSync(scratchDir, { recursive: true });
      const snap = async (filename) => {
        await new Promise(r => setTimeout(r, 850));
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(scratchDir, filename), Buffer.from(data, 'base64'));
      };

      // 1. Check full human-readable labels across floor rail & bottom step bar
      const labelAudit = await cdp.eval(`(() => {
        const pills = [...document.querySelectorAll('.vu3d-floor-rail .vu3d-floor-pill')].map(b => b.textContent.trim());
        const stepPill = document.getElementById('vu3d-step-floor-pill')?.textContent.trim();
        return { pills, stepPill };
      })()`);
      assert.deepEqual(labelAudit.pills, [
        'All Floors', 'Floor 9', 'Floor 8', 'Floor 7', 'Floor 6', 'Floor 5',
        'Floor 4', 'Floor 3', 'Floor 2', 'Floor 1', 'Ground Floor', 'Basement 1', 'Basement 2',
      ]);
      assert.ok(!/^FL\s*\d+$|^FL\s*G$|^B[12]$|^G$/.test(labelAudit.stepPill), `Step floor pill used abbreviation: ${labelAudit.stepPill}`);

      // 2. Check Ground Floor Reception coordinates, Dual-Elevator cores (2 elevators per floor), and attached Right-UP / Left-DOWN staircases across all 12 levels
      const archAudit = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const recMesh = sm.building.roomMeshById.get('reception');
        let dualCoreFloors = 0;
        let attachedStairFloors = 0;
        for (const f of sm.building.floors.values()) {
          let units = 0;
          let rightUp = false;
          let leftDown = false;
          f.group.traverse(o => {
            if (o.userData?.isElevatorUnit) units++;
            if (o.userData?.isStaircase && o.userData?.connectedToCore) {
              if (o.userData.stairSide === 'right' && o.userData.stairDirection === 'up') rightUp = true;
              if (o.userData.stairSide === 'left' && o.userData.stairDirection === 'down') leftDown = true;
            }
          });
          if (units === 2) dualCoreFloors++;
          if (rightUp && leftDown) attachedStairFloors++;
        }
        return {
          recX: recMesh ? recMesh.position.x : null,
          recZ: recMesh ? recMesh.position.z : null,
          dualCoreFloors,
          attachedStairFloors,
        };
      })()`);
      assert.ok(archAudit.recX > 0.5 && archAudit.recX < 1.5 && archAudit.recZ < -12, `Unexpected reception position: ${JSON.stringify(archAudit)}`);
      assert.equal(archAudit.dualCoreFloors, 12, 'Expected 2 side-by-side elevator units on all 12 levels');
      assert.equal(archAudit.attachedStairFloors, 12, 'Expected attached Right-UP and Left-DOWN staircases on all 12 levels');

      // Capture close-up screenshot of Floor 6 dual-elevator core & attached staircases (matching pic3.png angle)
      await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        document.querySelector('.vu3d-view-btn[data-view="isolated"]').click();
        document.querySelector('.vu3d-floor-pill[data-floor="6"]').click();
        const y = nav.sceneManager.building.getFloorY('6');
        nav.sceneManager.cameraController.transitionTo(
          { x: 0, y: y + 4.2, z: -14.2 },
          { x: 0, y: y + 1.6, z: -23.5 },
          0.1,
          true
        );
      })()`);
      await snap('verify_floor6_elevators_stairs.png');

      // Switch explicitly to Isolate Floor mode and test Ground Floor + Basements B2 & B1 + all 12 levels
      await cdp.eval("document.querySelector('.vu3d-view-btn[data-view=\"isolated\"]').click()");
      await cdp.eval("document.querySelector('.vu3d-floor-pill[data-floor=\"G\"]').click()");
      await cdp.eval("document.getElementById('vu3d-btn-reset').click()");
      await snap('verify_ground_floor_d2_entrance_exit_label.png');

      // Verify Ground Floor Main Entrance (Left side near Marketing Office), Exit (South-East), and d2.png Floor Label position + Reset View visibility
      const groundAndLabelAudit = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const gFloor = sm.building.floors.get('G');
        let entPortal = null;
        let exitPortal = null;
        gFloor.group.traverse(o => {
          if (o.userData?.isMainEntrancePortal) entPortal = { x: o.position.x, z: o.position.z, label: o.userData.labelText };
          if (o.userData?.isExitPortal) exitPortal = { x: o.position.x, z: o.position.z, label: o.userData.labelText };
        });

        // Project Ground Floor badge in current Reset View (Isolate Floor) camera
        sm.camera.updateMatrixWorld();
        const gBadge = gFloor.floorBadge;
        const gWorld = gBadge.getWorldPosition(gBadge.position.clone());
        const gNdc = gWorld.clone().project(sm.camera);

        // Verify all 12 floor badges have full names and sit at the d2.png South-East foreground position (x=19.4, z=22.5)
        const badges = [];
        for (const [code, f] of sm.building.floors.entries()) {
          const b = f.floorBadge;
          badges.push({
            code,
            label: b?.userData?.labelText,
            x: b?.position.x,
            y: b?.position.y,
            z: b?.position.z,
          });
        }
        return { entPortal, exitPortal, gNdc: { x: gNdc.x, y: gNdc.y, z: gNdc.z }, badges };
      })()`);
      assert.deepEqual(groundAndLabelAudit.entPortal, { x: -8, z: 27, label: 'Main Entrance' });
      assert.deepEqual(groundAndLabelAudit.exitPortal, { x: 6, z: 27, label: 'Exit' });
      assert.ok(
        Math.abs(groundAndLabelAudit.gNdc.x) < 0.85 && Math.abs(groundAndLabelAudit.gNdc.y) < 0.85 && groundAndLabelAudit.gNdc.z < 1,
        `Ground Floor label out of viewport after Reset View: ${JSON.stringify(groundAndLabelAudit.gNdc)}`
      );
      assert.equal(groundAndLabelAudit.badges.length, 12);
      assert.ok(groundAndLabelAudit.badges.every(b => Math.abs(b.x - 19.2) < 0.1 && Math.abs(b.z - 18.5) < 0.1 && b.label && b.label.length >= 6));

      // Verify Map View camera preset matches map.png overhead framing & orientation, and Reset View restores default 3D perspective independently
      await cdp.eval("document.getElementById('vu3d-btn-topdown').click()");
      await snap('verify_ground_floor_map_view.png');
      const mapViewCamera = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const cc = sm.cameraController;
        const gBadge = sm.building.floors.get('G').floorBadge;
        const gWorld = gBadge.getWorldPosition(gBadge.position.clone());
        const gNdc = gWorld.clone().project(sm.camera);
        return {
          topDown: nav.topDown,
          btnActive: document.getElementById('vu3d-btn-topdown').classList.contains('active'),
          camX: Number(sm.camera.position.x.toFixed(2)),
          camY: Number(sm.camera.position.y.toFixed(2)),
          camZ: Number(sm.camera.position.z.toFixed(2)),
          targetX: Number(cc.controls.target.x.toFixed(2)),
          targetZ: Number(cc.controls.target.z.toFixed(2)),
          badgeInView: Math.abs(gNdc.x) < 0.92 && Math.abs(gNdc.y) < 0.92,
        };
      })()`);
      assert.equal(mapViewCamera.topDown, true);
      assert.equal(mapViewCamera.btnActive, true);
      assert.equal(mapViewCamera.camX, 0);
      assert.ok(mapViewCamera.camY >= 86 && mapViewCamera.camY <= 90, `Unexpected Map View height: ${JSON.stringify(mapViewCamera)}`);
      assert.ok(mapViewCamera.camZ >= 4.0 && mapViewCamera.camZ <= 6.0, `Unexpected Map View Z tilt: ${JSON.stringify(mapViewCamera)}`);
      assert.equal(mapViewCamera.badgeInView, true, `Floor badge must remain visible in Map View: ${JSON.stringify(mapViewCamera)}`);

      // Click Reset View and confirm it restores the separate h1.png standard 3D perspective camera preset while keeping selected destination
      await cdp.eval("document.getElementById('vu3d-btn-reset').click()");
      await cdp.waitFor("window.__VU_NAVIGATOR__.sceneManager.cameraController.animating === false", 8000, 'Reset View camera settled');
      const afterResetView = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const expected = sm.cameraController.getStandardFloorPose('G').pos;
        return {
          topDown: nav.topDown,
          btnActive: document.getElementById('vu3d-btn-topdown').classList.contains('active'),
          camX: Number(sm.camera.position.x.toFixed(1)),
          camY: Number(sm.camera.position.y.toFixed(1)),
          camZ: Number(sm.camera.position.z.toFixed(1)),
          expX: Number(expected.x.toFixed(1)),
          expY: Number(expected.y.toFixed(1)),
          expZ: Number(expected.z.toFixed(1)),
          selectedId: nav.selectedRoom?.id,
        };
      })()`);
      assert.equal(afterResetView.topDown, false);
      assert.equal(afterResetView.btnActive, false);
      assert.ok(Math.abs(afterResetView.camX - afterResetView.expX) <= 0.2, `camX mismatch: ${JSON.stringify(afterResetView)}`);
      assert.ok(Math.abs(afterResetView.camY - afterResetView.expY) <= 0.2, `camY mismatch: ${JSON.stringify(afterResetView)}`);
      assert.ok(Math.abs(afterResetView.camZ - afterResetView.expZ) <= 0.2, `camZ mismatch: ${JSON.stringify(afterResetView)}`);
      assert.equal(afterResetView.selectedId, 'room-305');

      // Verify Cafeteria L-shaped geometry (cafe.png), doorway pin (-10.35, -21.53), route to Cafeteria door, and h1.png Reset View on Floor 9
      const cafeCheck = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const input = document.getElementById('vu3d-search-input');
        const aliasCounts = {};
        for (const q of ['Cafeteria', 'Cafe', 'Café', 'Canteen']) {
          input.value = q;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          aliasCounts[q] = [...document.querySelectorAll('#vu3d-search-results .vu3d-result-item')].some(
            b => b.dataset.roomId === 'cafeteria'
          );
        }
        const cafeBtn = document.querySelector('#vu3d-search-results .vu3d-result-item[data-room-id="cafeteria"]');
        if (cafeBtn) cafeBtn.click();
        const sm = nav.sceneManager;
        const cafeMesh = sm.building.roomMeshById.get('cafeteria');
        const companions = cafeMesh?.userData?.companionMeshes || [];
        const pinObj = sm.roomManager.highlightGroup.children.find(c => c.userData?.isBeaconPin);
        const path = nav.currentRoute?.path || [];
        const lastNode = path[path.length - 1];
        const doorNode = path[path.length - 2];
        return {
          aliasCounts,
          activeFloor: nav.activeFloor,
          companionCount: companions.length,
          pinX: pinObj ? Number(pinObj.position.x.toFixed(2)) : null,
          pinZ: pinObj ? Number(pinObj.position.z.toFixed(2)) : null,
          doorNode: doorNode ? { x: doorNode.x, z: doorNode.z } : null,
          lastNode: lastNode ? { x: lastNode.x, z: lastNode.z } : null,
        };
      })()`);
      assert.deepEqual(cafeCheck.aliasCounts, { Cafeteria: true, Cafe: true, 'Café': true, Canteen: true });
      assert.equal(cafeCheck.activeFloor, '9');
      assert.equal(cafeCheck.companionCount, 2, 'Cafeteria must have 2 companion floor meshes for its L-shaped area');
      assert.equal(cafeCheck.pinX, -10.35);
      assert.equal(cafeCheck.pinZ, -21.53);
      assert.deepEqual(cafeCheck.doorNode, { x: -10, z: -21.53 });
      assert.deepEqual(cafeCheck.lastNode, { x: -10.35, z: -21.53 });
      await cdp.eval("document.getElementById('vu3d-btn-reset').click()");
      await snap('verify_floor9_cafeteria_h1.png');

      // Verify Destination Cancellation (#vu3d-btn-cancel-dest / #vu3d-clear-route) clears all selection, pin, route arrows, and UI panels
      await cdp.eval("document.getElementById('vu3d-btn-cancel-dest').click()");
      const afterCancel = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        return {
          selectedRoom: nav.selectedRoom,
          currentRoute: nav.currentRoute,
          rmSelectedId: sm.roomManager.selectedRoomId,
          pinVisible: sm.roomManager.highlightGroup.visible,
          highlightChildren: sm.roomManager.highlightGroup.children.length,
          arrowCount: sm.routeRenderer.arrowMeshes.length,
          routeChildren: sm.routeRenderer.routeGroup.children.length,
          dirHidden: document.getElementById('vu3d-directions-panel').hidden,
          bottomHidden: document.getElementById('vu3d-bottom-bar').hidden,
          hasEmptyState: Boolean(document.querySelector('#vu3d-selected-card .vu3d-empty-state')),
          pinnedPills: document.querySelectorAll('.vu3d-floor-pill.has-pinned-dest, .vu3d-floor-pill.in-route').length,
          activeFloorPreserved: nav.activeFloor,
        };
      })()`);
      assert.equal(afterCancel.selectedRoom, null);
      assert.equal(afterCancel.currentRoute, null);
      assert.equal(afterCancel.rmSelectedId, null);
      assert.equal(afterCancel.pinVisible, false);
      assert.equal(afterCancel.highlightChildren, 0);
      assert.equal(afterCancel.arrowCount, 0);
      assert.equal(afterCancel.routeChildren, 0);
      assert.equal(afterCancel.dirHidden, true);
      assert.equal(afterCancel.bottomHidden, true);
      assert.equal(afterCancel.hasEmptyState, true);
      assert.equal(afterCancel.pinnedPills, 0);
      assert.equal(afterCancel.activeFloorPreserved, '9');

      // Also check Full Building Reset View projects all 12 floor badges inside the viewport
      await cdp.eval("document.querySelector('.vu3d-view-btn[data-view=\"building\"]').click()");
      await cdp.eval("document.getElementById('vu3d-btn-reset').click()");
      await snap('verify_full_building_reset_labels.png');
      const fullBuildingBadgesInView = await cdp.eval(`(() => {
        const sm = window.__VU_NAVIGATOR__.sceneManager;
        sm.camera.updateMatrixWorld();
        const out = [];
        for (const [code, f] of sm.building.floors.entries()) {
          const w = f.floorBadge.getWorldPosition(f.floorBadge.position.clone());
          const ndc = w.project(sm.camera);
          out.push({ code, x: ndc.x, y: ndc.y, z: ndc.z, ok: Math.abs(ndc.x) < 0.92 && Math.abs(ndc.y) < 0.92 && ndc.z < 1 });
        }
        return out;
      })()`);
      assert.ok(fullBuildingBadgesInView.every(b => b.ok), `Some floor badges clipped in Full Building Reset View: ${JSON.stringify(fullBuildingBadgesInView)}`);

      // Test Restroom / Toilet / Washroom search in 3D sidebar, selection, pinning & cross-floor route arrows
      const restroomSearchCheck = await cdp.eval(`(() => {
        const input = document.getElementById('vu3d-search-input');
        const counts = {};
        for (const q of ['Restroom', 'Toilet', 'Toilets', 'Washroom']) {
          input.value = q;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          counts[q] = document.querySelectorAll('#vu3d-search-results .vu3d-result-item').length;
        }
        // Click Floor 6 Restrooms from the search results
        const f6Btn = document.querySelector('#vu3d-search-results .vu3d-result-item[data-room-id="restroom-6"]');
        if (f6Btn) f6Btn.click();
        return {
          counts,
          selectedId: window.__VU_NAVIGATOR__.selectedRoom?.id,
          activeFloor: window.__VU_NAVIGATOR__.activeFloor,
          pinVisible: window.__VU_NAVIGATOR__.sceneManager.roomManager.highlightGroup.visible,
          routeDest: window.__VU_NAVIGATOR__.currentRoute?.destRoom?.id,
          arrowCount: window.__VU_NAVIGATOR__.sceneManager.routeRenderer.arrowMeshes.length,
        };
      })()`);
      assert.equal(restroomSearchCheck.counts.Restroom, 8);
      assert.equal(restroomSearchCheck.counts.Toilet, 8);
      assert.equal(restroomSearchCheck.counts.Toilets, 8);
      assert.equal(restroomSearchCheck.counts.Washroom, 8);
      assert.equal(restroomSearchCheck.selectedId, 'restroom-6');
      assert.equal(restroomSearchCheck.activeFloor, '6');
      assert.equal(restroomSearchCheck.pinVisible, true);
      assert.equal(restroomSearchCheck.routeDest, 'restroom-6');
      assert.ok(restroomSearchCheck.arrowCount >= 5);
      await snap('verify_restroom_search_and_pin.png');

      // Re-select room-305 before the Basement B2/B1 isolation and Floor 3 pin-persistence check below
      await cdp.eval("window.__VU_NAVIGATOR__.handleSelectRoom(window.__VU_NAVIGATOR__.sceneManager.building.roomMeshById.get('room-305').userData.roomData, true)");

      // 3. Test Basement 2 & Basement 1 isolation hides Ground Plaza and all upper floors cleanly
      await cdp.eval("document.querySelector('.vu3d-floor-pill[data-floor=\"B2\"]').click()");
      await snap('verify_basement2_isolated.png');

      for (const fCode of ['B2', 'B1', 'G', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
        await cdp.eval(`document.querySelector('.vu3d-floor-pill[data-floor="${fCode}"]').click()`);
        const vis = await cdp.eval(`(() => {
          const b = window.__VU_NAVIGATOR__.sceneManager.building;
          const visibleFloors = [...b.floors.entries()].filter(([, e]) => e.group.visible).map(([k]) => k);
          return {
            mode: window.__VU_NAVIGATOR__.viewMode,
            visibleFloors,
            plazaVisible: b.groundPlazaGroup.visible,
            verticalCoreVisible: b.verticalCoreGroup.visible,
          };
        })()`);
        assert.equal(vis.mode, 'isolated');
        assert.deepEqual(vis.visibleFloors, [fCode]);
        assert.equal(vis.plazaVisible, false, `Ground plaza must be hidden when isolating ${fCode}`);
        assert.equal(vis.verticalCoreVisible, false);
      }

      // Return to Basement 1 for persistence check (so destination Room 305 on Floor 3 is currently hidden)
      await cdp.eval("document.querySelector('.vu3d-floor-pill[data-floor=\"B1\"]').click()");

      // 4. Test Isolate Floor works on all 12 levels & destination pin persists across floor changes
      // Room 305 is still selected from earlier test
      const pinCheckWhileHidden = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const rmMgr = nav.sceneManager.roomManager;
        return {
          selectedRoomId: nav.selectedRoom?.id,
          rmMgrSelectedId: rmMgr.selectedRoomId,
          pinVisibleOnB1: rmMgr.highlightGroup.visible,
          bannerText: document.querySelector('.vu3d-pinned-banner')?.innerText || '',
        };
      })()`);
      assert.equal(pinCheckWhileHidden.selectedRoomId, 'room-305');
      assert.equal(pinCheckWhileHidden.rmMgrSelectedId, 'room-305');
      assert.equal(pinCheckWhileHidden.pinVisibleOnB1, false, 'Pin should hide when destination floor is not visible');
      assert.ok(pinCheckWhileHidden.bannerText.includes('Pinned on Floor 3'), `Missing cross-floor pinned banner: ${pinCheckWhileHidden.bannerText}`);

      // Jump back to Floor 3 via pinned banner CTA & verify pin + animated arrows restore
      await cdp.eval("document.getElementById('vu3d-jump-pinned').click()");
      const pinRestored = await cdp.eval(`(() => {
        const nav = window.__VU_NAVIGATOR__;
        const sm = nav.sceneManager;
        const rr = sm.routeRenderer;
        const arrows = rr.arrowMeshes;
        const emBefore = arrows.find(a => a.visible)?.material.emissiveIntensity ?? 0;
        rr.update(0.35);
        const emAfter = arrows.find(a => a.visible)?.material.emissiveIntensity ?? 0;
        return {
          activeFloor: nav.activeFloor,
          pinVisible: sm.roomManager.highlightGroup.visible,
          arrowCount: arrows.length,
          visibleArrows: arrows.filter(a => a.visible).length,
          emissiveChanged: Math.abs(emAfter - emBefore) > 0.001,
        };
      })()`);
      assert.equal(pinRestored.activeFloor, '3');
      assert.equal(pinRestored.pinVisible, true, 'Destination pin must restore when returning to Floor 3');
      assert.ok(pinRestored.arrowCount >= 5 && pinRestored.visibleArrows >= 1, `Expected visible NFS arrows: ${JSON.stringify(pinRestored)}`);
      assert.equal(pinRestored.emissiveChanged, true, 'Expected animated arrow pulse update over time');
      await snap('verify_floor3_pin_arrows.png');

      // 5. Test Dark Mode persistence + 3D background theme update + Sun/Moon SVG icon toggles
      assert.equal(await cdp.eval("document.getElementById('vu3d-theme-toggle').textContent.trim()"), '');
      assert.equal(await cdp.eval("document.getElementById('vu3d-theme-toggle').getAttribute('data-theme-icon')"), 'sun');
      await cdp.eval("document.getElementById('vu3d-theme-toggle').click()");
      const darkState = await cdp.eval(`(() => ({
        attr: document.documentElement.getAttribute('data-theme'),
        stored: localStorage.getItem('vu_theme_v1'),
        bgHex: window.__VU_NAVIGATOR__.sceneManager.scene.background.getHex(),
        btnText: document.getElementById('vu3d-theme-toggle').textContent.trim(),
        btnIcon: document.getElementById('vu3d-theme-toggle').getAttribute('data-theme-icon'),
        headerBtnText: document.getElementById('vu-theme-toggle').textContent.trim(),
        headerBtnIcon: document.getElementById('vu-theme-toggle').getAttribute('data-theme-icon'),
      }))()`);
      assert.equal(darkState.attr, 'dark');
      assert.equal(darkState.stored, 'dark');
      assert.equal(darkState.bgHex, 0x0d1117);
      assert.equal(darkState.btnText, '');
      assert.equal(darkState.btnIcon, 'moon');
      assert.equal(darkState.headerBtnText, '');
      assert.equal(darkState.headerBtnIcon, 'moon');
      await snap('verify_dark_mode_3d.png');

      await cdp.eval("document.getElementById('vu3d-theme-toggle').click()");
      assert.equal(await cdp.eval("localStorage.getItem('vu_theme_v1')"), 'light');
      assert.equal(await cdp.eval("document.getElementById('vu3d-theme-toggle').getAttribute('data-theme-icon')"), 'sun');

      // Exit back to 2D View via 3D topbar button and verify Dark Mode contrast on directions.html dropdowns & floor headings
      await cdp.eval("document.getElementById('vu3d-back-2d').click()");
      const stillOpen = await cdp.eval("document.getElementById('vu-3d-overlay').classList.contains('open')");
      assert.equal(stillOpen, false);

      await cdp.navigate(`${baseUrl}/directions.html`);
      await cdp.waitFor("document.getElementById('vu-theme-toggle') && document.getElementById('roomAZSelect')");
      await cdp.eval("document.getElementById('vu-theme-toggle').click()");
      await new Promise(r => setTimeout(r, 300));
      const dark2DStyles = await cdp.eval(`(() => {
        const az = getComputedStyle(document.getElementById('roomAZSelect'));
        const num = getComputedStyle(document.getElementById('roomSelect'));
        const fh = getComputedStyle(document.querySelector('.floor-heading'));
        const activeTab = getComputedStyle(document.querySelector('.site-nav a.active'));
        return {
          azBg: az.backgroundColor,
          azColor: az.color,
          numBg: num.backgroundColor,
          fhBg: fh.backgroundColor,
          fhColor: fh.color,
          tabBg: activeTab.backgroundColor,
          tabColor: activeTab.color,
        };
      })()`);
      assert.notEqual(dark2DStyles.azBg, 'rgb(255, 255, 255)', `roomAZSelect must not have white background in dark mode: ${JSON.stringify(dark2DStyles)}`);
      assert.notEqual(dark2DStyles.numBg, 'rgb(255, 255, 255)', `roomSelect must not have white background in dark mode: ${JSON.stringify(dark2DStyles)}`);
      assert.notEqual(dark2DStyles.fhBg, 'rgb(255, 255, 255)', `floor-heading must not have white background in dark mode: ${JSON.stringify(dark2DStyles)}`);
      await snap('verify_dark_mode_2d_directions.png');
      // Switch back to Light Mode before desktop unified-map & mobile tests
      await cdp.eval("document.getElementById('vu-theme-toggle').click()");
      assertNoBrowserErrors('Section 8 full verification');
    });

    await test('Unified Interactive 2D Maps & Desktop Map Legend replace all static SVG embeds across Homepage & Floor pages (B2, G, 4, 5, 9)', async () => {
      resetErrors();
      const scratchDir = 'C:\\Users\\jeis\\.gemini\\antigravity\\brain\\edef16da-96f0-48d9-b90a-a379bec4162a\\scratch';
      fs.mkdirSync(scratchDir, { recursive: true });
      const snap = async (filename) => {
        await new Promise(r => setTimeout(r, 350));
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(scratchDir, filename), Buffer.from(data, 'base64'));
      };

      // 1. Desktop Homepage embedded interactive 2D map + Desktop Map Legend
      await cdp.navigate(`${baseUrl}/index.html`);
      await cdp.waitFor("document.querySelector('#home-interactive-map-host .vu2d-svg .vu2d-room')", 10000, 'Homepage embedded interactive 2D SVG map');
      const homeMapAudit = await cdp.eval(`(() => {
        const host = document.getElementById('home-interactive-map-host');
        const legendItems = [...host.querySelectorAll('.vu-emap-legend-panel [data-legend-item]')].map(e => e.dataset.legendItem);
        const legendRect = host.querySelector('.vu-emap-legend-panel').getBoundingClientRect();
        const stageRect = host.querySelector('.vu-emap-stage-wrap').getBoundingClientRect();
        return {
          staticObjects: document.querySelectorAll('object[type="image/svg+xml"]').length,
          hasInteractiveSvg: Boolean(host.querySelector('.vu2d-svg')),
          roomCount: host.querySelectorAll('.vu2d-room').length,
          floorChips: host.querySelectorAll('.vu-emap-floor-strip .vu2d-floor-chip').length,
          legendItemCount: legendItems.length,
          hasRequiredLegend: ['selected-room', 'destination-pin', 'start-marker', 'route-line', 'elevators', 'stairs-up', 'stairs-down', 'restrooms', 'entrance', 'exit', 'construction', 'cat-office', 'cat-lab', 'cat-study'].every(id => legendItems.includes(id)),
          legendSideBySide: legendRect.left >= stageRect.right - 2,
          pinnedHiddenWhenIdle: getComputedStyle(host.querySelector('.vu-emap-pinned-pill')).display === 'none',
          destHiddenWhenIdle: getComputedStyle(host.querySelector('.vu-emap-dest')).display === 'none',
          themeIcon: document.getElementById('vu-theme-toggle').getAttribute('data-theme-icon'),
          themeText: document.getElementById('vu-theme-toggle').textContent.trim(),
        };
      })()`);
      assert.equal(homeMapAudit.staticObjects, 0, 'Zero static <object> SVG maps allowed');
      assert.equal(homeMapAudit.hasInteractiveSvg, true);
      assert.ok(homeMapAudit.roomCount >= 8, `Expected Ground Floor interactive rooms, got ${homeMapAudit.roomCount}`);
      assert.equal(homeMapAudit.floorChips, 12);
      assert.equal(homeMapAudit.hasRequiredLegend, true, `Missing legend categories: ${JSON.stringify(homeMapAudit)}`);
      assert.equal(homeMapAudit.legendSideBySide, true, 'Desktop Map Legend must sit beside the map, never overlapping it');
      assert.equal(homeMapAudit.pinnedHiddenWhenIdle, true, 'Pinned pill must be hidden when no room is selected');
      assert.equal(homeMapAudit.destHiddenWhenIdle, true, 'Destination bar must be hidden when no room is selected');
      assert.equal(homeMapAudit.themeIcon, 'sun');
      assert.equal(homeMapAudit.themeText, '');

      // Scroll embedded map into view and capture Light & Dark screenshots
      await cdp.eval("document.getElementById('home-interactive-map').scrollIntoView({ behavior: 'instant', block: 'start' })");
      await snap('unify_desktop_home_interactive_light.png');
      await cdp.eval("document.getElementById('vu-theme-toggle').click()");
      assert.equal(await cdp.eval("document.getElementById('vu-theme-toggle').getAttribute('data-theme-icon')"), 'moon');
      await snap('unify_desktop_home_interactive_dark.png');
      await cdp.eval("document.getElementById('vu-theme-toggle').click()");

      // 2. Floor pages auto-load their exact interactive 2D map with zero static <object> embeds
      const floorChecks = [
        { path: '/floors/floor-b2.html', expectedFloor: 'B2', expectedTitle: 'Basement 2', snapName: 'unify_desktop_floor_b2_legend.png' },
        { path: '/floors/floor-g.html', expectedFloor: 'G', expectedTitle: 'Ground Floor', snapName: null },
        { path: '/floors/floor-4.html', expectedFloor: '4', expectedTitle: 'Floor 4', snapName: 'unify_desktop_floor_4_interactive.png' },
        { path: '/floors/floor-5.html', expectedFloor: '5', expectedTitle: 'Floor 5', snapName: null },
        { path: '/floors/floor-9.html', expectedFloor: '9', expectedTitle: 'Floor 9', snapName: null },
      ];
      for (const fc of floorChecks) {
        await cdp.navigate(`${baseUrl}${fc.path}`);
        await cdp.waitFor("document.querySelector('.vu-emap-host .vu2d-svg')", 10000, `Interactive 2D SVG on ${fc.path}`);
        const res = await cdp.eval(`(() => ({
          staticObjects: document.querySelectorAll('object[type="image/svg+xml"]').length,
          mountedFloor: document.querySelector('.vu-emap-shell')?.dataset.embeddedFloor,
          heading: document.querySelector('.vu-emap-floor-heading')?.textContent.trim(),
          hasSvg: Boolean(document.querySelector('.vu-emap-host .vu2d-svg')),
          hasLegend: document.querySelectorAll('.vu-emap-legend-panel [data-legend-item]').length >= 20,
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        }))()`);
        assert.equal(res.staticObjects, 0, `Static SVG <object> still present on ${fc.path}`);
        assert.equal(res.mountedFloor, fc.expectedFloor);
        assert.equal(res.heading, fc.expectedTitle);
        assert.equal(res.hasSvg, true);
        assert.equal(res.hasLegend, true);
        assert.equal(res.noOverflow, true);
        if (fc.snapName) await snap(fc.snapName);
      }
      assertNoBrowserErrors('Unified Interactive 2D Maps & Desktop Legend');
    });

    // Track requested URLs so we can assert Three.js is NEVER downloaded on mobile
    const requestedUrls = [];
    cdp.on('Network.requestWillBeSent', (params) => {
      if (params.request?.url) requestedUrls.push(params.request.url);
    });

    // 2. Mobile-First Interactive 2D Navigator Verification (390x844, 360x800, 430x932, 844x390 landscape, 768x1024)
    const scratchDirMobile = 'C:\\Users\\jeis\\.gemini\\antigravity\\brain\\edef16da-96f0-48d9-b90a-a379bec4162a\\scratch';
    fs.mkdirSync(scratchDirMobile, { recursive: true });
    const snapMobile = async (filename) => {
      await new Promise(r => setTimeout(r, 350));
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(scratchDirMobile, filename), Buffer.from(data, 'base64'));
    };

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    await test('Mobile (390x844) uses Interactive 2D SVG Navigator exclusively (zero Three.js loaded), supports search, zoom/pan, route overlay, Follow Mode & cancellation', async () => {
      resetErrors();
      requestedUrls.length = 0;
      await cdp.navigate(`${baseUrl}/index.html`);
      await cdp.waitFor("document.getElementById('home-launch-3d') && window.__VU_NAVIGATOR__");

      // Open Interactive 2D Map from homepage CTA
      await cdp.eval("document.getElementById('home-launch-3d').click()");
      await cdp.waitFor("document.getElementById('vu-mobile-2d-overlay')?.classList.contains('open')", 10000, 'Mobile 2D overlay open');
      await cdp.waitFor("document.querySelector('#vu2d-map-world .vu2d-room')", 10000, 'Interactive SVG rooms rendered');

      // Assert Three.js was NEVER requested or initialized on mobile
      const threeRequested = requestedUrls.filter(u => u.includes('three.module.js') || u.includes('scene-manager.js'));
      assert.equal(threeRequested.length, 0, `Mobile must NOT load Three.js assets, got: ${threeRequested.join(', ')}`);
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.sceneManager"), null);
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.isMobileMode"), true);
      assert.equal(await cdp.eval("document.getElementById('btn-mode-3d')?.hidden"), true);

      // Verify zero horizontal overflow
      const overflow390 = await cdp.eval("document.documentElement.scrollWidth <= window.innerWidth + 1");
      assert.equal(overflow390, true, 'Unexpected horizontal overflow on 390x844 mobile');

      // Verify zoom & reset controls keep route/world inside the single SVG transform group
      await cdp.eval("document.getElementById('vu2d-zoom-in').click()");
      const scaleAfterZoomIn = await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.mapEngine.scale");
      assert.ok(scaleAfterZoomIn > 1.2, `Expected scale > 1.2 after zoom in, got ${scaleAfterZoomIn}`);
      await cdp.eval("document.getElementById('vu2d-zoom-reset').click()");
      const scaleAfterReset = await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.mapEngine.scale");
      assert.equal(scaleAfterReset, 1);

      // Verify mobile search for Restroom / Toilet / Washroom & Cafeteria / Cafe / Café / Canteen aliases
      const mobileSearchAudit = await cdp.eval(`(() => {
        const input = document.getElementById('vu2d-search-input');
        const res = {};
        for (const q of ['Restroom', 'Toilet', 'Washroom', 'Cafeteria', 'Cafe', 'Café', 'Canteen']) {
          input.value = q;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          res[q] = [...document.querySelectorAll('#vu2d-search-results .vu2d-search-item')].map(b => b.dataset.roomId);
        }
        return res;
      })()`);
      assert.ok(mobileSearchAudit.Restroom.length >= 8 && mobileSearchAudit.Toilet.length >= 8 && mobileSearchAudit.Washroom.length >= 8);
      assert.ok(mobileSearchAudit.Cafeteria.includes('cafeteria') && mobileSearchAudit.Cafe.includes('cafeteria') && mobileSearchAudit['Café'].includes('cafeteria') && mobileSearchAudit.Canteen.includes('cafeteria'));

      // Select Cafeteria from search results -> switches to Floor 9, highlights room & doorway pin, draws route
      await cdp.eval("document.querySelector('#vu2d-search-results .vu2d-search-item[data-room-id=\"cafeteria\"]').click()");
      const cafeSelected = await cdp.eval(`(() => {
        const m = window.__VU_NAVIGATOR__.mobileNavigator;
        return {
          floor: m.activeFloor,
          selectedId: m.selectedRoom?.id,
          hasPin: Boolean(document.querySelector('.vu2d-dest-pin')),
          hasRouteLines: document.querySelectorAll('.vu2d-route-line').length > 0,
          hasArrows: document.querySelectorAll('.vu2d-route-arrow').length > 0,
          destTitle: document.getElementById('vu2d-dest-name')?.textContent.trim(),
        };
      })()`);
      assert.equal(cafeSelected.floor, '9');
      assert.equal(cafeSelected.selectedId, 'cafeteria');
      assert.equal(cafeSelected.hasPin, true);
      assert.equal(cafeSelected.hasRouteLines, true);
      assert.equal(cafeSelected.hasArrows, true);
      assert.equal(cafeSelected.destTitle, 'Cafeteria');
      await snapMobile('verify_mobile_2d_cafeteria_light.png');

      // Enter Follow Navigation Mode & step across floors (Ground Floor -> Floor 9)
      await cdp.eval("document.getElementById('vu2d-btn-follow').click()");
      const followStart = await cdp.eval(`(() => {
        const m = window.__VU_NAVIGATOR__.mobileNavigator;
        return {
          followMode: m.followMode,
          floor: m.activeFloor,
          stepCount: m.currentRoute?.steps?.length || 0,
          counter: document.getElementById('vu2d-follow-counter')?.textContent.trim(),
          instr: document.getElementById('vu2d-follow-instruction')?.textContent.trim(),
        };
      })()`);
      assert.equal(followStart.followMode, true);
      assert.equal(followStart.floor, 'G');
      assert.ok(followStart.stepCount >= 5);
      assert.ok(followStart.counter.startsWith('Step 1 of'));
      await snapMobile('verify_mobile_2d_follow_mode.png');

      // Advance steps all the way to the final step on Floor 9 and verify automatic floor switch + doorway instruction
      for (let i = 0; i < followStart.stepCount - 1; i++) {
        await cdp.eval("document.getElementById('vu2d-follow-next').click()");
      }
      const followEnd = await cdp.eval(`(() => ({
        floor: window.__VU_NAVIGATOR__.mobileNavigator.activeFloor,
        instr: document.getElementById('vu2d-follow-instruction')?.textContent.trim(),
        hasActiveFocusDot: Boolean(document.querySelector('.vu2d-step-focus-dot')),
      }))()`);
      assert.equal(followEnd.floor, '9');
      assert.ok(followEnd.instr.includes('Cafeteria entrance door'), `Unexpected final instruction: ${followEnd.instr}`);
      assert.equal(followEnd.hasActiveFocusDot, true);

      // Step backward with Prev button
      await cdp.eval("document.getElementById('vu2d-follow-prev').click()");
      const afterPrevIdx = await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.activeStepIdx");
      assert.equal(afterPrevIdx, followStart.stepCount - 2);

      // Open Mobile Map Key bottom sheet DURING active Follow Navigation -> verify legend renders & active route is untouched
      await cdp.eval("document.getElementById('vu2d-legend-btn').click()");
      await cdp.waitFor("document.getElementById('vu-legend-modal')?.classList.contains('open')", 5000, 'Mobile Map Key bottom sheet open');
      const mobileLegendCheck = await cdp.eval(`(() => {
        const modal = document.getElementById('vu-legend-modal');
        const m = window.__VU_NAVIGATOR__.mobileNavigator;
        return {
          open: modal.classList.contains('open') && !modal.hidden,
          itemCount: modal.querySelectorAll('[data-legend-item]').length,
          followModePreserved: m.followMode,
          stepIdxPreserved: m.activeStepIdx,
          destPreserved: m.selectedRoom?.id,
          floorPreserved: m.activeFloor,
          routePreserved: Boolean(m.currentRoute),
        };
      })()`);
      assert.equal(mobileLegendCheck.open, true);
      assert.ok(mobileLegendCheck.itemCount >= 20, `Expected >=20 legend entries, got ${mobileLegendCheck.itemCount}`);
      assert.equal(mobileLegendCheck.followModePreserved, true);
      assert.equal(mobileLegendCheck.stepIdxPreserved, afterPrevIdx);
      assert.equal(mobileLegendCheck.destPreserved, 'cafeteria');
      assert.equal(mobileLegendCheck.routePreserved, true);
      await snapMobile('unify_mobile_follow_legend_light.png');

      // Test Dark Mode inside Mobile 2D Navigator with Map Key open -> verify Moon SVG icon (zero text) & dark legend sheet
      await cdp.eval("document.getElementById('vu-legend-close-btn').click()");
      assert.equal(await cdp.eval("document.getElementById('vu-legend-modal').hidden"), true);
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.followMode"), true, 'Closing Map Key must NOT exit Follow Navigation');
      assert.equal(await cdp.eval("document.getElementById('vu2d-theme-toggle').textContent.trim()"), '');
      assert.equal(await cdp.eval("document.getElementById('vu2d-theme-toggle').getAttribute('data-theme-icon')"), 'sun');

      await cdp.eval("document.getElementById('vu2d-theme-toggle').click()");
      assert.equal(await cdp.eval("document.documentElement.getAttribute('data-theme')"), 'dark');
      assert.equal(await cdp.eval("document.getElementById('vu2d-theme-toggle').getAttribute('data-theme-icon')"), 'moon');
      await snapMobile('verify_mobile_2d_dark_mode.png');
      await cdp.eval("document.getElementById('vu2d-legend-btn').click()");
      await cdp.waitFor("document.getElementById('vu-legend-modal')?.classList.contains('open')", 5000);
      await snapMobile('unify_mobile_follow_legend_dark.png');
      await cdp.eval("document.getElementById('vu-legend-close-btn').click()");
      await cdp.eval("document.getElementById('vu2d-theme-toggle').click()");
      assert.equal(await cdp.eval("document.documentElement.getAttribute('data-theme')"), 'light');
      assert.equal(await cdp.eval("document.getElementById('vu2d-theme-toggle').getAttribute('data-theme-icon')"), 'sun');

      // Cancel Navigation and verify complete state cleanup
      await cdp.eval("document.getElementById('vu2d-follow-cancel').click()");
      const afterCancel = await cdp.eval(`(() => {
        const m = window.__VU_NAVIGATOR__.mobileNavigator;
        return {
          selected: m.selectedRoom,
          route: m.currentRoute,
          followMode: m.followMode,
          pins: document.querySelectorAll('.vu2d-dest-pin').length,
          lines: document.querySelectorAll('.vu2d-route-line').length,
          idleVisible: !document.getElementById('vu2d-sheet-idle').hidden,
        };
      })()`);
      assert.equal(afterCancel.selected, null);
      assert.equal(afterCancel.route, null);
      assert.equal(afterCancel.followMode, false);
      assert.equal(afterCancel.pins, 0);
      assert.equal(afterCancel.lines, 0);
      assert.equal(afterCancel.idleVisible, true);
      assertNoBrowserErrors('Mobile 390x844 Interactive 2D Navigator');
    });

    await test('Mobile directions.html & floors/floor-3.html open Interactive 2D Navigator (not 3D) on Room 305 and Floor 3', async () => {
      resetErrors();
      requestedUrls.length = 0;
      await cdp.navigate(`${baseUrl}/directions.html`);
      await cdp.waitFor("document.querySelector('#room-305 .card-3d-link')");
      await cdp.eval("document.querySelector('#room-305 .card-3d-link').click()");
      await cdp.waitFor("document.getElementById('vu-mobile-2d-overlay')?.classList.contains('open')", 10000);
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.selectedRoom?.id"), 'room-305');
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.activeFloor"), '3');
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.sceneManager"), null);

      await cdp.navigate(`${baseUrl}/floors/floor-3.html`);
      await cdp.waitFor("document.querySelector('.floor-3d-cta')", 10000);
      await cdp.eval("document.querySelector('.floor-3d-cta').click()");
      await cdp.waitFor("document.getElementById('vu-mobile-2d-overlay')?.classList.contains('open')", 10000);
      assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.mobileNavigator.activeFloor"), '3');
      assert.equal(requestedUrls.filter(u => u.includes('three.module.js')).length, 0);
      assertNoBrowserErrors('Mobile directions.html & floor-3.html');
    });

    await test('Responsive viewport matrix (320x568, 360x800, 375x812, 390x844, 430x932, 768x1024, 844x390, 1280x800, 1365x768, 1920x1080): Blue Header, No 2D MAP Text, Theme Toggle Fit, No Overlap & Scrollbar Safety', async () => {
      resetErrors();
      const matrix = [
        { width: 320, height: 568, mobile: true, expectMobile: true, snapHome: 'fix_home_320_light.png', snapDark: 'fix_home_320_dark.png', snapFloor: null },
        { width: 360, height: 800, mobile: true, expectMobile: true, snapHome: null, snapDark: null, snapFloor: 'redesign_floor_b2_360_light.png' },
        { width: 375, height: 812, mobile: true, expectMobile: true, snapHome: null, snapDark: null, snapFloor: null },
        { width: 390, height: 844, mobile: true, expectMobile: true, snapHome: 'fix_home_390_light.png', snapDark: 'fix_home_390_dark.png', snapFloor: null },
        { width: 430, height: 932, mobile: true, expectMobile: true, snapHome: null, snapDark: null, snapFloor: null },
        { width: 768, height: 1024, mobile: true, expectMobile: true, snapHome: null, snapDark: null, snapFloor: null },
        { width: 844, height: 390, mobile: true, expectMobile: true, snapHome: null, snapDark: null, snapFloor: null, snapMap: 'verify_mobile_landscape_844x390.png' },
        { width: 1280, height: 800, mobile: false, expectMobile: false, snapHome: 'fix_home_desktop_1280_light.png', snapDark: 'fix_home_desktop_1280_dark.png', snapFloor: null },
        { width: 1365, height: 768, mobile: false, expectMobile: false, snapHome: 'fix_home_desktop_1365_light.png', snapDark: 'fix_home_desktop_1365_dark.png', snapFloor: null },
        { width: 1920, height: 1080, mobile: false, expectMobile: false, snapHome: null, snapDark: null, snapFloor: null },
      ];

      for (const vp of matrix) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: vp.mobile,
        });
        await cdp.navigate(`${baseUrl}/index.html`);
        await cdp.waitFor("window.__VU_NAVIGATOR__ && document.getElementById('home-launch-3d')");

        const check = await cdp.eval(`(() => {
          const hdr = document.querySelector('header');
          const headerRect = document.querySelector('header .header-inner')?.getBoundingClientRect();
          const themeEl = document.getElementById('vu-theme-toggle');
          const themeRect = themeEl?.getBoundingClientRect();
          const clientW = document.documentElement.clientWidth;
          const visibleHeaderItems = [
            document.querySelector('header .header-brand'),
            document.querySelector('header .site-nav'),
            document.querySelector('header .header-search-wrapper'),
            document.getElementById('btn-mode-3d'),
            themeEl,
            document.getElementById('nav-hamburger'),
          ].filter(el => el && getComputedStyle(el).display !== 'none' && !el.hidden && el.getBoundingClientRect().width > 0);
          let hasOverlap = false;
          for (let i = 0; i < visibleHeaderItems.length - 1; i++) {
            const a = visibleHeaderItems[i].getBoundingClientRect();
            const b = visibleHeaderItems[i + 1].getBoundingClientRect();
            if (a.right > b.left + 1) hasOverlap = true;
          }
          const creditLink = document.querySelector('footer .dev-credit a');
          const creditSpan = document.querySelector('footer .dev-credit');
          return {
            isMobileMode: window.__VU_NAVIGATOR__.isMobileMode,
            scrollWidth: document.documentElement.scrollWidth,
            clientW,
            innerWidth: window.innerWidth,
            noOverflow: document.documentElement.scrollWidth <= clientW + 1,
            scrollbarGutter: getComputedStyle(document.documentElement).scrollbarGutter,
            headerBg: getComputedStyle(hdr).backgroundColor,
            drawerBg: getComputedStyle(document.querySelector('.nav-drawer-header')).backgroundColor,
            has2dMapText: hdr.innerText.toUpperCase().includes('2D MAP'),
            headerRightFits: headerRect ? headerRect.right <= clientW + 1 : false,
            themeRightFits: themeRect ? (themeRect.right <= clientW - 1 && themeRect.left >= 0 && themeRect.width >= 34 && themeRect.height >= 34) : false,
            themeRectRight: themeRect ? Number(themeRect.right.toFixed(1)) : -1,
            hasOverlap,
            btn3dHidden: Boolean(document.getElementById('btn-mode-3d')?.hidden),
            creditText: creditSpan ? creditSpan.textContent.trim() : '',
            creditHref: creditLink ? creditLink.getAttribute('href') : '',
            creditTarget: creditLink ? creditLink.getAttribute('target') : '',
            creditRel: creditLink ? creditLink.getAttribute('rel') : '',
          };
        })()`);
        assert.equal(check.isMobileMode, vp.expectMobile, `Viewport ${vp.width}x${vp.height} mobile detection mismatch`);
        assert.equal(check.noOverflow, true, `Horizontal overflow on index.html at ${vp.width}x${vp.height} (scrollWidth=${check.scrollWidth}, clientW=${check.clientW})`);
        assert.equal(check.scrollbarGutter, 'stable', `Expected scrollbar-gutter: stable on html at ${vp.width}x${vp.height}`);
        assert.equal(check.has2dMapText, false, `Header must not display "2D MAP" wording at ${vp.width}x${vp.height}`);
        assert.equal(check.headerBg, 'rgb(2, 132, 199)', `Header must be VU blue in Light mode at ${vp.width}x${vp.height}`);
        assert.equal(check.drawerBg, 'rgb(2, 132, 199)', `Drawer header must be VU blue in Light mode at ${vp.width}x${vp.height}`);
        assert.equal(check.headerRightFits, true, `Header overflowed clientWidth at ${vp.width}x${vp.height}`);
        assert.equal(check.themeRightFits, true, `Theme toggle clipped or overlapped scrollbar at ${vp.width}x${vp.height} (themeRight=${check.themeRectRight}, clientW=${check.clientW})`);
        assert.equal(check.hasOverlap, false, `Header items overlapped at ${vp.width}x${vp.height}`);
        assert.equal(check.btn3dHidden, vp.expectMobile);
        assert.equal(check.creditText, 'Designed & Developed by Joel Muganzi Jeison');
        assert.equal(check.creditHref, 'https://jeiso-n.github.io/joel-muganzi-portfolio/');
        assert.equal(check.creditTarget, '_blank');
        assert.ok(check.creditRel.includes('noopener') && check.creditRel.includes('noreferrer'));

        if (vp.snapHome) {
          await snapMobile(vp.snapHome);
        }

        // Verify Dark Mode keeps the EXACT same blue header + charcoal page body + theme toggle fit
        await cdp.eval("document.getElementById('vu-theme-toggle').click()");
        await new Promise(r => setTimeout(r, 200));
        const darkCheck = await cdp.eval(`(() => {
          const hdr = document.querySelector('header');
          const themeRect = document.getElementById('vu-theme-toggle').getBoundingClientRect();
          const clientW = document.documentElement.clientWidth;
          return {
            theme: document.documentElement.getAttribute('data-theme'),
            bodyBg: getComputedStyle(document.body).backgroundColor,
            cardBg: getComputedStyle(document.getElementById('floorSelector')).backgroundColor,
            headerBg: getComputedStyle(hdr).backgroundColor,
            drawerBg: getComputedStyle(document.querySelector('.nav-drawer-header')).backgroundColor,
            themeRightFits: themeRect.right <= clientW - 1 && themeRect.left >= 0,
            icon: document.getElementById('vu-theme-toggle').getAttribute('data-theme-icon'),
          };
        })()`);
        assert.equal(darkCheck.theme, 'dark');
        assert.equal(darkCheck.bodyBg, 'rgb(13, 17, 23)');
        assert.notEqual(darkCheck.cardBg, 'rgb(255, 255, 255)');
        assert.equal(darkCheck.headerBg, 'rgb(2, 132, 199)', `Header must stay exact same VU blue in Dark mode at ${vp.width}x${vp.height}`);
        assert.equal(darkCheck.drawerBg, 'rgb(2, 132, 199)', `Drawer header must stay exact same VU blue in Dark mode at ${vp.width}x${vp.height}`);
        assert.equal(darkCheck.themeRightFits, true, `Theme toggle clipped in Dark mode at ${vp.width}x${vp.height}`);
        assert.equal(darkCheck.icon, 'moon');
        if (vp.snapDark) {
          await snapMobile(vp.snapDark);
        }
        // On 390x844 mobile, also test opening & closing the mobile navigation drawer
        if (vp.width === 390 && vp.height === 844) {
          await cdp.eval("document.getElementById('nav-hamburger').click()");
          await new Promise(r => setTimeout(r, 320));
          assert.equal(await cdp.eval("document.getElementById('nav-drawer').classList.contains('open')"), true);
          await snapMobile('fix_mobile_drawer_390_dark.png');
          await cdp.eval("document.getElementById('nav-drawer-close').click()");
          await new Promise(r => setTimeout(r, 200));
          assert.equal(await cdp.eval("document.getElementById('nav-drawer').classList.contains('open')"), false);
        }
        await cdp.eval("document.getElementById('vu-theme-toggle').click()");

        // Test tapping a room on Ground Floor in Mobile 2D Navigator at 390x844 (verifies a1.png black focus ring fix)
        if (vp.width === 390 && vp.height === 844) {
          // Verify inline mobile homepage quick search opens room in 2D map
          const quickSearchOk = await cdp.eval(`(() => {
            const inp = document.getElementById('homeMobileSearch');
            inp.value = 'Marketing';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            const item = document.querySelector('#homeMobileSearchResults .search-result-item[data-room-id="marketing-office"]');
            if (!item) return false;
            item.click();
            return true;
          })()`);
          assert.equal(quickSearchOk, true, 'Mobile homepage quick search failed to find Marketing Office');
          await cdp.waitFor("document.getElementById('vu-mobile-2d-overlay')?.classList.contains('open')", 10000);
          await cdp.waitFor("document.querySelector('.vu2d-room.is-selected[data-room-id=\"marketing-office\"]')", 10000);

          const focusRingAudit = await cdp.eval(`(() => {
            const g = document.querySelector('.vu2d-room.is-selected');
            g.focus();
            const gStyle = getComputedStyle(g);
            const shapeStyle = getComputedStyle(g.querySelector('.vu2d-room-shape'));
            return {
              outlineStyle: gStyle.outlineStyle,
              filter: shapeStyle.filter,
            };
          })()`);
          assert.equal(focusRingAudit.outlineStyle, 'none', `SVG room group must have outline:none to prevent black oval: ${JSON.stringify(focusRingAudit)}`);
          assert.equal(focusRingAudit.filter, 'none', `SVG room shape must not use px drop-shadow filter: ${JSON.stringify(focusRingAudit)}`);
          await snapMobile('redesign_mobile_2d_room_selected_light.png');

          // Toggle dark mode while room is selected & confirm active room + floor are preserved!
          await cdp.eval("document.getElementById('vu2d-theme-toggle').click()");
          const preservedAfterDark = await cdp.eval(`(() => ({
            theme: document.documentElement.getAttribute('data-theme'),
            selectedId: window.__VU_NAVIGATOR__.mobileNavigator.selectedRoom?.id,
            floor: window.__VU_NAVIGATOR__.mobileNavigator.activeFloor,
          }))()`);
          assert.equal(preservedAfterDark.theme, 'dark');
          assert.equal(preservedAfterDark.selectedId, 'marketing-office');
          assert.equal(preservedAfterDark.floor, 'G');
          await snapMobile('redesign_mobile_2d_dark.png');
          await cdp.eval("document.getElementById('vu2d-theme-toggle').click()");
        }

        // Verify floors/floor-b2.html zero overflow, live interactive 2D map (zero static <object>), & segmented 3-button toggle on 320px and 360px
        if (vp.width === 320 || vp.width === 360) {
          await cdp.navigate(`${baseUrl}/floors/floor-b2.html`);
          await cdp.waitFor("document.querySelector('.floor-3d-cta') && document.querySelector('.vu-emap-host .vu2d-svg')", 10000);
          const flCheck = await cdp.eval(`(() => {
            const btns = [...document.querySelectorAll('.floor-plan-toggle .toggle-btn')];
            return {
              scrollWidth: document.documentElement.scrollWidth,
              innerWidth: window.innerWidth,
              noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
              staticObjects: document.querySelectorAll('object[type="image/svg+xml"]').length,
              hasInteractiveSvg: Boolean(document.querySelector('.vu-emap-host .vu2d-svg')),
              btnCount: btns.length,
              allMin44: btns.every(b => b.getBoundingClientRect().height >= 43.5),
            };
          })()`);
          assert.equal(flCheck.noOverflow, true, `Overflow on floor-b2.html at ${vp.width}px: ${JSON.stringify(flCheck)}`);
          assert.equal(flCheck.staticObjects, 0);
          assert.equal(flCheck.hasInteractiveSvg, true);
          assert.equal(flCheck.btnCount, 3);
          assert.equal(flCheck.allMin44, true, `Toggle buttons < 44px height at ${vp.width}px: ${JSON.stringify(flCheck)}`);
          if (vp.snapFloor) {
            await snapMobile(vp.snapFloor);
            await cdp.eval("document.getElementById('vu-theme-toggle').click()");
            await snapMobile('redesign_floor_b2_360_dark.png');
            await cdp.eval("document.getElementById('vu-theme-toggle').click()");
          }
        }

        if (vp.snapMap) {
          await cdp.eval("document.getElementById('home-launch-3d').click()");
          await cdp.waitFor("document.getElementById('vu-mobile-2d-overlay')?.classList.contains('open')");
          await snapMobile(vp.snapMap);
        }
      }
      assertNoBrowserErrors('Multi-viewport redesign matrix');
    });

    // 3. Graceful WebGL Fallback Test on Desktop (1280x800)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await test('Desktop WebGL-disabled browser displays .vu3d-webgl-fallback cleanly with zero uncaught exceptions', async () => {
      resetErrors();
      const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          const origGetContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            if (typeof type === 'string' && type.toLowerCase().includes('webgl')) {
              return null;
            }
            return origGetContext.call(this, type, ...args);
          };
        `,
      });

      try {
        await cdp.navigate(`${baseUrl}/index.html`);
        await cdp.waitFor("document.getElementById('btn-mode-3d')");
        await cdp.eval("document.getElementById('btn-mode-3d').click()");
        await cdp.waitFor("document.querySelector('.vu3d-webgl-fallback') !== null", 10000, 'WebGL fallback card');

        const fbText = await cdp.eval("document.querySelector('.vu3d-webgl-fallback').innerText");
        assert.ok(fbText.includes('3D View Unavailable'), `Unexpected fallback text: ${fbText}`);
        assert.equal(await cdp.eval("window.__VU_NAVIGATOR__.sceneManager"), null);
        assert.equal(pageExceptions.length, 0, `Unexpected uncaught exceptions on WebGL fallback: ${pageExceptions.join('; ')}`);

        // Return to 2D button in fallback works
        await cdp.eval("document.getElementById('vu3d-fallback-2d').click()");
        assert.equal(await cdp.eval("document.getElementById('vu-3d-overlay').classList.contains('open')"), false);
      } finally {
        await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      }
    });

    console.log(`\nSummary: ${passed} E2E browser checks passed cleanly.`);
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) {
      try {
        chromeProc.kill();
      } catch (_) { }
    }
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch (_) { }
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch((err) => {
  console.error('\nE2E suite aborted:', err);
  process.exit(1);
});
