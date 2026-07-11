// End-to-end connected flow: register -> dashboard -> create project -> open editor ->
// collaborate through the REAL backend WebSocket server (WebSocketProvider, not BroadcastChannel).
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT_DIR ?? '.';
const email = `u_${Date.now().toString(36)}@example.com`;
const errors = [];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p1 = await ctx.newPage();
const p2 = await ctx.newPage();
for (const [tag, page] of [['tab1', p1], ['tab2', p2]]) {
  page.on('pageerror', (e) => errors.push(`${tag} ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${tag} console ${m.text()}`);
  });
}

let onDashboard = false;
let inEditor1 = false;
let inEditor2 = false;
let synced = false;
let projectUrl = '';

try {
  // Register through the UI
  await p1.goto(BASE + '/register', { waitUntil: 'networkidle' });
  await p1.fill('input[type=email]', email);
  await p1.fill('input[type=password]', 'password123');
  await p1.getByRole('button', { name: 'Create account' }).click();
  await p1.waitForURL('**/dashboard', { timeout: 15000 });
  onDashboard = true;

  // Create a flowchart project -> lands in the editor at /p/<id>
  await p1.getByRole('button', { name: '+ New flowchart' }).click();
  await p1.waitForURL('**/p/**', { timeout: 15000 });
  projectUrl = p1.url();
  await p1.waitForSelector('svg', { timeout: 15000 });
  inEditor1 = true;

  // Second tab (same account) opens the same project — sync must go through the SERVER
  await p2.goto(projectUrl, { waitUntil: 'networkidle' });
  await p2.waitForSelector('svg', { timeout: 15000 });
  inEditor2 = true;
  await p1.waitForTimeout(1200); // allow WS connect + sync

  // Add a node in tab 1
  await p1.getByRole('button', { name: 'Process', exact: true }).click();

  // Tab 2 must receive it via the backend
  await p2.waitForFunction(
    () => [...document.querySelectorAll('svg text')].some((t) => t.textContent === 'Process'),
    { timeout: 10000 },
  );
  synced = true;
} catch (e) {
  errors.push('flow: ' + (e?.message ?? String(e)).split('\n')[0]);
} finally {
  await p1.screenshot({ path: `${OUT}/connected-tab1.png` }).catch(() => {});
  await p2.screenshot({ path: `${OUT}/connected-tab2.png` }).catch(() => {});
  await browser.close();
}

const pass = onDashboard && inEditor1 && inEditor2 && synced && errors.length === 0;
console.log(JSON.stringify({ pass, onDashboard, inEditor1, inEditor2, synced, projectUrl, errors }, null, 2));
process.exit(pass ? 0 : 1);
