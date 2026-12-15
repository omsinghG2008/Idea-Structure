// connections.js
// Connections are pure data (see model.js) — this file's only job
// is to turn that data into SVG lines, and keep the lines glued to
// whatever position the boxes currently have. Nothing here decides
// *whether* two boxes are related; store.js owns that.

import * as store from './store.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function boxCenter(box) {
  const w = (box.size && box.size.w) || 220;
  const h = (box.size && box.size.h) || 110;
  if (box.collapsed) return { x: box.position.x + w / 2, y: box.position.y + 17 };
  return { x: box.position.x + w / 2, y: box.position.y + h / 2 };
}

export function renderAllConnections(projectId) {
  const svg = document.getElementById('connections-layer');
  if (!svg) return;
  svg.innerHTML = '';
  const connections = store.getProjectConnections(projectId);

  connections.forEach((conn) => {
    const fromBox = store.getBox(conn.fromId);
    const toBox = store.getBox(conn.toId);
    if (!fromBox || !toBox) return;
    const a = boxCenter(fromBox);
    const b = boxCenter(toBox);

    // wide invisible line first, purely to make clicking a thin line easier
    const hit = document.createElementNS(SVG_NS, 'line');
    hit.setAttribute('x1', a.x); hit.setAttribute('y1', a.y);
    hit.setAttribute('x2', b.x); hit.setAttribute('y2', b.y);
    hit.setAttribute('stroke', 'transparent');
    hit.setAttribute('stroke-width', '14');
    hit.style.pointerEvents = 'stroke';
    hit.style.cursor = 'pointer';
    hit.dataset.connId = conn.id;
    hit.addEventListener('click', () => onLineClick(conn.id));

    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    line.setAttribute('class', 'connection-line');
    line.dataset.connId = conn.id;
    line.dataset.from = conn.fromId;
    line.dataset.to = conn.toId;
    if (conn.type === 'belongs-to') line.setAttribute('stroke-dasharray', '5 4');
    line.style.pointerEvents = 'none';

    svg.appendChild(hit);
    svg.appendChild(line);
  });
}

function onLineClick(connId) {
  const ok = window.confirm('Remove this connection between the two boxes?');
  if (ok) store.deleteConnection(connId);
}

// Fast path used while dragging: only touch the lines attached to
// the boxes that actually moved, instead of rebuilding the whole SVG.
export function updateLinesForBoxes(boxIds) {
  const idSet = new Set(boxIds);
  const svg = document.getElementById('connections-layer');
  if (!svg) return;
  const lines = svg.querySelectorAll('line.connection-line');
  lines.forEach((line) => {
    const from = line.dataset.from;
    const to = line.dataset.to;
    if (!idSet.has(from) && !idSet.has(to)) return;
    const fromBox = store.getBox(from);
    const toBox = store.getBox(to);
    if (!fromBox || !toBox) return;
    const a = boxCenter(fromBox);
    const b = boxCenter(toBox);
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    const connId = line.dataset.connId;
    const hit = svg.querySelector(`line[data-conn-id="${connId}"][stroke="transparent"]`);
    if (hit) {
      hit.setAttribute('x1', a.x); hit.setAttribute('y1', a.y);
      hit.setAttribute('x2', b.x); hit.setAttribute('y2', b.y);
    }
  });
}

export function highlightConnectionsForBox(boxId) {
  const svg = document.getElementById('connections-layer');
  if (!svg) return;
  svg.querySelectorAll('line.connection-line').forEach((line) => {
    const match = line.dataset.from === boxId || line.dataset.to === boxId;
    line.classList.toggle('is-highlighted', !!boxId && match);
  });
}
