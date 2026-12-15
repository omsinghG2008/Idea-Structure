// viewTree.js
// Reads the same connection graph as the graph view, but lays it
// out as nested lists instead of free-floating boxes with lines.
// Each connected group of boxes becomes one tree, rooted at its
// oldest box; boxes with no connections show up as single-item
// trees of their own.

import * as store from '../store.js';
import { el } from '../utils.js';
import { openBoxEditor } from '../boxEditor.js';

const collapsedNodes = new Set(); // boxIds the user has collapsed, kept for this session only

export function renderTreeView(projectId) {
  const root = document.getElementById('view-tree');
  root.innerHTML = '';
  if (!projectId) return;

  const boxes = store.getProjectBoxes(projectId);
  if (!boxes.length) {
    root.appendChild(el('p', { class: 'hint', text: 'No boxes in this project yet.' }));
    return;
  }

  const adjacency = buildAdjacency(projectId, boxes);
  const forest = buildForest(boxes, adjacency);

  const list = el('ul', { class: 'tree-root-list' });
  forest.forEach((rootBox) => list.appendChild(renderNode(rootBox, adjacency, new Set())));
  root.appendChild(list);
}

function buildAdjacency(projectId, boxes) {
  const map = {};
  boxes.forEach((b) => { map[b.id] = []; });
  store.getProjectConnections(projectId).forEach((c) => {
    if (map[c.fromId]) map[c.fromId].push(c.toId);
    if (map[c.toId]) map[c.toId].push(c.fromId);
  });
  return map;
}

function buildForest(boxes, adjacency) {
  const byId = {};
  boxes.forEach((b) => { byId[b.id] = b; });
  const visited = new Set();
  const roots = [];

  // stable order: oldest first, so the same box tends to end up as root each render
  const ordered = boxes.slice().sort((a, b) => a.createdAt - b.createdAt);

  ordered.forEach((box) => {
    if (visited.has(box.id)) return;
    // walk this component to mark it visited, box becomes the root
    roots.push(box);
    const queue = [box.id];
    visited.add(box.id);
    while (queue.length) {
      const current = queue.shift();
      (adjacency[current] || []).forEach((neighborId) => {
        if (!visited.has(neighborId) && byId[neighborId]) {
          visited.add(neighborId);
          queue.push(neighborId);
        }
      });
    }
  });
  return roots;
}

function renderNode(box, adjacency, ancestry) {
  const nextAncestry = new Set(ancestry);
  nextAncestry.add(box.id);
  const children = (adjacency[box.id] || []).filter((id) => !ancestry.has(id) && id !== box.id);
  const uniqueChildren = Array.from(new Set(children));
  const isCollapsed = collapsedNodes.has(box.id);

  const row = el('div', { class: 'tree-node-row' }, [
    uniqueChildren.length
      ? el('span', {
          class: 'tree-toggle', text: isCollapsed ? '\u25B8' : '\u25BE',
          onclick: (e) => { e.stopPropagation(); toggleCollapsed(box.id); },
        })
      : el('span', { class: 'tree-toggle', text: '' }),
    el('span', { class: 'box-status-dot', 'data-status': box.status }),
    el('span', { text: box.title || 'Untitled box' }),
  ]);
  row.addEventListener('click', () => openBoxEditor(box.id));

  const nodeWrap = el('div', { class: 'tree-node' }, [row]);

  if (uniqueChildren.length && !isCollapsed) {
    const childList = el('ul', { class: 'tree-children' });
    uniqueChildren.forEach((childId) => {
      // guard against a child pointing back into an ancestor via a different path
      const childBox = store.getBox(childId);
      if (!childBox) return;
      childList.appendChild(renderNode(childBox, adjacency, nextAncestry));
    });
    nodeWrap.appendChild(childList);
  }
  return nodeWrap;
}

function toggleCollapsed(boxId) {
  if (collapsedNodes.has(boxId)) collapsedNodes.delete(boxId);
  else collapsedNodes.add(boxId);
  const projectId = store.getActiveProject()?.id;
  if (projectId) renderTreeView(projectId);
}
