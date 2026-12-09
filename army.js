(() => {
  const panelSelector = 'app-panel-unidad #panel_unidad';
  const targets = [
    ['.cabecera_unidad #unidad_nombre', ['单位']],
    ['[id^="lista_habilidades"] .elemento_hab', ['技能', '装备']],
    ['[id^="lista_equipo"] .elemento_hab', ['装备', '技能', '黑客程序']],
    ['.linea_opcion .nombre', ['技能', '装备', '黑客程序']],
    ['.linea_opcion .armasCD, .linea_opcion .armasCC', ['武器', '装备']]
  ];
  const normalize = value => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const annotated = new WeakMap();
  const cleanTitle = row => row.name_cn || row.name?.match(/^.*?\p{Script=Han}[^a-z]*(?=[a-z]|$)/iu)?.[0].replace(/[\s(（]+$/u, '') || row.name || row.name_en || row.isc;

  const matchers = targets.map(([selector, categories]) => {
    const entries = new Map();
    for (const category of categories) {
      for (const row of infinityData.filter(item => item.category === category)) {
        const names = [row.name_en, row.isc, row.name, cleanTitle(row), ...(row.aliases || [])];
        for (const name of new Set(names.filter(name => typeof name === 'string').map(normalize))) {
          if (name.length < 2) continue;
          if (!entries.has(name)) entries.set(name, []);
          if (entries.get(name)[0]?.category === category || !entries.get(name).length) entries.get(name).push(row);
        }
      }
    }
    const names = [...entries.keys()].sort((a, b) => b.length - a.length).map(escape);
    const pattern = new RegExp('(?<![\\p{L}\\p{N}])(?:' + names.join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
    return [selector, entries, pattern];
  });

  let dialog;
  let opener;
  function showDetails(row, button, selectedLevel) {
    if (!dialog) {
      dialog = append(document.body, 'dialog');
      dialog.className = 'infinity-helper-dialog';
      dialog.setAttribute('aria-labelledby', 'infinity-helper-title');
      dialog.addEventListener('close', () => {
        if (opener?.isConnected) opener.focus();
      });
    }
    dialog.replaceChildren();
    const header = append(dialog, 'div');
    header.className = 'infinity-helper-header';
    const heading = append(header, 'div');
    const title = append(heading, 'h2', cleanTitle(row));
    title.id = 'infinity-helper-title';
    append(heading, 'p', [row.category, row.name_en || row.isc].filter(Boolean).join(' · '));

    const close = append(header, 'button', '关闭');
    close.type = 'button';
    close.className = 'infinity-helper-close';
    close.addEventListener('click', () => dialog.close());

    const back = append(heading, 'button', '← 返回上一条');
    back.type = 'button';
    back.className = 'infinity-helper-rule-link';
    heading.prepend(back);
    const subtitle = heading.querySelector('p');
    let content = append(dialog, 'div');
    const history = [];
    let current;

    function updateHeading(entry) {
      title.textContent = cleanTitle(entry);
      subtitle.textContent = [entry.category, entry.name_en || entry.isc].filter(Boolean).join(' · ');
      back.hidden = history.length === 0;
      current = entry;
    }

    function openRule(entry) {
      if (entry === current) return;
      history.push({ entry: current, content, scroll: content.scrollTop, focus: document.activeElement });
      const next = document.createElement('div');
      next.className = 'infinity-helper-content';
      content.replaceWith(next);
      content = next;
      updateHeading(entry);
      renderDetails(content, entry, openRule);
      back.focus();
    }

    back.addEventListener('click', () => {
      const previous = history.pop();
      if (!previous) return;
      content.replaceWith(previous.content);
      content = previous.content;
      updateHeading(previous.entry);
      previous.focus?.focus({ preventScroll: true });
      content.scrollTop = previous.scroll;
    });

    content.className = 'infinity-helper-content';
    updateHeading(row);
    renderDetails(content, row, openRule, selectedLevel);
    opener = button;
    dialog.showModal();
  }

  function annotate(host, entries, pattern) {
    const previous = annotated.get(host);
    const source = [...host.childNodes].filter(node => node !== previous?.badges)
      .map(node => node.textContent).join(' ');
    const query = normalize(source);
    if (previous?.query === query && (!previous.badges || previous.badges.isConnected)) return;
    previous?.badges?.remove();
    const rows = new Set();
    const matches = entries.get(query) ? [query] : Array.from(query.matchAll(pattern), hit => hit[0]);
    for (const name of matches) {
      const candidates = entries.get(name);
      if (candidates.length === 1) rows.add(candidates[0]);
    }
    annotated.set(host, { query });
    if (!rows.size) return;
    const badges = append(host, 'span');
    badges.className = 'infinity-helper-badges';
    annotated.set(host, { query, badges });
    for (const row of rows) {
      const level = row.id === 's0035_nartial_arts'
        ? Number(query.match(/(?:martial arts|武术)\s*\(?\s*(?:l(?:evel)?\s*)?([1-5])(?!\d)/u)?.[1])
        : 0;
      const button = append(badges, 'button', cleanTitle(row) + (level ? ' L' + level : ''));
      button.type = 'button';
      button.title = '查看中文词条';
      button.addEventListener('mousedown', event => event.stopPropagation());
      button.addEventListener('click', event => {
        event.stopPropagation();
        showDetails(row, button, level);
      });
    }
  }

  function scan() {
    for (const panel of document.querySelectorAll(panelSelector)) {
      for (const [selector, entries, pattern] of matchers) {
        for (const host of panel.querySelectorAll(selector)) annotate(host, entries, pattern);
      }
    }
  }

  const observedSelector = 'app-panel-unidad';
  let scheduled = false;
  const observer = new MutationObserver(changes => {
    if (scheduled || !changes.some(change => {
      const element = change.target.nodeType === Node.ELEMENT_NODE ? change.target : change.target.parentElement;
      return element?.closest(observedSelector) || [...change.addedNodes].some(node =>
        node.nodeType === Node.ELEMENT_NODE && (node.matches(observedSelector) || node.querySelector(observedSelector)));
    })) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      scan();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
})();
