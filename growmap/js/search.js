// search.js
// Two related but different things live here:
// 1) the small search box in the workspace toolbar, which just
//    narrows/dims boxes in the current project (via store filters)
// 2) the global search modal (Ctrl+K), which looks across every
//    project and jumps straight to a result.

import * as store from './store.js';
import { el, truncate } from './utils.js';
import { openBoxEditor } from './boxEditor.js';

export function initSearch() {
  document.getElementById('box-search-input').addEventListener('input', (e) => {
    store.setSearchQuery(e.target.value);
  });

  document.getElementById('btn-global-search').addEventListener('click', openGlobalSearch);
  document.getElementById('global-search-input').addEventListener('input', (e) => renderGlobalResults(e.target.value));
}

export function openGlobalSearch() {
  const modal = document.getElementById('search-modal');
  modal.hidden = false;
  const input = document.getElementById('global-search-input');
  input.value = '';
  renderGlobalResults('');
  input.focus();
}

function renderGlobalResults(query) {
  const list = document.getElementById('global-search-results');
  list.innerHTML = '';
  const q = query.trim().toLowerCase();
  const data = store.getState().data;
  const allBoxes = Object.values(data.boxes);

  const matches = (q
    ? allBoxes.filter((b) => `${b.title} ${b.text} ${(b.tags || []).join(' ')}`.toLowerCase().includes(q))
    : allBoxes.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12)
  );

  if (!matches.length) {
    list.appendChild(el('li', { class: 'hint', text: 'No boxes match that search.' }));
    return;
  }

  matches.forEach((box) => {
    const project = data.projects[box.projectId];
    list.appendChild(el('li', {
      class: 'search-result-item',
      onclick: () => {
        store.setActiveProject(box.projectId);
        document.getElementById('search-modal').hidden = true;
        setTimeout(() => openBoxEditor(box.id), 0);
      },
    }, [
      el('div', { class: 'search-result-project', text: project ? project.name : 'Unknown project' }),
      el('div', { class: 'search-result-title', text: box.title || 'Untitled box' }),
      box.text ? el('div', { class: 'search-result-snippet', text: truncate(box.text, 90) }) : null,
    ]));
  });
}
