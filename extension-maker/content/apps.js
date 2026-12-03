// What the extension knows about a web app: its panels, the controls that matter and ready-made actions, as data.
// Names are the ones on screen, so a map belongs to one interface language. Collected from the live app with the "learn" action.
// A step is one of: {tab} {press} {pressLike:[words]} {icon:{hint}|{n}} {dblclick:name|"#n"} {type} {waitFor:[words]} {wait:ms}.
// {name} in a step is replaced by the action's argument of that name. verified:false means written from the screen, not yet run.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});

  const clipchamp = {
    hosts: ['app.clipchamp.com'], lang: 'he',
    tabs: { media: 'המדיה שלי', record: 'הקלט וצור', library: 'ספריית תוכן', templates: 'תבניות', text: 'טקסט', transitions: 'מעברים', brand: 'ערכת מותג' },
    ready: { media: ['ייבא מדיה'], record: ['טקסט לדיבור'], library: ['חיפוש'], templates: ['חפש תבניות'], text: ['טקסט רגיל'], transitions: ['מעברי חיפוש'], brand: ['הוסף ערכת מותג'] },
    top: { export: 'ייצוא', share: 'שתף', size: 'גודל', undo: 'ביטול', redo: 'לבצע שוב' },
    askFirst: ['ייצוא'], // the author's own OK is needed: the chat passes confirmed:true only after asking
    actions: {
      open_tab: { about: 'Open a tool tab: media, record, library, templates, text, transitions or brand.', args: ['tab'], verified: true, steps: [{ tab: '{tab}' }] },
      add_text: { about: 'Add a plain text clip to the timeline (its words are edited on the preview).', args: [], verified: true, steps: [{ tab: 'text' }, { press: 'הוסף טקסט לציר הזמן' }, { waitFor: ['לוח מאפיינים'] }] },
      add_text_style: { about: 'Add a styled title by its name on screen, for example גאווה, יוצר, כותרת גדולה.', args: ['style'], verified: false, steps: [{ tab: 'text' }, { pressLike: ['הוסף', '{style}', 'לציר'] }, { waitFor: ['לוח מאפיינים'] }] },
      add_shape: { about: 'Add a shape to the timeline: ריבוע, מלבן, עיגול, משולש שווה שוקיים, יהלום, מחומש, משושה.', args: ['shape'], verified: false, steps: [{ tab: 'library' }, { pressLike: ['הוסף', '{shape}', 'לציר הזמן'] }] },
      add_selected_media: { about: 'Put the selected items of My media on the timeline (the plus above the media list).', args: [], verified: false, steps: [{ tab: 'media' }, { icon: { hint: 'add' } }] },
      select_all_media: { about: 'Tick or untick every item in My media.', args: [], verified: true, steps: [{ tab: 'media' }, { press: 'בחירת כל המדיה' }] },
      undo: { about: 'Undo the last change.', args: [], verified: false, steps: [{ press: 'ביטול' }] },
      redo: { about: 'Redo the change that was undone.', args: [], verified: false, steps: [{ press: 'לבצע שוב' }] },
      export_video: { about: 'Open Export. Only after the author said yes.', args: [], verified: false, steps: [{ press: 'ייצוא' }] },
    },
  };

  LM.apps = { clipchamp, forHost: (host) => Object.entries({ clipchamp }).find(([, a]) => a.hosts.some((h) => host === h || host.endsWith('.' + h))) };
})();
