// viewSlide.js
// A basic presentation mode: steps through one box at a time, big
// and readable. Shows starred boxes only if any exist, otherwise
// falls back to every box in creation order.

import * as store from '../store.js';
import { el } from '../utils.js';

const TYPE_LABEL = { note: 'Note', task: 'Task', resource: 'Link', media: 'Image', file: 'File', generic: 'Box' };
const slideIndexByProject = {};

export function renderSlideView(projectId) {
  const root = document.getElementById('view-slide');
  root.innerHTML = '';
  if (!projectId) return;

  const all = store.getProjectBoxes(projectId).sort((a, b) => a.createdAt - b.createdAt);
  const starred = all.filter((b) => b.starred);
  const slides = starred.length ? starred : all;

  if (!slides.length) {
    root.appendChild(el('p', { class: 'slide-empty', text: 'Nothing to present yet — add a box first.' }));
    return;
  }

  if (slideIndexByProject[projectId] === undefined) slideIndexByProject[projectId] = 0;
  let index = Math.min(slideIndexByProject[projectId], slides.length - 1);
  const box = slides[index];

  const card = el('div', { class: 'slide-card' }, [
    el('div', { class: 'slide-card-type', text: `${TYPE_LABEL[box.type] || 'Box'}${box.starred ? ' \u2605' : ''}` }),
    el('div', { class: 'slide-card-title', text: box.title || 'Untitled box' }),
    el('div', { class: 'slide-card-body', text: box.text || '' }),
  ]);

  const nav = el('div', { class: 'slide-nav' }, [
    el('button', { class: 'stamp-btn', text: '\u2190 Prev', disabled: index === 0 ? 'disabled' : null, onclick: () => step(projectId, -1) }),
    el('span', { class: 'slide-counter', text: `${index + 1} / ${slides.length}${starred.length ? ' (starred)' : ''}` }),
    el('button', { class: 'stamp-btn', text: 'Next \u2192', disabled: index === slides.length - 1 ? 'disabled' : null, onclick: () => step(projectId, 1) }),
  ]);

  root.appendChild(card);
  root.appendChild(nav);
}

function step(projectId, delta) {
  const current = slideIndexByProject[projectId] || 0;
  slideIndexByProject[projectId] = Math.max(0, current + delta);
  renderSlideView(projectId);
}

// Exposed so the global left/right-arrow keyboard shortcut can drive slides.
export function stepSlide(projectId, delta) {
  step(projectId, delta);
}
