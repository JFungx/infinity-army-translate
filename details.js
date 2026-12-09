function append(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

const rulesById = new Map(infinityData.filter(row => row.id).map(row => [row.id, row]));

function writeRuleText(node, value, links, openRule) {
  const words = Object.keys(links || {}).filter(word => rulesById.has(links[word]));
  if (!openRule || !words.length) {
    node.textContent = value;
    return;
  }
  const pattern = new RegExp(words.sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  let start = 0;
  for (const match of String(value).matchAll(pattern)) {
    node.append(value.slice(start, match.index));
    const button = append(node, 'button', match[0]);
    button.type = 'button';
    button.className = 'infinity-helper-rule-link';
    button.addEventListener('click', () => openRule(rulesById.get(links[match[0]])));
    start = match.index + match[0].length;
  }
  node.append(value.slice(start));
}

function section(parent, label, value, links, openRule) {
  if (!value || (Array.isArray(value) && !value.length)) return;
  if (typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value)) section(parent, key, nested, links, openRule);
    return;
  }
  const group = append(parent, 'div');
  group.className = 'infinity-helper-rule';
  if (label) append(group, 'h3', label);
  if (Array.isArray(value)) {
    const list = append(group, 'ul');
    for (const item of value) {
      const entry = append(list, 'li');
      if (item && typeof item === 'object') section(entry, '', item, links, openRule);
      else writeRuleText(entry, String(item ?? '').replace(/^\s*[►▶•]\s*/u, ''), links, openRule);
    }
  } else {
    const lines = typeof value === 'string' ? value.split(/\r?\n/) : [value];
    let list;
    for (const line of lines) {
      if (typeof line === 'string' && /^\s*[►▶•]/u.test(line)) {
        list ||= append(group, 'ul');
        writeRuleText(append(list, 'li'), line.replace(/^\s*[►▶•]\s*/u, ''), links, openRule);
      } else if (line) {
        list = null;
        writeRuleText(append(group, 'p'), String(line), links, openRule);
      }
    }
  }
}

function renderMartialArts(card, selectedLevel) {
  const heading = append(card, 'h3', '武术等级表');
  heading.id = 'infinity-helper-martial-arts';
  const scroll = append(card, 'div');
  scroll.className = 'infinity-helper-profile infinity-helper-levels';
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-labelledby', heading.id);
  const table = append(scroll, 'table');
  const header = append(append(table, 'thead'), 'tr');
  for (const label of ['等级', '自身 CC', '对手属性', '爆发及额外骰']) {
    append(header, 'th', label).scope = 'col';
  }
  // Corvus Belli's N5.3 Martial Arts Chart.
  const levels = [
    ['0', '−3', '0'],
    ['+3', '−3', '0'],
    ['+3', '−3', '+1 SD'],
    ['+3', '−3', '+1 B'],
    ['+3', '−3', '+1 B、+1 SD']
  ];
  const body = append(table, 'tbody');
  levels.forEach((modifiers, index) => {
    const level = index + 1;
    const line = append(body, 'tr');
    if (level === selectedLevel) line.setAttribute('aria-current', 'true');
    append(line, 'th', level === selectedLevel ? 'L' + level + '（当前）' : 'L' + level).scope = 'row';
    for (const modifier of modifiers) append(line, 'td', modifier);
  });
  append(card, 'p', '+1 SD 表示多掷一颗骰子，再弃掉一颗骰子。');
}

function renderDetails(card, row, openRule, selectedLevel) {
  if (row.id === 's0035_nartial_arts') renderMartialArts(card, selectedLevel);
  const links = row.rule_links;
  section(card, '说明', row.description, links, openRule);
  section(card, '使用条件', row.requirements, links, openRule);
  section(card, '激活', row.activation, links, openRule);
  section(card, '效果', row.effects, links, openRule);
  section(card, row.category === '状态' ? '解除条件' : '取消条件', row.cancellation, links, openRule);
  const lookup = row.lookup_table;
  if (Array.isArray(lookup?.results) && lookup.results.length) {
    append(card, 'h3', [lookup.name, lookup.die_type].filter(Boolean).join(' ') || '补充规则');
    for (const result of lookup.results) {
      const group = append(card, 'details');
      group.className = 'infinity-helper-lookup';
      append(group, 'summary', result.roll || '详情');
      section(group, '', result.text, links, openRule);
    }
  } else section(card, '等级及补充', lookup, links, openRule);
  for (const profile of row.profiles || []) {
    append(card, 'h3', profile.mode || '武器档案');
    const columns = [
      ['PS', profile.damage], ['B', profile.burst], ['弹药', profile.ammo],
      ['防护属性', profile.saving_attribute ?? profile.saving], ['防护次数', profile.saving_count],
      ['特性', profile.traits]
    ].filter(([, value]) => value != null && value !== '' && (!Array.isArray(value) || value.length));
    const bands = (profile.range_bands || []).filter(band => Number.isFinite(band.max));
    if (profile.range_text) {
      columns.push(['射程', profile.range_text]);
    } else {
      let lower = 0;
      for (const band of bands) {
        columns.push([`${lower}–${band.max}″`, band.val, band.type]);
        lower = band.max;
      }
    }
    if (!columns.length) continue;

    const scroll = append(card, 'div');
    scroll.className = 'infinity-helper-profile';
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', profile.mode || '武器属性及射程');
    const table = append(scroll, 'table');
    const header = append(append(table, 'thead'), 'tr');
    const values = append(append(table, 'tbody'), 'tr');
    const traitNotes = append(card, 'div');
    traitNotes.className = 'infinity-helper-trait-note';
    traitNotes.hidden = true;
    const traitButtons = [];
    for (const [label, value, color] of columns) {
      append(header, 'th', label).scope = 'col';
      const cell = append(values, 'td');
      if (label === '特性') {
        for (const name of [].concat(value)) {
          if (!Object.hasOwn(infinityWeaponTraits, name)) {
            append(cell, 'span', name);
            continue;
          }
          const trait = infinityWeaponTraits[name];
          const button = append(cell, 'button', name);
          button.type = 'button';
          button.className = 'infinity-helper-trait';
          button.setAttribute('aria-expanded', 'false');
          traitButtons.push(button);
          button.addEventListener('click', () => {
            const open = button.getAttribute('aria-expanded') === 'false';
            for (const other of traitButtons) other.setAttribute('aria-expanded', String(open && other === button));
            traitNotes.hidden = !open;
            if (!open) return;
            traitNotes.replaceChildren();
            append(traitNotes, 'h3', name + ' · ' + trait.name_en);
            append(traitNotes, 'p', trait.description);
            for (const id of trait.state_ids || [trait.state_id]) {
              const state = rulesById.get(id);
              if (!state) continue;
              append(traitNotes, 'h3', state.name_cn || state.name);
              section(traitNotes, '状态效果', state.effects, state.rule_links, openRule);
              section(traitNotes, '解除条件', state.cancellation, state.rule_links, openRule);
            }
            const link = append(traitNotes, 'a', '查看官方规则');
            link.href = trait.official_page;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          });
        }
      } else cell.textContent = value == null ? '—' : [].concat(value).join('、');
      if (color) cell.dataset.rangeColor = color;
    }
  }
  const source = row.official_document_url || row.official_page || row.source_audit?.url;
  if (typeof source === 'string' && /^https:\/\/(?:infinitythewiki\.com|infinityuniverse\.com|assets\.corvusbelli\.net)\//i.test(source)) {
    const link = append(card, 'a', '查看官方来源');
    link.href = source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
}
