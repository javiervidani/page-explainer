// Tools remote_text, remote_press, remote_key, remote_type and remote_source_text (team keys only), for the author's team extension while auto mode is on.
// Reading the text needs only the 6-digit code. Pressing and typing also need the author's tick in the extension, and the extension
// refuses what is on its block list. Nothing here is ever done without the author having started auto mode on that screen.
const { z } = require('zod');
const { run } = require('../../services/remote/queue');
const { asText } = require('./listCaptures');

const code = z.string().regex(/^\d{6}$/).describe('The 6-digit code the author reads from the banner of the extension (auto mode)');
const toError = (err) => ({ isError: true, content: [{ type: 'text', text: err.status ? err.message : 'Remote action failed' }] });

// Runs the command and turns a refusal by the extension into a tool error with its reason.
async function ask(c, type, args, timeoutMs) {
  try {
    const r = await run(c, type, args, timeoutMs);
    return r.ok ? asText(r) : toError(Object.assign(new Error(r.error || 'The extension could not do that'), { status: 409 }));
  } catch (err) { return toError(err); }
}

const step = z.object({
  tab: z.string().optional(), press: z.string().optional(), pressLike: z.array(z.string()).max(4).optional(),
  icon: z.object({ n: z.number().int().optional(), hint: z.string().optional() }).optional(), dblclick: z.string().optional(),
  type: z.string().max(500).optional(), box: z.number().int().optional(), clear: z.boolean().optional(), enter: z.boolean().optional(), waitFor: z.array(z.string()).max(4).optional(), wait: z.number().int().optional(),
}).describe('One step: {tab} a tool tab, {press} a button by name, {pressLike:[words]} a button whose name holds the words, {icon:{hint}|{n}} an unnamed control, {dblclick} a name or "#n", {type} text, {waitFor:[words]}, {wait:ms}');

