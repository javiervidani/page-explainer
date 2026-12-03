// Service worker of the team extension: takes the picture of the tab and sends it to PageLens.
// The upload is made here (not in the page) so the page can never see the key.
importScripts('log.js', 'remote.js'); // the log, then auto mode (the calls to the server)

// The sites where the panel loads by itself are the manifest's content-script matches (one list, in manifest.json). Each pattern becomes a
// regular expression, so a pattern with a path (GitHub Copilot: github.com/copilot*) stays inside that path, not all of GitHub.
const esc = (x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
const SITE_RES = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => {
  const [, host, path] = m.match(/^https?:\/\/([^/]+)(\/.*)$/);
  const h = host.startsWith('*.') ? '(?:[^/]+\\.)?' + esc(host.slice(2)) : esc(host);
  return new RegExp('^https?://' + h + '(?::\\d+)?' + esc(path).replace(/\*/g, '.*') + '$');
});
const onSite = (url) => SITE_RES.some((re) => re.test(url || ''));
// A listed site on a page the panel does not load by itself (Gemini outside /app, for example) is still that site: the icon click adds the
// panel, and pressing and typing stay allowed there. Path-limited patterns (GitHub Copilot) are left out: the rest of GitHub is not listed.
const HOST_RES = chrome.runtime.getManifest().content_scripts[0].matches.filter((m) => !m.includes('github.com')).map((m) => {
  const host = m.match(/^https?:\/\/([^/]+)\//)[1];
  return new RegExp('^https?://' + (host.startsWith('*.') ? '(?:[^/]+\\.)?' + esc(host.slice(2)) : esc(host)) + '(?::\\d+)?/');
});
const listedHost = (url) => HOST_RES.some((re) => re.test(url || ''));

// Any other page works too, but only after the author clicks the toolbar icon on it (activeTab): the content files are then injected
// into that one tab. Never on these sites (mail, banks, passwords, sign-in pages), where a saved screen would hold private data.
const NEVER = ['mail.google.com', 'accounts.google.com', 'outlook.live.com', 'outlook.office.com', 'outlook.office365.com', 'login.microsoftonline.com',
  'paypal.com', '1password.com', 'bitwarden.com', 'lastpass.com', 'dashlane.com', 'chase.com', 'wellsfargo.com', 'bankofamerica.com'];
const blockedHost = (host) => NEVER.some((s) => host === s || host.endsWith('.' + s));
const CONTENT_FILES = ['content/util.js', 'content/log.js', 'content/state.js', 'content/styles.js', 'content/ui.js', 'content/labels.js', 'content/picker.js',
  'content/finder.js', 'content/actions.js', 'content/prompt.js', 'content/act.js', 'content/remote.js', 'content/views.js', 'content/main.js']; // same order as manifest.json

// The tabs where the icon click injected the panel. Kept in session storage because the service worker can sleep.
async function injectedTabs() { return new Set((await chrome.storage.session.get({ injected: [] })).injected); }
async function setInjected(set) { await chrome.storage.session.set({ injected: [...set] }); }
chrome.tabs.onRemoved.addListener(async (id) => { const set = await injectedTabs(); if (set.delete(id)) await setInjected(set); });
// A full page load drops the injected panel, so the tab is no longer allowed until the author clicks the icon again.
chrome.tabs.onUpdated.addListener(async (id, info) => {
  if (info.status !== 'loading') return;
  const set = await injectedTabs();
  if (set.delete(id)) await setInjected(set);
});

async function injectInto(tab) {
  let url;
  try { url = new URL(tab.url); } catch { return 'לא ניתן לעבוד על הדף הזה (כתובת פנימית של הדפדפן).'; }
  if (!/^https?:$/.test(url.protocol)) return 'לא ניתן לעבוד על הדף הזה (רק דפי http/https).';
  if (blockedHost(url.hostname)) return 'באתר הזה ההרחבה לא עובדת (דואר, בנק או סיסמאות).';
  try {
    // The flag tells the page files this is not a listed site, so auto mode there can read and capture but never press or type.
    if (!listedHost(tab.url)) await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { (window.LessonMaker = window.LessonMaker || {}).injected = true; } });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: CONTENT_FILES });
  } catch (e) {
    return `לא הצלחתי לפתוח את ההרחבה בדף הזה: ${e.message}`;
  }
  const set = await injectedTabs();
  set.add(tab.id);
  await setInjected(set);
  return '';
}

