// viewTimeline.js
// The same boxes, ordered by when they were created. Simple and
// literal — good for seeing how a project has grown over time.

import * as store from '../store.js';
import { el, formatDate, truncate } from '../utils.js';
import { openBoxEditor } from '../boxEditor.js';

export function renderTimelineView(projectId) {
  const root = document.getElementById('view-timeline');
  root.innerHTML = '';
  if (!projectId) return;

  const boxes = store.getProjectBoxes(projectId)
    .filter((b) => store.boxMatchesFilters(b))
    .sort((a, b) => a.createdAt - b.createdAt);

  if (!boxes.length) {
    root.appendChild(el('p', { class: 'hint', text: 'No boxes to show on the timeline yet.' }));
    return;
  }

  const track = el('div', { class: 'timeline-track' });
  boxes.forEach((box) => {
    track.appendChild(el('div', { class: 'timeline-item' }, [
      el('div', { class: 'timeline-date', text: formatDate(box.createdAt) }),
      el('div', {
        class: 'timeline-card',
        onclick: () => openBoxEditor(box.id),
      }, [
        el('div', { class: 'timeline-card-title', text: box.title || 'Untitled box' }),
        box.text ? el('div', { class: 'hint', text: truncate(box.text, 120) }) : null,
      ]),
    ]));
  });
  root.appendChild(track);
}
