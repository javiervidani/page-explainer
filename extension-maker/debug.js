// Debugger mode, service-worker side: real (trusted) mouse and keyboard events through Chrome's debugging channel (chrome.debugger).
// Off unless the author ticked "debugger mode" before starting auto mode. Chrome then shows its own bar "… is debugging this browser",
// which stays until auto mode ends. The page script decides what to press (names, block list); this file only delivers the event.

const debugTabs = new Set(); // tabs where the author turned debugger mode on
const KEYS = {
  Enter: { code: 'Enter', vk: 13, text: '\r' }, Tab: { code: 'Tab', vk: 9 }, Escape: { code: 'Escape', vk: 27 },
  Backspace: { code: 'Backspace', vk: 8 }, Delete: { code: 'Delete', vk: 46 }, ' ': { code: 'Space', vk: 32, text: ' ' },
  ArrowUp: { code: 'ArrowUp', vk: 38 }, ArrowDown: { code: 'ArrowDown', vk: 40 }, ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowRight: { code: 'ArrowRight', vk: 39 },
  PageUp: { code: 'PageUp', vk: 33 }, PageDown: { code: 'PageDown', vk: 34 }, Home: { code: 'Home', vk: 36 }, End: { code: 'End', vk: 35 },
};

async function debugOn(tabId) {
  if (debugTabs.has(tabId)) return;
  await chrome.debugger.attach({ tabId }, '1.3');
  debugTabs.add(tabId);
}
async function debugOff(tabId) {
  if (!debugTabs.delete(tabId)) return;
  try { await chrome.debugger.detach({ tabId }); } catch { /* already gone */ }
}
chrome.debugger.onDetach.addListener((src) => debugTabs.delete(src.tabId)); // the author closed Chrome's bar, or the tab

const send = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params);
const mouse = (tabId, type, x, y, extra) => send(tabId, 'Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, ...extra });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const inView = (n) => Number.isFinite(n) && n >= 0 && n < 20000;

async function trustedEvent(msg, sender) {
  const tabId = sender.tab.id;
  if (!debugTabs.has(tabId)) return { ok: false, error: 'Debugger mode is off in this session.' };
  const hidden = await checkVisible(sender.tab).catch(() => 'tab check failed');
  if (hidden) return { ok: false, error: hidden };
  if (msg.kind === 'click') {
    if (!inView(msg.x) || !inView(msg.y)) return { ok: false, error: 'bad position' };
    await mouse(tabId, 'mouseMoved', msg.x, msg.y, { button: 'none', buttons: 0 });
    for (let n = 1; n <= (msg.double ? 2 : 1); n++) {
      await mouse(tabId, 'mousePressed', msg.x, msg.y, { clickCount: n });
      await mouse(tabId, 'mouseReleased', msg.x, msg.y, { clickCount: n });
    }
    return { ok: true };
  }
  if (msg.kind === 'drag') {
    if (![msg.x, msg.y, msg.x2, msg.y2].every(inView)) return { ok: false, error: 'bad position' };
    await mouse(tabId, 'mouseMoved', msg.x, msg.y, { button: 'none', buttons: 0 });
    await mouse(tabId, 'mousePressed', msg.x, msg.y, { clickCount: 1 });
    for (let i = 1; i <= 12; i++) { // in small steps, as a hand moves: many pages ignore a jump
      await mouse(tabId, 'mouseMoved', msg.x + ((msg.x2 - msg.x) * i) / 12, msg.y + ((msg.y2 - msg.y) * i) / 12);
      await wait(16);
    }
    await mouse(tabId, 'mouseReleased', msg.x2, msg.y2, { clickCount: 1 });
    return { ok: true };
  }
  if (msg.kind === 'key') {
    const k = KEYS[msg.key];
    if (!k) return { ok: false, error: `This key is not allowed: ${msg.key}. Allowed: ${Object.keys(KEYS).join(', ')}` };
    for (let i = 0; i < Math.min(Math.max(Number(msg.times) || 1, 1), 5); i++) {
      await send(tabId, 'Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', key: msg.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, text: k.text });
      await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: msg.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk });
    }
    return { ok: true };
  }
  return { ok: false, error: 'unknown event' };
}