// captureVisibleTab photographs whatever tab is in front, so first make sure that is the notebook tab that asked.
async function checkVisible(senderTab) {
  const tab = await chrome.tabs.get(senderTab.id);
  let host = '';
  try { host = new URL(tab.url).hostname; } catch { /* no address */ }
  if (!tab.active) return 'הלשונית אינה בחזית, לכן לא מצלמים.';
  if (blockedHost(host)) return 'באתר הזה ההרחבה לא עובדת.';
  if (!onSite(tab.url) && !(await injectedTabs()).has(tab.id)) return 'הלשונית אינה ברשימת האתרים. לחצו על סמל ההרחבה (📸) בלשונית הזאת.';
  return '';
}


async function settings() {
  const { address = '', key = '' } = await chrome.storage.local.get(['address', 'key']);
  return { base: address.trim().replace(/\/+$/, ''), key: key.trim() };
}

// Keeps only payload.crop (CSS pixels) of the picture. The frame's box moves with it, and the page size becomes the crop's size,
// so the box positions stay in the picture's own units.
async function cropImage(dataUrl, payload) {
  const c = payload.crop;
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const scale = bitmap.width / payload.page.width;
  const canvas = new OffscreenCanvas(Math.round(c.width * scale), Math.round(c.height * scale));
  canvas.getContext('2d').drawImage(bitmap, Math.round(c.x * scale), Math.round(c.y * scale), canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const target = payload.target && { ...payload.target, box: { ...payload.target.box, x: payload.target.box.x - c.x, y: payload.target.box.y - c.y } };
  return { image: `data:image/jpeg;base64,${btoa(binary)}`, payload: { ...payload, crop: null, target, page: { ...payload.page, width: c.width, height: c.height } } };
}

// Takes the visible tab as a JPEG and uploads it with the details the page collected.
async function saveCapture(payload, sender) {
  const { base, key } = await settings();
  if (!base || !key) return { error: 'חסרות הגדרות: כתובת PageLens ומפתח צוות. פתחו את ההגדרות (⚙️).' };
  const hidden = await checkVisible(sender.tab).catch(() => 'לא הצלחתי לבדוק את הלשונית.');
  if (hidden) return { error: hidden };
  let image;
  try {
    image = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 85 });
  } catch (err) {
    // Chrome allows taking the picture only after the person clicked the extension's toolbar icon on this tab.
    if (/activeTab|all_urls/.test(err.message)) return { error: 'כדי לצלם, לחצו פעם אחת על סמל ההרחבה (📸) בסרגל הכלים של הדפדפן, ואז שמרו שוב.' };
    return { error: `לא הצלחתי לצלם את המסך: ${err.message}` };
  }
  if (payload.crop) {
    try {
      const cropped = await cropImage(image, payload);
      image = cropped.image;
      payload = cropped.payload;
    } catch (err) {
      logEvent('worker', `crop failed, saving the whole screen: ${err.message}`);
    }
  }
  let res;
  try {
    res = await fetch(`${base}/captures`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key },
      body: JSON.stringify({ ...payload, mimeType: 'image/jpeg', image }),
    });
  } catch {
    return { error: 'לא הצלחתי להגיע לשרת. בדקו את הכתובת ואת החיבור לאינטרנט.' };
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) return { error: 'המפתח שגוי או שפג תוקפו.' };
  if (res.status === 403) return { error: 'המפתח הזה אינו מפתח צוות. בקשו מפתח צוות.' };
  if (!res.ok) return { error: body.error || `השרת ענה ${res.status}` };
  return { ok: true, ...body };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'saveCapture') {
    saveCapture(msg.payload, sender).then(sendResponse, (err) => sendResponse({ error: err.message }));
    return true; // the answer comes later
  }
  if (msg && msg.type && msg.type.startsWith('log')) {
    logMessage(msg).then(sendResponse, () => sendResponse({ lines: [] }));
    return true;
  }
  if (msg && msg.type && msg.type.startsWith('remote')) {
    remoteMessage(msg, sender).then(sendResponse, (err) => sendResponse({ error: err.message }));
    return true;
  }
  if (msg && msg.type === 'openSettings') chrome.runtime.openOptionsPage();
});

// The icon normally opens or closes the panel. After auto mode was refused for lack of permission, the next click is the
// permission itself (activeTab), so it must not close the panel: it asks the page to try again instead.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  let host = '';
  try { host = new URL(tab.url).hostname; } catch { /* no address */ }
  if (!onSite(tab.url) && !(await injectedTabs()).has(tab.id)) {
    const why = await injectInto(tab);
    if (why) {
      chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
      return chrome.action.setTitle({ tabId: tab.id, title: why });
    }
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  }
  const retry = needGrant.delete(tab.id);
  chrome.tabs.sendMessage(tab.id, { type: retry ? 'retryArm' : 'toggle' }).catch(() => {});
});
