// End-to-End Happy-Path Test using Vite Preview + Headless Chrome CDP (Node 24 native WebSocket)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

function resolveChromePath() {
  const fromEnv = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || process.env.GOOGLE_CHROME_BIN;
  if (fromEnv) return fromEnv;

  const candidates = process.platform === 'win32'
    ? [
        path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')
      ]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  return candidates.find((p) => p && fs.existsSync(p)) || '';
}

const CHROME_PATH = resolveChromePath();
const PREVIEW_PORT = 4173;
const CDP_PORT = 9231;
const BASE_URL = `http://localhost:${PREVIEW_PORT}/`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`JS Exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async screenshot(outFile) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(outFile, Buffer.from(res.data, 'base64'));
  }

  close() {
    this.ws.close();
  }
}

async function runE2E() {
  if (!CHROME_PATH || !fs.existsSync(CHROME_PATH)) {
    console.log('SKIP: Chrome executable not found. Set CHROME_PATH to run headless E2E.');
    process.exit(0);
  }

  const userDataDir = path.join(os.tmpdir(), `pawhealth-e2e-${Date.now()}`);

  const previewProc = spawn(
    process.platform === 'win32' ? 'node' : 'npx',
    process.platform === 'win32'
      ? [path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PREVIEW_PORT), '--strictPort']
      : ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    { stdio: 'ignore' }
  );

  let chromeProc = null;
  let cdp = null;

  try {
    await waitForHttp(BASE_URL);

    chromeProc = spawn(CHROME_PATH, [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1280,860',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank'
    ], { stdio: 'ignore' });

    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const pages = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const target = pages.find((p) => p.type === 'page') || pages[0];
    assert.ok(target && target.webSocketDebuggerUrl, 'No CDP page target found');

    cdp = new CDPClient(target.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const consoleErrors = [];
    const pageErrors = [];
    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(JSON.stringify(msg.params.args));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(JSON.stringify(msg.params.exceptionDetails));
      }
    });

    await cdp.send('Page.navigate', { url: BASE_URL });
    await sleep(1200);

    // 0. Verify Page 1 (Landing: Hero + How it Works) is visible and Page 2 (#page-app) is hidden, then enter Page 2
    const landingVisible = await cdp.eval(`!document.querySelector('#page-landing')?.hidden`);
    const appInitiallyHidden = await cdp.eval(`Boolean(document.querySelector('#page-app')?.hidden)`);
    assert.equal(landingVisible, true, 'Page 1 (#page-landing) should be visible on initial load');
    assert.equal(appInitiallyHidden, true, 'Page 2 (#page-app) should be hidden on initial load');

    await cdp.eval(`document.querySelector('[data-enter-app]')?.click()`);
    await sleep(400);
    const appVisible = await cdp.eval(`!document.querySelector('#page-app')?.hidden`);
    const accountGateOpened = await cdp.eval(`!document.querySelector('#account-modal')?.hidden`);
    assert.equal(appVisible, true, 'Page 2 (#page-app) should become visible after clicking Open app');
    assert.equal(accountGateOpened, true, 'Accounts & Sign-In screen should open on Page 2');
    await cdp.eval(`document.querySelector('[data-close-account]')?.click()`);
    await sleep(250);

    // 1. Verify initial dashboard loaded Milo cleanly
    const initialPet = await cdp.eval(`document.querySelector('[data-pet-tabs-container] .pet-tab.active')?.textContent?.trim()`);
    assert.ok(initialPet && initialPet.includes('Milo'), `Expected active pet Milo, got: ${initialPet}`);

    const captureWalkthrough = process.argv.includes('--capture-walkthrough');
    if (captureWalkthrough) {
      await cdp.eval(`document.querySelector('#dashboard')?.scrollIntoView({ behavior: 'instant' })`);
      await sleep(300);
      await cdp.screenshot(path.join(process.cwd(), 'docs', 'walkthrough-1-dashboard.png'));
    }

    // 2. Switch to Luna and back to Milo
    await cdp.eval(`document.querySelector('[data-species-switch] [data-pet-id="luna"]')?.click()`);
    await sleep(300);
    const lunaActive = await cdp.eval(`document.querySelector('[data-pet-tabs-container] .pet-tab.active')?.textContent?.trim()`);
    assert.ok(lunaActive && lunaActive.includes('Luna'), `Expected Luna active, got: ${lunaActive}`);
    await cdp.eval(`document.querySelector('[data-species-switch] [data-pet-id="milo"]')?.click()`);
    await sleep(300);

    // 3. Open Growth Chart modal & verify SVG curve rendered
    await cdp.eval(`document.querySelector('[data-open-growth]')?.click()`);
    await sleep(400);
    const growthVisible = await cdp.eval(`!document.querySelector('#growth-modal')?.hidden`);
    const hasSvg = await cdp.eval(`document.querySelectorAll('#growth-chart-svg-container svg').length > 0`);
    assert.equal(growthVisible, true, 'Growth modal should open');
    assert.equal(hasSvg, true, 'Growth chart SVG should render');
    if (captureWalkthrough) {
      await cdp.screenshot(path.join(process.cwd(), 'docs', 'walkthrough-2-growth.png'));
    }
    await cdp.eval(`document.querySelector('[data-close-growth-modal]')?.click()`);
    await sleep(200);

    // 4. Open Vet Prep modal & verify checklist items
    await cdp.eval(`document.querySelector('[data-open-vet-prep]')?.click()`);
    await sleep(350);
    const prepCount = await cdp.eval(`document.querySelectorAll('#vet-prep-list .vet-prep-row').length`);
    assert.ok(prepCount >= 3, `Expected >= 3 vet prep checklist items, got ${prepCount}`);
    if (captureWalkthrough) {
      await cdp.screenshot(path.join(process.cwd(), 'docs', 'walkthrough-3-vet-prep.png'));
    }
    await cdp.eval(`document.querySelector('[data-close-vet-prep]')?.click()`);
    await sleep(200);

    // 5. Open Reminders modal & test Advisory Dose Calculator
    await cdp.eval(`document.querySelector('[data-open-reminders]')?.click()`);
    await sleep(350);
    await cdp.eval(`
      const w = document.querySelector('#dose-calc-weight');
      const p = document.querySelector('#dose-calc-preset');
      w.value = '25';
      p.value = 'glucosamine';
      document.querySelector('#btn-calc-dose')?.click();
    `);
    await sleep(200);
    const doseText = await cdp.eval(`document.querySelector('#dose-calc-output')?.textContent`);
    assert.ok(doseText && doseText.includes('500 mg'), `Expected 500 mg dose output, got: ${doseText}`);
    if (captureWalkthrough) {
      await cdp.screenshot(path.join(process.cwd(), 'docs', 'walkthrough-4-reminders.png'));
    }
    await cdp.eval(`document.querySelector('[data-close-reminders-modal]')?.click()`);
    await sleep(200);

    // 6. Open Household modal, verify multi-pet roster & role-based permission lock
    await cdp.eval(`document.querySelector('[data-open-household]')?.click()`);
    await sleep(300);
    const rosterCount = await cdp.eval(`document.querySelectorAll('#household-pets-roster .household-pet-card').length`);
    assert.ok(rosterCount >= 2, `Expected >= 2 pets in household roster, got ${rosterCount}`);
    await cdp.eval(`(() => {
      const btns = [...document.querySelectorAll('#household-members-list button')];
      const useRole = btns.find((b) => b.textContent.trim() === 'Use Role');
      useRole?.click();
    })()`);
    await sleep(200);
    const resetLockedForCaregiver = await cdp.eval(`document.querySelector('[data-reset-demo]')?.disabled`);
    assert.equal(resetLockedForCaregiver, true, 'Reset Demo should be disabled for Caregiver role');
    // Switch back to Owner
    await cdp.eval(`(() => {
      const btns = [...document.querySelectorAll('#household-members-list button')];
      const ownerBtn = btns.find((b) => b.textContent.trim() === 'Use Role');
      ownerBtn?.click();
    })()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-close-household]')?.click()`);
    await sleep(200);

    // 7. Click the 3-dots sidebar user profile button & test multi-user account creation + switch
    await cdp.eval(`document.querySelector('.user-row')?.click()`);
    await sleep(300);
    const accountVisible = await cdp.eval(`!document.querySelector('#account-modal')?.hidden`);
    assert.equal(accountVisible, true, '3-dots user-row button should open #account-modal');
    await cdp.eval(`document.querySelector('[data-account-tab="signup"]')?.click()`);
    await sleep(150);
    await cdp.eval(`(() => {
      document.querySelector('#signup-name').value = 'Alex Patel';
      document.querySelector('#signup-email').value = 'alex@example.com';
      document.querySelector('#signup-password').value = 'secret123';
      document.querySelector('#account-signup-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    })()`);
    await sleep(400);
    const greetingText = await cdp.eval(`document.querySelector('[data-user-greeting]')?.textContent?.trim()`);
    assert.ok(greetingText && greetingText.includes('Alex Patel'), `Expected greeting for Alex Patel, got: ${greetingText}`);
    // Switch back to Harshika
    await cdp.eval(`document.querySelector('.user-row')?.click()`);
    await sleep(250);
    await cdp.eval(`(() => {
      const btn = [...document.querySelectorAll('#account-users-list button')].find((b) => b.textContent.trim() === 'Switch');
      btn?.click();
    })()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-close-account]')?.click()`);
    await sleep(200);

    // 8. Test Reset Demo button (override confirm to return true)
    await cdp.eval(`
      localStorage.setItem('pawhealth-photo-timeline', JSON.stringify([{ id: 'p1', petId: 'milo' }]));
      window.confirm = () => true;
      document.querySelector('[data-reset-demo]')?.click();
    `);
    await sleep(350);
    const timelineAfterReset = await cdp.eval(`localStorage.getItem('pawhealth-photo-timeline')`);
    assert.equal(timelineAfterReset, null, 'Reset Demo should clear photo timeline key');

    assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);

    console.log('✓ E2E Happy-Path Passed: Dashboard, Pet Switch, Growth Chart, Vet Prep, Dose Calc, Reset Demo (0 console/page errors).');
  } finally {
    try { cdp?.close(); } catch {}
    try { if (chromeProc) chromeProc.kill(); } catch {}
    try { previewProc.kill(); } catch {}
    await sleep(300);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

runE2E().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
