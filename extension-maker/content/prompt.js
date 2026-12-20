// Where typing may go on the AI sites: the main prompt box of the page, and nothing else.
// A site with selectors uses the first visible match. A site with an empty list uses "the only visible text box on the page"; if there
// are several, nothing is typed and their names are returned, so the rule can be adjusted without guessing.
// Any other page (opened with the icon) uses the same rule as an empty list: the only visible text box. Safeguards: code editors
// (CodeMirror, Monaco, Ace) are never a prompt box; on Notion, Grammarly and every site that is not named here the text is added at the
// end, never replacing what is there.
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
    'suno.com': [], 'lovable.dev': [], 'bolt.new': [], 'v0.app': [], 'replit.com': [], 'cursor.com': [], 'github.com/copilot': [],
    'deepl.com': ['[data-testid=translator-source-input]'], 'notion.so': [], 'grammarly.com': [],
  };
  const APPEND = ['notion.so', 'grammarly.com']; // documents: the text is added at the end
  const BOXES = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=number],[role=combobox],[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only],[role=textbox]';
  // The inner box of a chips field (email addresses, tags) is often only a few pixels wide until it is clicked: it still counts.
  const usable = (e) => LM.util.isShown(e) || (e.matches('input') && !!e.closest('[class*=chip],material-chips,[role=listbox]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden');
  // A key is a host, or a host with a path ('github.com/copilot'): subdomains match, and the path must be where the page is.
  const matches = (key) => {
    const [h, ...p] = key.split('/');
    return (location.hostname === h || location.hostname.endsWith('.' + h)) && (!p.length || location.pathname.startsWith('/' + p.join('/')));
  };
  const host = () => Object.keys(PROMPT_SITES).find(matches);

  // { el } for the box, { many: [names] } when the page has several and no selector, or null when there is none.
  function find() {
    for (const sel of PROMPT_SITES[host()] || []) {
      const el = [...document.querySelectorAll(sel)].find(LM.util.isShown);
      if (el) return { el };
    }
    const all = [...document.querySelectorAll(BOXES)].filter((e) => usable(e) && e.type !== 'password' && !e.closest('[aria-hidden=true],.cm-editor,.CodeMirror,.monaco-editor,.ace_editor'));
    const top = all.filter((e) => !all.some((o) => o !== e && o.contains(e))); // a box inside another one counts once
    if (top.length === 1) return { el: top[0] };
    return top.length ? { many: top.map((e) => LM.util.clean(LM.util.labelOf(e) || e.tagName).slice(0, 40)).slice(0, 8), els: top.slice(0, 8) } : null;
  }

  LM.prompt = { find, allowed: () => true, append: () => !host() || APPEND.some(matches) };
})();
