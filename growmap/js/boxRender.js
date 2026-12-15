// boxRender.js
// Turns box data into DOM elements inside #boxes-layer for the
// graph view. Board/tree/timeline/slide views render boxes their
// own way (see js/views/*.js) — this file is graph-view only.
//
// IMPORTANT: this renderer reuses each box's outer DOM element
// across renders instead of clearing #boxes-layer and rebuilding
// everything from scratch. On touch devices, a finger pressed down
// on a box gives that element (implicit or explicit) pointer
// capture — if we destroyed and recreated it mid-gesture (which
// used to happen on every selection change), the browser silently
// stopped delivering pointermove/pointerup for that finger, which
// is what made boxes feel "stuck". A box currently mid-gesture
// (see canvas.js) is never touched at all until the gesture ends.

import * as store from './store.js';
import { el, truncate } from './utils.js';
import { openBoxEditor } from './boxEditor.js';
import { highlightConnectionsForBox } from './connections.js';
import { getGestureActiveBoxIds } from './canvas.js';

const TYPE_LABEL = { note: 'Note', task: 'Task', resource: 'Link', media: 'Image', file: 'File', generic: 'Box' };
const GRADE_LABEL = { C: 'C', B: 'B', A: 'A', Special: '\u2605 S' };

export function renderBoxes(projectId) {
  const layer = document.getElementById('boxes-layer');
  const boxes = store.getProjectBoxes(projectId);
  const state = store.getState();
  const hasFilters = state.filters.tags.size || state.filters.statuses.size || state.filters.grades.size || state.filters.query;
  const gestureActiveIds = getGestureActiveBoxIds();
  const seenIds = new Set();

  boxes.forEach((box) => {
    seenIds.add(box.id);
    const flags = {
      selected: state.selection.has(box.id),
      dimmed: !!hasFilters && !store.boxMatchesFilters(box),
    };
    const existing = layer.querySelector(`:scope > .box[data-box-id="${box.id}"]`);

    if (gestureActiveIds.has(box.id) && existing) {
      // Mid-gesture: leave this box's DOM completely alone (that's what
      // keeps pointer capture alive on touch). Selection styling is the
      // one thing safe to toggle — it never removes anything.
      existing.classList.toggle('is-selected', flags.selected);
      existing.classList.toggle('is-dimmed', flags.dimmed);
      return;
    }

    if (existing) {
      updateBoxNode(existing, box, flags);
    } else {
      layer.appendChild(createBoxNode(box, flags));
    }
  });

  // Remove elements for boxes that no longer exist — but never one still mid-gesture.
  Array.from(layer.children).forEach((child) => {
    const id = child.dataset && child.dataset.boxId;
    if (id && !seenIds.has(id) && !gestureActiveIds.has(id)) child.remove();
  });
}

function outerStyle(box) {
  const w = (box.size && box.size.w) || 220;
  const heightPart = box.sizeLocked ? ` height:${box.size.h}px;` : '';
  return `left:${box.position.x}px; top:${box.position.y}px; width:${w}px;${heightPart}`;
}

function createBoxNode(box, flags) {
  const node = el('div', { class: '', 'data-box-id': box.id });
  // outer-level listeners are attached once, at creation, and never touched again —
  // re-attaching on every update would either duplicate them or (worse) require
  // recreating the node, which is exactly what we're avoiding.
  node.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    openBoxEditor(box.id);
  });
  node.addEventListener('mouseenter', () => highlightConnectionsForBox(box.id));
  node.addEventListener('mouseleave', () => highlightConnectionsForBox(null));
  updateBoxNode(node, box, flags);
  return node;
}

function updateBoxNode(node, box, flags) {
  const classes = ['box'];
  if (flags.selected) classes.push('is-selected');
  if (flags.dimmed) classes.push('is-dimmed');
  if (box.collapsed) classes.push('is-collapsed');
  node.className = classes.join(' ');
  node.setAttribute('style', outerStyle(box));
  fillBoxContent(node, box);
}

function fillBoxContent(node, box) {
  node.innerHTML = '';

  const head = el('div', { class: 'box-head' }, [
    el('span', { class: 'box-type-stamp', text: TYPE_LABEL[box.type] || 'Box' }),
    el('span', { class: 'box-title', text: box.title || 'Untitled box' }),
    box.grade ? el('span', { class: `box-grade-badge grade-${box.grade.toLowerCase()}`, title: `Grade ${box.grade}`, text: GRADE_LABEL[box.grade] }) : null,
    box.starred ? el('span', { class: 'box-star', text: '\u2605', title: 'Starred' }) : null,
    el('span', { class: 'box-status-dot', 'data-status': box.status, title: box.status }),
  ]);
  node.appendChild(head);

  const body = el('div', { class: 'box-body' });

  if (box.images && box.images[0]) {
    body.appendChild(el('img', { class: 'box-thumb', src: box.images[0].dataUrl, alt: '' }));
  }
  if (box.text) {
    body.appendChild(el('div', { class: 'box-preview-text', text: truncate(box.text, 140) }));
  }
  if (box.checklist && box.checklist.length) {
    const done = box.checklist.filter((c) => c.done).length;
    body.appendChild(el('div', { class: 'box-checklist-progress', text: `\u2611 ${done}/${box.checklist.length}` }));
  }
  if (box.links && box.links.length) {
    body.appendChild(el('div', { class: 'box-checklist-progress', text: `\u2197 ${box.links.length} link${box.links.length === 1 ? '' : 's'}` }));
  }
  if (box.files && box.files.length) {
    body.appendChild(el('div', { class: 'box-checklist-progress', text: `\u2398 ${box.files.length} file${box.files.length === 1 ? '' : 's'}` }));
  }
  if (box.tags && box.tags.length) {
    const tagWrap = el('div', { class: 'box-tags' });
    box.tags.forEach((t) => tagWrap.appendChild(el('span', { class: 'tag-chip', text: t })));
    body.appendChild(tagWrap);
  }
  node.appendChild(body);

  node.appendChild(el('button', {
    class: 'box-collapse-toggle',
    title: box.collapsed ? 'Expand' : 'Collapse',
    text: box.collapsed ? '+' : '\u2212',
    onclick: (e) => {
      e.stopPropagation();
      store.updateBox(box.id, { collapsed: !box.collapsed }, { record: false });
    },
  }));

  node.appendChild(el('div', { class: 'box-resize-handle', title: 'Drag to resize' }));
}
