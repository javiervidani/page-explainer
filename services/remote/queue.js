// The commands a chat sends to the armed extension, and the answers. One file per command and per answer.
// Kinds: "labels" (names visible on screen), "capture" (mark a button, save the screen), "text" (read the page text), and, only when the
// author ticked "allow" in the extension, "press" (one button by its exact name), "key" (Right or Left arrow, in a presentation) and "type" (into the notebook's question box). The extension decides.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');
const { active, status, RemoteError } = require('./sessions');

const MAX_COMMANDS = 60;          // per session
const MAX_SHOTS = 5;              // pictures in one capture command
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const str = (v, max) => String(v ?? '').trim().slice(0, max);

// One step of an app action: only these shapes, with short strings, so a chat cannot send the extension anything else.
function cleanStep(st) {
  const words = (v) => (Array.isArray(v) ? v : []).map((w) => str(w, 40)).filter(Boolean).slice(0, 4);
  if (!st || typeof st !== 'object') throw new RemoteError('steps: each step must be an object', 400);
  if (st.tab !== undefined) return { tab: str(st.tab, 40) };
  if (st.press !== undefined) return { press: str(st.press, 60) };
  if (st.pressLike !== undefined) { const pressLike = words(st.pressLike); if (!pressLike.length) throw new RemoteError('pressLike: give 1 to 4 words', 400); return { pressLike }; }
  if (st.icon !== undefined) return { icon: { n: Math.min(Math.max(Math.round(Number(st.icon && st.icon.n)) || 0, 0), 60), hint: str(st.icon && st.icon.hint, 60) } };
  if (st.dblclick !== undefined) return { dblclick: str(st.dblclick, 60) };
  if (st.type !== undefined) return { type: str(st.type, 500), clear: st.clear === true, enter: st.enter === true, box: Math.min(Math.max(Math.round(Number(st.box)) || 0, 0), 8) };
  if (st.waitFor !== undefined) return { waitFor: words(st.waitFor) };
  if (st.wait !== undefined) return { wait: Math.min(Math.max(Math.round(Number(st.wait)) || 0, 0), 3000) };
  throw new RemoteError('steps: unknown step (use tab, press, pressLike, icon, dblclick, type, waitFor or wait)', 400);
}

// Checks and cleans what a chat asked for. Throws RemoteError(400) when it is not allowed.
function cleanCommand(type, args = {}) {
  if (type === 'labels') return {};
  if (type === 'text') return { find: (Array.isArray(args.find) ? args.find : []).map((f) => str(f, 40)).filter(Boolean).slice(0, 5) };
  if (type === 'press') {
    const name = str(args.name, 60);
    if (!name) throw new RemoteError('name: the exact name of the button is required', 400);
    return { name };
  }
  if (type === 'app') {
    const action = str(args.action, 40);
    const steps = Array.isArray(args.steps) && args.steps.length ? args.steps.slice(0, 20).map(cleanStep) : null;
    if (!action && !steps) throw new RemoteError('action: the name of an app action, or steps, is required', 400);
    const params = {};
    for (const [k, v] of Object.entries(args.args && typeof args.args === 'object' ? args.args : {}).slice(0, 10)) if (/^\w{1,20}$/.test(k) && typeof v !== 'object') params[k] = str(v, 200);
    return { app: str(args.app, 30), action, args: params, steps, confirmed: args.confirmed === true };
  }
  if (type === 'sourcetext') {
    const text = str(args.text, 4000);
    if (!text) throw new RemoteError('text: what to put in the source is required', 400);
    return { text };
  }
  if (type === 'key') {
    if (!['next', 'previous'].includes(args.direction)) throw new RemoteError('direction: "next" or "previous"', 400);
    return { direction: args.direction, times: Math.min(Math.max(Math.round(Number(args.times)) || 1, 1), 5) };
  }
  if (type === 'drag') {
    const from = str(args.from, 60); const to = str(args.to, 60);
    if (!from || !to) throw new RemoteError('from and to: the names (or #n / @n) of what to drag and where to drop it', 400);
    return { from, to };
  }
  if (type === 'keys') {
    const ok = ['Enter', 'Tab', 'Escape', 'Backspace', 'Delete', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];
    if (!ok.includes(args.key)) throw new RemoteError(`key: one of ${ok.map((k) => (k === ' ' ? 'Space (" ")' : k)).join(', ')}`, 400);
    return { key: args.key, times: Math.min(Math.max(Math.round(Number(args.times)) || 1, 1), 5) };
  }
  if (type === 'goto') {
    const url = str(args.url, 300);
    if (!/^https:\/\/[^\s/]+/.test(url)) throw new RemoteError('url: a full https address is required', 400);
    return { url };
  }
  if (type === 'type') {
    const clear = args.clear === true;
    const text = str(args.text, 500);
    if (!text && !clear) throw new RemoteError('text: what to type is required (or clear: true)', 400);
    return { text, clear, enter: args.enter === true, box: Math.min(Math.max(Math.round(Number(args.box)) || 0, 0), 8) };
  }
  if (type !== 'capture') throw new RemoteError('unknown command', 400);
  const project = str(args.project, 40).replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  if (!project) throw new RemoteError('project: a name is required', 400);
  // One screen is a "shot"; `shots` asks for several on the same open screen (one picture each, one frame each).
  const raw = Array.isArray(args.shots) && args.shots.length ? args.shots : [args];
  if (raw.length > MAX_SHOTS) throw new RemoteError(`shots: at most ${MAX_SHOTS} per call`, 400);
  const shots = raw.map((a, i) => {
    const find = (Array.isArray(a.find) ? a.find : []).map((f) => str(f, 40)).filter(Boolean).slice(0, 5);
    if (!find.length) throw new RemoteError(`find: give 1 to 5 button or panel names${raw.length > 1 ? ` (shot ${i + 1})` : ''}`, 400);
    return { find, scope: a.scope === 'panel' ? 'panel' : 'element', note: str(a.note, 500), crop: a.crop === true };
  });
  return { project, shots };
}

