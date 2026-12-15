// viewBoard.js
// Same boxes as the graph view, laid out as a kanban board grouped
// by status. Dragging a card to another column changes that box's
// status — nothing here touches position/connections data.

import * as store from '../store.js';
import { el, truncate } from '../utils.js';
import { openBoxEditor } from '../boxEditor.js';
import { BOX_STATUSES } from '../model.js';

const STATUS_LABEL = { idea: 'Idea', active: 'Active', done: 'Done', archived: 'Archived' };

export function renderBoardView(projectId) {
  const root = document.getElementById('view-board');
  root.innerHTML = '';
  if (!projectId) return;

  const boxes = store.getProjectBoxes(projectId).filter((b) => store.boxMatchesFilters(b));

  BOX_STATUSES.forEach((status) => {
    const columnBoxes = boxes.filter((b) => b.status === status);
    const body = el('div', { class: 'board-column-body' });

    body.addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('is-drop-target'); });
    body.addEventListener('dragleave', () => body.classList.remove('is-drop-target'));
    body.addEventListener('drop', (e) => {
      e.preventDefault();
      body.classList.remove('is-drop-target');
      const boxId = e.dataTransfer.getData('text/plain');
      if (boxId) store.updateBox(boxId, { status });
    });

    columnBoxes.forEach((box) => body.appendChild(renderCard(box)));

    const column = el('div', { class: 'board-column' }, [
      el('div', { class: 'board-column-head' }, [
        el('span', { text: STATUS_LABEL[status] }),
        el('span', { class: 'hint', text: String(columnBoxes.length) }),
      ]),
      body,
    ]);
    root.appendChild(column);
  });
}

function renderCard(box) {
  const card = el('div', {
    class: 'board-card',
    draggable: 'true',
    ondragstart: (e) => e.dataTransfer.setData('text/plain', box.id),
    onclick: () => openBoxEditor(box.id),
  }, [
    el('div', { class: 'board-card-title', text: box.title || 'Untitled box' }),
    box.text ? el('div', { class: 'hint', text: truncate(box.text, 70) }) : null,
    el('div', { class: 'board-card-meta', text: (box.tags || []).join(', ') || '\u00A0' }),
  ]);
  return card;
}
