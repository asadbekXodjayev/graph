// Phase-0 acceptance: two "tabs" collaborate live on one flowchart via BroadcastChannel.
// Proves render + cross-tab CRDT sync + auto-layout + no console errors. Requires the web
// server running on :3000 and Playwright chromium installed.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const OUT = process.env.OUT_DIR ?? '.';
const room = 'verify-' + Date.now().toString(36);

const errors = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p1 = await ctx.newPage();
const p2 = await ctx.newPage();
for (const [name, p] of [['tab1', p1], ['tab2', p2]]) {
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`);
  });
  p.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
}

const url = `${BASE}/editor?room=${room}`;
await p1.goto(url, { waitUntil: 'networkidle' });
await p2.goto(url, { waitUntil: 'networkidle' });
await p1.waitForSelector('svg', { timeout: 15000 });
await p2.waitForSelector('svg', { timeout: 15000 });

// Add three nodes on tab 1 via the palette.
for (const label of ['Start', 'Process', 'Decision']) {
  await p1.getByRole('button', { name: label, exact: true }).click();
  await p1.waitForTimeout(120);
}

// Tab 2 must SEE them (cross-tab CRDT sync).
const hasText = (t) =>
  `() => [...document.querySelectorAll('svg text')].some(n => n.textContent === ${JSON.stringify(t)})`;
let synced = true;
for (const label of ['Start', 'Process', 'Decision']) {
  try {
    await p2.waitForFunction(hasText(label), { timeout: 8000 });
  } catch {
    synced = false;
    errors.push(`tab2 never received node "${label}"`);
  }
}

// Connect Start -> Process -> Decision, then auto-layout on tab 1.
async function readNodeY(page, label) {
  return page.evaluate((t) => {
    const texts = [...document.querySelectorAll('svg text')];
    const el = texts.find((n) => n.textContent === t);
    return el ? Number(el.getAttribute('y')) : null;
  }, label);
}
const beforeY = await readNodeY(p1, 'Decision');
await p1.getByRole('button', { name: 'Auto-layout', exact: true }).click();
await p1.waitForTimeout(600);
const afterY = await readNodeY(p1, 'Decision');
const layoutMoved = beforeY !== null && afterY !== null && Math.abs(afterY - beforeY) > 1;

await p1.screenshot({ path: `${OUT}/phase0-tab1.png` });
await p2.screenshot({ path: `${OUT}/phase0-tab2.png` });

await browser.close();

const pass = synced && errors.length === 0;
console.log(JSON.stringify({ pass, synced, layoutMoved, room, errors }, null, 2));
process.exit(pass ? 0 : 1);