// Puts a command in the queue. The session has to be armed and the extension has to be asking for work.
function enqueue(code, type, args) {
  const st = status(code);
  if (!st.armed) throw new RemoteError('There is no active auto mode with that code. Ask the author to turn it on in the extension and read you the code.');
  if (!st.connected) throw new RemoteError('The extension is not answering. Is the NotebookLM tab open and in front, with auto mode on?');
  const session = active(code);
  if (session.commands >= MAX_COMMANDS) throw new RemoteError('This session reached its limit of commands. Ask the author to start a new one.');
  const command = { id: crypto.randomBytes(6).toString('hex'), type, args: cleanCommand(type, args), createdAt: Date.now() };
  session.commands++;
  store.writeSession(session);
  store.writeJson(path.join(store.dirOf(code), 'cmd', `${command.id}.json`), command);
  return command.id;
}

// The extension asks for work: waits up to `waitMs` for a command and hands it over once (renaming the file is the claim).
async function claim(code, waitMs) {
  const dir = store.dirOf(code);
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline && active(code)) {
    let names = [];
    try { names = fs.readdirSync(path.join(dir, 'cmd')).filter((n) => n.endsWith('.json')).sort(); } catch { /* gone */ }
    for (const n of names) {
      try {
        fs.renameSync(path.join(dir, 'cmd', n), path.join(dir, 'claimed', n));
      } catch { continue; } // another copy of the app took it
      const command = store.readJson(path.join(dir, 'claimed', n));
      if (command && Date.now() - command.createdAt < 90000) return command;
    }
    await sleep(400);
  }
  return null;
}

// The extension answers a command it claimed.
function complete(code, id, result) {
  if (!store.isId(id) || !fs.existsSync(path.join(store.dirOf(code), 'claimed', `${id}.json`))) throw new RemoteError('unknown command', 404);
  store.writeJson(path.join(store.dirOf(code), 'res', `${id}.json`), result);
}

// The chat waits for the answer.
async function waitResult(code, id, timeoutMs = 45000) {
  const file = path.join(store.dirOf(code), 'res', `${id}.json`);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = store.readJson(file);
    if (result) return result;
    await sleep(300);
  }
  throw new RemoteError('The extension did not answer in time.', 504);
}

// Ask the extension and wait for the answer.
async function run(code, type, args, timeoutMs) {
  return waitResult(code, enqueue(code, type, args), timeoutMs);
}

module.exports = { enqueue, claim, complete, waitResult, run, cleanCommand };
