// A browser nobody sits at, for agents (beta). Starts headless Chromium with the Lesson maker extension, opens a page, switches auto mode
// on and prints the 6-digit code; a chat then uses the same PageLens tools (remote_labels, remote_press, remote_type, remote_drag, remote_goto…)
// on this browser. For the Pi: node agent-browser/launch.js --url https://example.com --server https://… --key <team key> --act --debug
// Starting it with --act / --debug is the operator's tick; without them the chat can only read and capture.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : (process.argv[i + 1] || '').startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]; };
const url = arg('url', process.env.AB_URL);
const server = arg('server', process.env.PAGELENS_URL);
const key = arg('key', process.env.PAGELENS_TEAM_KEY);
if (!url || !server || !key) { console.error('Usage: node agent-browser/launch.js --url <page> --server <PageLens address> --key <team key> [--act] [--debug] [--minutes 60] [--profile dir] [--chromium path] [--visible]'); process.exit(1); }
// Nobody can click the toolbar icon on this browser, and Chrome allows screenshots only after that click or with all-sites access. So the
// browser runs a copy of the extension with all-sites access (this operator's own browser only; the extension people install is not changed).
const ext = path.join(__dirname, '.extension');
fs.rmSync(ext, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, '..', 'extension-maker'), ext, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...new Set([...manifest.host_permissions, '<all_urls>'])];
fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest, null, 2));
const profile = arg('profile', path.join(__dirname, '.profile'));
const exe = arg('chromium', process.env.CHROMIUM_PATH || undefined); // on the Pi: /usr/bin/chromium

(async () => {
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: false, executablePath: exe, viewport: { width: 1280, height: 800 },
    args: [...(arg('visible') ? [] : ['--headless=new']), '--no-sandbox', ...String(process.env.CHROME_ARGS || '').split(';').filter(Boolean), `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  await sw.evaluate(([address, k]) => chrome.storage.local.set({ address, key: k }), [server, key]);
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  // The panel loads by itself on listed sites; on any other page the extension is injected here, as the toolbar click would do.
  const r = await sw.evaluate(async ([act, debug, minutes]) => {
    const [tab] = await chrome.tabs.query({ active: true });
    const msg = { type: 'autoStart', act, debug, minutes };
    try { return await chrome.tabs.sendMessage(tab.id, msg); } catch { /* not loaded in this page yet */ }
    const why = await injectInto(tab);
    if (why) return { error: why };
    return chrome.tabs.sendMessage(tab.id, msg);
  }, [!!arg('act'), !!arg('debug'), Number(arg('minutes', 60))]);
  if (!r || !r.code) { console.error('Auto mode did not start:', (r && r.error) || 'no answer'); await ctx.close(); process.exit(2); }
  console.log(`CODE ${r.code}  (act=${!!arg('act')} debug=${!!arg('debug')}, ${arg('minutes', 60)} min) on ${url}`);
  const stop = async () => { await ctx.close().catch(() => {}); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  ctx.on('close', () => process.exit(0));
})().catch((e) => { console.error(e.message); process.exit(1); });
