// Auto mode, service-worker side: arm, ask for work, answer, stop. Loaded by background.js (importScripts).
// The loop itself runs in the notebook tab, so closing the tab ends it; the key stays here.

async function remoteCall(path, method, body, timeoutMs) {
  const { base, key } = await settings();
  if (!base || !key) return { error: 'חסרות הגדרות: כתובת PageLens ומפתח צוות. פתחו את ההגדרות (⚙️).' };
  let res;
  try {
    res = await fetch(`${base}/remote/${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-api-key': key },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { error: 'לא הצלחתי להגיע לשרת.' };
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) return { error: 'המפתח שגוי או שפג תוקפו.', fatal: true };
  if (res.status === 403) return { error: 'המפתח הזה אינו מפתח צוות.', fatal: true };
  if (res.status === 404) return { gone: true };
  if (!res.ok) return { error: data.error || `השרת ענה ${res.status}` };
  return data;
}

const needGrant = new Set(); // tabs where auto mode waits for the toolbar click

async function remoteMessage(msg, sender) {
  if (msg.type === 'remoteArm') {
    // Try a picture first (not kept): if Chrome does not allow it, the author hears it now, not in the middle of a chat.
    logEvent('worker', 'arm: asked');
    const hidden = await checkVisible(sender.tab).catch(() => 'לא הצלחתי לבדוק את הלשונית.');
    if (hidden) { logEvent('worker', `arm: refused, ${hidden}`); return { error: hidden }; }
    try {
      await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 20 });
    } catch (e) {
      logEvent('worker', `arm: test picture refused, ${e.message}`);
      needGrant.add(sender.tab.id);
      return { error: 'כדי להפעיל מצב אוטומטי, לחצו פעם אחת על סמל ההרחבה (📸) בסרגל הכלים. המצב יופעל מיד, והחלון יישאר פתוח.' };
    }
    const r = await remoteCall('arm', 'POST', { minutes: Math.min(Math.max(Number(msg.minutes) || 30, 1), 240) }, 15000);
    logEvent('worker', r.code ? 'arm: server gave a code' : `arm: server said ${r.error || JSON.stringify(r)}`);
    if (!r.code) return r;
    let debug = false;
    if (msg.debug) { // debugger mode: Chrome shows its own bar for as long as auto mode runs
      try { await debugOn(sender.tab.id); debug = true; } catch (e) { logEvent('worker', `debugger refused: ${e.message}`); }
    }
    return { code: r.code, armedUntil: r.armedUntil, debug };
  }
  // Go to another page of a listed site, in this same tab. The tab changes its page, so the page script ends: the run is kept here,
  // and the next page (the same tab) takes it up again. Only https pages of the site list; never mail, bank or password sites.
  if (msg.type === 'remoteGoto') {
    let u;
    try { u = new URL(String(msg.url || '')); } catch { return { ok: false, error: 'url: not an address.' }; }
    if (u.protocol !== 'https:' || u.username || u.password || !onSite(u.href) || blockedHost(u.hostname)) return { ok: false, error: `This address is not on the site list: ${u.hostname}. Only listed sites can be opened.` };
    const hidden = await checkVisible(sender.tab).catch(() => 'tab check failed');
    if (hidden) return { ok: false, error: hidden };
    await chrome.storage.session.set({ [`resume${sender.tab.id}`]: msg.run });
    return { ok: true, url: u.href };
  }
  if (msg.type === 'remoteNavigate') {
    const got = await chrome.storage.session.get(`resume${sender.tab.id}`); // only after remoteGoto stored the run, and only to a listed address
    if (!got[`resume${sender.tab.id}`] || !onSite(msg.url) || !/^https:/.test(msg.url)) return { ok: false };
    await chrome.tabs.update(sender.tab.id, { url: msg.url });
    return { ok: true };
  }
  if (msg.type === 'remoteResume') {
    const key = `resume${sender.tab.id}`;
    const got = await chrome.storage.session.get(key);
    await chrome.storage.session.remove(key);
    const run = got[key];
    return run && run.until > Date.now() ? { run: { ...run, debug: debugTabs.has(sender.tab.id) } } : {};
  }
  if (msg.type === 'remoteNext') return remoteCall(`next?code=${encodeURIComponent(msg.code)}`, 'GET', null, 35000);
  if (msg.type === 'remoteResult') return remoteCall('result', 'POST', { code: msg.code, id: msg.id, result: msg.result }, 15000);
  if (msg.type === 'remoteTrusted') return trustedEvent(msg, sender);
  if (msg.type === 'remoteStop') { await debugOff(sender.tab.id); return remoteCall('stop', 'POST', { code: msg.code }, 15000); }
  return { error: 'unknown message' };
}
