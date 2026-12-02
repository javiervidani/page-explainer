// Where typing may go on the AI sites: the main prompt box of the page, and nothing else.
// A site with selectors uses the first visible match. A site with an empty list uses "the only visible text box on the page"; if there
// are several, nothing is typed and their names are returned, so the rule can be adjusted without guessing.
// Not here on purpose: Notion, Grammarly, DeepL (the box is a document), Replit and Cursor (the box is a code editor), WordPress.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const PROMPT_SITES = {
    'chatgpt.com': ['#prompt-textarea'],
    'claude.ai': ['div.ProseMirror[contenteditable=true]', 'div[contenteditable=true][role=textbox]'],
    'perplexity.ai': ['#ask-input', 'textarea'],
    'copilot.microsoft.com': ['#userInput', 'textarea'],
    'grok.com': ['textarea'],
    'chat.deepseek.com': ['#chat-input', 'textarea'],
    'poe.com': ['textarea'],
    'chat.mistral.ai': [], 'meta.ai': [], 'aistudio.google.com': [], 'labs.google': [], 'midjourney.com': [], 'canva.com': [], 'gamma.app': [],
    'firefly.adobe.com': [], 'leonardo.ai': [], 'ideogram.ai': [], 'runwayml.com': [], 'sora.com': [], 'heygen.com': [], 'elevenlabs.io': [],
    'suno.com': [], 'lovable.dev': [], 'bolt.new': [], 'v0.app': [],
  };
  const BOXES = 'textarea,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]';
  const host = () => Object.keys(PROMPT_SITES).find((h) => location.hostname === h || location.hostname.endsWith('.' + h));

  // { el } for the box, { many: [names] } when the page has several and no selector, or null when there is none.
  function find() {
    const h = host();
    if (!h) return null;
    for (const sel of PROMPT_SITES[h]) {
      const el = [...document.querySelectorAll(sel)].find(LM.util.isShown);
      if (el) return { el };
    }
    const all = [...document.querySelectorAll(BOXES)].filter((e) => LM.util.isShown(e) && e.type !== 'password' && !e.closest('[aria-hidden=true]'));
    const top = all.filter((e) => !all.some((o) => o !== e && o.contains(e))); // a box inside another one counts once
    if (top.length === 1) return { el: top[0] };
    return top.length ? { many: top.map((e) => LM.util.clean(LM.util.labelOf(e) || e.tagName).slice(0, 40)).slice(0, 8) } : null;
  }

  LM.prompt = { find, allowed: () => !!host() };
})();