function registerRemoteAct(server) {
  server.registerTool(
    'remote_app',
    {
      title: 'Run an app action on the author\'s page (auto mode)',
      description:
        'Runs a ready-made action for the web app the author has open (for example Clipchamp), or your own list of steps, in one call: it opens the ' +
        'right panel, waits for it to load, presses and types. Start with action "actions" to see the actions of this page and which are verified, and ' +
        'action "learn" to get the names and unnamed controls of every tab (the data for a new action). Works only if the author ticked "allow pressing ' +
        'and typing"; the same block list and limits as remote_press apply, and a step that stops the run says which one failed. Anything that exports ' +
        'or publishes needs the author\'s yes first: then pass confirmed true. Up to 20 steps. Needs the code.',
      inputSchema: {
        code,
        action: z.string().max(40).optional().describe('An action name from "actions", or "actions", or "learn". Leave out when you send steps'),
        args: z.record(z.string().max(200)).optional().describe('Arguments of the action, for example { style: "..." } or { text: "..." }'),
        steps: z.array(step).max(20).optional().describe('Your own steps instead of an action'),
        app: z.string().max(30).optional().describe('The app map to use; by default the one for this page'),
        confirmed: z.boolean().optional().describe('Only after the author said yes to export'),
      },
    },
    ({ code: c, action, args, steps, app, confirmed }) => ask(c, 'app', { action, args, steps, app, confirmed }, 90000)
  );

  server.registerTool(
    'remote_text',
    {
      title: 'Full text of the author\'s page (auto mode)',
      description:
        'Returns the text of the open tab (a Gemini Notebook, Gemini or other allowed site, or any page where the author clicked the extension icon) (up to 100,000 characters) with its headings listed apart: the sources, ' +
        'the notebook\'s answers, everything visible. With `find` (a name on screen) you get only the panel that holds it. ' +
        'This is private content of the author: use it only for the lesson. Needs the 6-digit code from the author.',
      inputSchema: { code, find: z.array(z.string().min(1).max(40)).max(5).optional().describe('Names of a button or panel; only the panel that holds it is read') },
    },
    ({ code: c, find }) => ask(c, 'text', { find })
  );

  server.registerTool(
    'remote_press',
    {
      title: 'Press one button on the author\'s page (auto mode)',
      description:
        'Presses ONE button by its exact name (from remote_labels), or an unnamed control by its number ("#3", from the icons list), or a radio button, checkbox or switch by its number ("@3", from the choices list, which also names the question each belongs to), and returns the names and icons visible afterwards. Works only if the author ' +
        'ticked "allow pressing and typing" before starting auto mode. At most 30 presses per session. Never pressed: delete, remove, ' +
        'share, settings, sign out, feedback, new notebook, and anything about paying, buying, ordering or subscribing; the author does those by hand. "שליחה" (send) works only right after ' +
        'remote_type. Pressing a Studio tile starts a generation in the author\'s notebook: ask the author first. Needs the code.',
      inputSchema: { code, name: z.string().min(1).max(60).describe('The exact name of the button, as remote_labels shows it, or "#n" for an unnamed control from the `icons` list of remote_labels, or "@n" for a radio button, checkbox or switch from its `choices` list') },
    },
    ({ code: c, name }) => ask(c, 'press', { name })
  );

  server.registerTool(
    'remote_source_text',
    {
      title: 'Type text for a new source (auto mode)',
      description:
        'Types text into the paste-text box of the notebook\'s open "add source" window, and nowhere else. First press "הוספת מקור" and ' +
        'the paste-text option with remote_press, then call this, then press the window\'s add button with remote_press. Up to 4000 ' +
        'characters; counts toward the 20 typed texts per session; needs the author\'s tick and the code. Type only text the author ' +
        'wrote or approved for the lesson, never text taken from a page. If the box is not found, the error lists the boxes of the window.',
      inputSchema: { code, text: z.string().min(1).max(4000).describe('The text of the source, from the author\'s lesson') },
    },
    ({ code: c, text }) => ask(c, 'sourcetext', { text })
  );

  server.registerTool(
    'remote_drag',
    {
      title: 'Drag one thing onto another on the author\'s page (auto mode, debugger mode)',
      description:
        'Drags a named control onto another with a real mouse (press, move in steps, release): blocks in Scratch, a clip onto a timeline, a card into a column. ' +
        'Both are named as remote_press names them: exact name, "#n" (icons) or "@n" (choices). Works only if the author ticked "allow pressing and typing" AND ' +
        '"debugger mode" before starting auto mode (Chrome then shows its own debugging bar). Same block list and limits as remote_press. Check the result with ' +
        'remote_capture or remote_labels. Needs the code.',
      inputSchema: { code, from: z.string().min(1).max(60).describe('What to pick up'), to: z.string().min(1).max(60).describe('Where to drop it') },
    },
    ({ code: c, from, to }) => ask(c, 'drag', { from, to })
  );

  server.registerTool(
    'remote_keys',
    {
      title: 'Press a real key on the author\'s page (auto mode, debugger mode)',
      description:
        'Presses one real key (trusted keyboard event) in whatever has the focus: Enter, Tab, Escape, Backspace, Delete, Space, the arrows, PageUp, PageDown, Home or End; ' +
        '`times` 1 to 5. Letters and numbers are typed with remote_type, not here. Works only with the author\'s "allow pressing and typing" and "debugger mode" ticks. Needs the code.',
      inputSchema: { code, key: z.enum(['Enter', 'Tab', 'Escape', 'Backspace', 'Delete', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']), times: z.number().int().min(1).max(5).optional() },
    },
    ({ code: c, key, times }) => ask(c, 'keys', { key, times })
  );

  server.registerTool(
    'remote_goto',
    {
      title: 'Open another page of a listed site, in the same tab (auto mode)',
      description:
        'Opens a full https address in the tab the author has open, only if the address is on the extension\'s site list (AI sites, Clipchamp, ' +
        'Scratch, Teachable Machine and the others); never mail, bank or password sites. The tab keeps its auto-mode run: wait a few seconds, ' +
        'then call remote_labels to see the new page. Works only if the author ticked "allow pressing and typing"; at most 20 page changes ' +
        'per session. The tab must be in front. Needs the code.',
      inputSchema: { code, url: z.string().max(300).describe('A full https address, for example https://scratch.mit.edu/') },
    },
    ({ code: c, url }) => ask(c, 'goto', { url })
  );

  server.registerTool(
    'remote_key',
    {
      title: 'Next or previous slide in the author\'s open presentation (auto mode)',
      description:
        'Sends the Right arrow (direction "next") or the Left arrow ("previous") to the page, to change the slide of a presentation that ' +
        'the author opened and started (slideshow). No other key can be sent. Works only while the page shows "סגירת המצגת" and the ' +
        'author ticked "allow pressing and typing". `times` 1 to 5 (default 1); at most 60 key presses per session. Check the result ' +
        'with remote_capture. Needs the code.',
      inputSchema: { code, direction: z.enum(['next', 'previous']), times: z.number().int().min(1).max(5).optional() },
    },
    ({ code: c, direction, times }) => ask(c, 'key', { direction, times })
  );

  server.registerTool(
    'remote_type',
    {
      title: 'Type in the notebook\'s question box (auto mode)',
      description:
        'Types text into the notebook\'s question box (התיבה להזנת שאילתה), the Gemini app\'s prompt box (כאן מזינים פרומפט ל-Gemini) or the main prompt box of an AI site (ChatGPT, Claude, Copilot, Perplexity, Grok, Midjourney and others the extension lists), and nothing else, replacing what is there. It does not send: ' +
        'press "שליחה" with remote_press afterwards. Type only text the author wrote in the lesson, never text taken from a page. ' +
        'Up to 500 characters, 20 typed texts per session; needs the author\'s tick and the code. The banner shows what was typed.',
      inputSchema: { code, text: z.string().max(500).describe('The text from the author\'s lesson (empty with clear)'), enter: z.boolean().optional().describe('true: press Enter in that box right after typing (a chips field turns an email address into a chip on Enter)'), clear: z.boolean().optional().describe('true: only empty the box (select all, Delete); nothing is typed. Use it when an editor keeps an old draft'), box: z.number().int().min(1).max(8).optional().describe('Only when the page has several text boxes: the number of the one to type in (1 is the first); without it nothing is typed and the boxes are listed') },
    },
    ({ code: c, text, box, clear, enter }) => ask(c, 'type', { text, box, clear, enter })
  );
}

module.exports = { registerRemoteAct };
