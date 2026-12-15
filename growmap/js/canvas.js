// canvas.js
// Owns pointer interaction on the graph view: panning, zooming
// (wheel + pinch), dragging boxes, resizing boxes, and rubber-band
// multi-select. Built on the Pointer Events API so mouse, touch and
// pen all go through the same code — touch just has a couple of
// extra affordances (pinch-to-zoom, long-press to multi-select)
// since it has no scroll wheel and no ctrl/shift keys.

import * as store from './store.js';
import { clamp } from './utils.js';
import { updateLinesForBoxes } from './connections.js';

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.5;
const LONG_PRESS_MS = 450;
const MOVE_THRESHOLD = 10; // px of movement that cancels a long-press / confirms a real drag
const TAP_THRESHOLD_MOUSE = 4;  // px of movement below which a mouse gesture still counts as "just a click"
const TAP_THRESHOLD_TOUCH = 12; // touch fingers jitter more than a mouse, so they need a bigger allowance

let viewport, canvas, selectionRectEl;

let dragState = null;       // active box-drag (one or more boxes)
let panState = null;        // active canvas pan
let rubberState = null;     // active rubber-band select
let resizeState = null;     // active box resize
let pendingTouch = null;    // touch pointerdown on a box, waiting to see if it's a tap, drag, or long-press
let rafPending = false;

const activePointers = new Map(); // pointerId -> {x, y}  — used to detect pinch (2-finger) gestures
let pinchState = null;

function tapThresholdFor(pointerType) {
  return pointerType === 'touch' ? TAP_THRESHOLD_TOUCH : TAP_THRESHOLD_MOUSE;
}

// If nothing is holding a pointer down right now, any leftover drag/pan/
// resize/rubber-band/pending-touch state is stale garbage from a gesture
// whose pointerup or pointercancel never reached us (rare, but has happened
// on some mobile browsers) — safest thing is to wipe it before the next
// gesture starts, rather than let it silently interfere.
function clearStaleGestureState() {
  if (activePointers.size > 0) return;
  if (pendingTouch) clearTimeout(pendingTouch.timer);
  pendingTouch = null;
  dragState = null;
  panState = null;
  resizeState = null;
  pinchState = null;
  if (rubberState) selectionRectEl.hidden = true;
  rubberState = null;
  viewport.classList.remove('is-panning');
}

// Used by boxRender.js so it knows which box(es) to leave completely
// untouched on the next render — see the big comment at the top of
// boxRender.js for why that matters on touch devices.
export function getGestureActiveBoxIds() {
  const ids = new Set();
  if (dragState) dragState.ids.forEach((id) => ids.add(id));
  if (pendingTouch) ids.add(pendingTouch.boxId);
  if (resizeState) ids.add(resizeState.boxId);
  return ids;
}

export function initCanvas() {
  viewport = document.getElementById('workspace-viewport');
  canvas = document.getElementById('workspace-canvas');
  selectionRectEl = document.getElementById('selection-rect');

  viewport.addEventListener('pointerdown', onViewportPointerDown);
  viewport.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointermove', onDocumentPointerMove);
  document.addEventListener('pointerup', onDocumentPointerUp);
  document.addEventListener('pointercancel', onDocumentPointerUp);

  // Event delegation: box drag/select and resize both start from a pointerdown
  // somewhere inside #boxes-layer, on whichever .box (or its resize handle) was hit.
  document.getElementById('boxes-layer').addEventListener('pointerdown', onBoxesLayerPointerDown);
}

export function applyCanvasTransform() {
  const project = store.getActiveProject();
  if (!project) return;
  const view = store.getCanvasView(project.id);
  canvas.style.transform = `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})`;
  updateZoomLabel(view.zoom);
}

function updateZoomLabel(zoom) {
  const label = document.getElementById('btn-zoom-reset');
  if (label) label.textContent = `${Math.round(zoom * 100)}%`;
}

// ============ WHEEL ZOOM (desktop trackpad / mouse) ============

function onWheel(e) {
  const project = store.getActiveProject();
  if (!project) return;
  e.preventDefault();
  const view = store.getCanvasView(project.id);
  const rect = viewport.getBoundingClientRect();
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;
  const factor = e.deltaY < 0 ? 1.08 : 0.93;
  zoomAround(view, mouseX, mouseY, view.zoom * factor);
  store.setCanvasView(project.id, view);
  applyCanvasTransform();
}

function zoomAround(view, anchorX, anchorY, targetZoom) {
  const newZoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
  const worldX = (anchorX - view.pan.x) / view.zoom;
  const worldY = (anchorY - view.pan.y) / view.zoom;
  view.pan.x = anchorX - worldX * newZoom;
  view.pan.y = anchorY - worldY * newZoom;
  view.zoom = newZoom;
}

export function zoomBy(factor) {
  const project = store.getActiveProject();
  if (!project) return;
  const view = store.getCanvasView(project.id);
  const rect = viewport.getBoundingClientRect();
  zoomAround(view, rect.width / 2, rect.height / 2, view.zoom * factor);
  store.setCanvasView(project.id, view);
  applyCanvasTransform();
}

export function resetView() {
  const project = store.getActiveProject();
  if (!project) return;
  store.setCanvasView(project.id, { pan: { x: -2500, y: -1550 }, zoom: 1 });
  applyCanvasTransform();
}

export function fitToBoxes() {
  const project = store.getActiveProject();
  if (!project) return;
  const boxes = store.getProjectBoxes(project.id);
  if (!boxes.length) return resetView();

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  boxes.forEach((b) => {
    minX = Math.min(minX, b.position.x);
    minY = Math.min(minY, b.position.y);
    maxX = Math.max(maxX, b.position.x + (b.size?.w || 220));
    maxY = Math.max(maxY, b.position.y + (b.size?.h || 110));
  });
  const rect = viewport.getBoundingClientRect();
  const padding = 80;
  const contentW = Math.max(1, maxX - minX);
  const contentH = Math.max(1, maxY - minY);
  const zoom = clamp(Math.min((rect.width - padding * 2) / contentW, (rect.height - padding * 2) / contentH), MIN_ZOOM, MAX_ZOOM);

  const view = { zoom, pan: { x: 0, y: 0 } };
  view.pan.x = (rect.width - contentW * zoom) / 2 - minX * zoom;
  view.pan.y = (rect.height - contentH * zoom) / 2 - minY * zoom;
  store.setCanvasView(project.id, view);
  applyCanvasTransform();
}

// ============ PAN + RUBBER-BAND + PINCH (pointerdown on empty canvas) ============

function onViewportPointerDown(e) {
  if (e.target.closest('.box')) return; // boxes-layer's own handler deals with these
  const project = store.getActiveProject();
  if (!project) return;

  clearStaleGestureState();
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* not fatal — events still bubble normally */ }

  if (activePointers.size === 2) {
    startPinch(project);
    return;
  }
  if (activePointers.size > 2) return; // ignore a 3rd finger

  const multiSelect = store.getState().multiSelectMode;
  if (e.shiftKey || (multiSelect && e.pointerType === 'touch')) {
    rubberState = {
      startX: e.clientX, startY: e.clientY,
      viewportRect: viewport.getBoundingClientRect(),
      moved: false,
    };
    selectionRectEl.hidden = false;
    selectionRectEl.style.width = '0px';
    selectionRectEl.style.height = '0px';
  } else {
    const view = store.getCanvasView(project.id);
    panState = {
      startX: e.clientX, startY: e.clientY,
      startPanX: view.pan.x, startPanY: view.pan.y,
      pointerType: e.pointerType,
      moved: false,
    };
    viewport.classList.add('is-panning');
  }
}

function startPinch(project) {
  // dropping into a 2-finger gesture cancels whatever single-pointer thing was happening
  if (pendingTouch) { clearTimeout(pendingTouch.timer); pendingTouch = null; }
  dragState = null;
  resizeState = null;
  panState = null;
  rubberState = null;
  selectionRectEl.hidden = true;
  const pts = Array.from(activePointers.values());
  const view = store.getCanvasView(project.id);
  pinchState = {
    startDist: distanceBetween(pts[0], pts[1]),
    startZoom: view.zoom,
    startMid: midpointOf(pts[0], pts[1]),
    startPanX: view.pan.x,
    startPanY: view.pan.y,
  };
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function midpointOf(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// ============ BOX DRAG / SELECT / RESIZE (pointerdown inside #boxes-layer) ============

function onBoxesLayerPointerDown(e) {
  if (e.target.closest('.box-collapse-toggle')) return; // its own click handler deals with this

  const resizeHandle = e.target.closest('.box-resize-handle');
  if (resizeHandle) {
    startResize(e, resizeHandle.closest('.box').dataset.boxId);
    return;
  }

  const boxEl = e.target.closest('.box');
  if (!boxEl) return;
  const boxId = boxEl.dataset.boxId;

  clearStaleGestureState();
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { boxEl.setPointerCapture(e.pointerId); } catch (err) { /* not fatal — events still bubble normally */ }

  if (activePointers.size >= 2) {
    const project = store.getActiveProject();
    if (project) startPinch(project);
    return;
  }

  const multiSelect = store.getState().multiSelectMode;

  // Touch, not already in multi-select mode: wait to see if this becomes a
  // tap, a drag, or a long-press (which turns into "select this box").
  if (e.pointerType === 'touch' && !multiSelect) {
    pendingTouch = {
      boxId,
      startX: e.clientX,
      startY: e.clientY,
      longPressed: false,
      timer: setTimeout(() => triggerLongPress(boxId), LONG_PRESS_MS),
    };
    e.stopPropagation();
    return;
  }

  beginBoxDrag(e, boxId, multiSelect);
  e.stopPropagation();
}

function triggerLongPress(boxId) {
  if (!pendingTouch || pendingTouch.boxId !== boxId) return;
  pendingTouch.longPressed = true;
  if (navigator.vibrate) navigator.vibrate(15);
  store.setMultiSelectMode(true);
  store.toggleSelect(boxId);
  pendingTouch = null;
}

function beginBoxDrag(e, boxId, multiSelect) {
  const project = store.getActiveProject();
  const state = store.getState();

  if (multiSelect || e.shiftKey || e.ctrlKey || e.metaKey) {
    store.toggleSelect(boxId);
  } else if (!state.selection.has(boxId)) {
    store.selectOnly(boxId);
  }
  // if the box was already part of a multi-selection, keep the whole group for a joint drag

  const view = store.getCanvasView(project.id);
  const ids = Array.from(store.getState().selection);
  const startPositions = {};
  ids.forEach((id) => {
    const b = store.getBox(id);
    if (b) startPositions[id] = { x: b.position.x, y: b.position.y };
  });

  store.beginTransientChange();
  dragState = {
    ids,
    startPositions,
    startMouseX: e.clientX,
    startMouseY: e.clientY,
    zoom: view.zoom,
    moved: false,
  };
}

function startResize(e, boxId) {
  const box = store.getBox(boxId);
  if (!box) return;
  const project = store.getActiveProject();
  const view = store.getCanvasView(project.id);
  store.beginTransientChange();
  resizeState = {
    boxId,
    startW: (box.size && box.size.w) || 220,
    startH: (box.size && box.size.h) || 110,
    startX: e.clientX,
    startY: e.clientY,
    zoom: view.zoom,
  };
  e.stopPropagation();
}

// ============ SHARED POINTERMOVE / POINTERUP ============

function onDocumentPointerMove(e) {
  if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pinchState) { updatePinch(); return; }

  if (pendingTouch) {
    const dx = e.clientX - pendingTouch.startX;
    const dy = e.clientY - pendingTouch.startY;
    if (Math.hypot(dx, dy) > MOVE_THRESHOLD) {
      // moved enough to be a real drag, not a tap or a long-press
      clearTimeout(pendingTouch.timer);
      const boxId = pendingTouch.boxId;
      pendingTouch = null;
      beginBoxDrag(e, boxId, store.getState().multiSelectMode);
    }
    return;
  }

  if (resizeState) {
    const dx = (e.clientX - resizeState.startX) / resizeState.zoom;
    const dy = (e.clientY - resizeState.startY) / resizeState.zoom;
    const box = store.getBox(resizeState.boxId);
    if (box) {
      box.size = {
        w: clamp(resizeState.startW + dx, 170, 640),
        h: clamp(resizeState.startH + dy, 80, 600),
      };
      scheduleResizeFrame();
    }
    return;
  }

  if (dragState) {
    dragState.moved = true;
    const dx = (e.clientX - dragState.startMouseX) / dragState.zoom;
    const dy = (e.clientY - dragState.startMouseY) / dragState.zoom;
    dragState.ids.forEach((id) => {
      const start = dragState.startPositions[id];
      if (!start) return;
      const box = store.getBox(id);
      if (!box) return;
      box.position = { x: start.x + dx, y: start.y + dy };
    });
    scheduleDragFrame();
    return;
  }

  if (panState) {
    const dx = e.clientX - panState.startX;
    const dy = e.clientY - panState.startY;
    if (Math.abs(dx) > tapThresholdFor(panState.pointerType) || Math.abs(dy) > tapThresholdFor(panState.pointerType)) panState.moved = true;
    const project = store.getActiveProject();
    if (!project) return;
    const view = store.getCanvasView(project.id);
    view.pan.x = panState.startPanX + dx;
    view.pan.y = panState.startPanY + dy;
    store.setCanvasView(project.id, view);
    applyCanvasTransform();
    return;
  }

  if (rubberState) {
    rubberState.moved = true;
    const x1 = Math.min(rubberState.startX, e.clientX) - rubberState.viewportRect.left;
    const y1 = Math.min(rubberState.startY, e.clientY) - rubberState.viewportRect.top;
    const w = Math.abs(e.clientX - rubberState.startX);
    const h = Math.abs(e.clientY - rubberState.startY);
    selectionRectEl.style.left = `${x1}px`;
    selectionRectEl.style.top = `${y1}px`;
    selectionRectEl.style.width = `${w}px`;
    selectionRectEl.style.height = `${h}px`;
  }
}

function updatePinch() {
  const project = store.getActiveProject();
  if (!project || activePointers.size < 2) return;
  const pts = Array.from(activePointers.values());
  const dist = distanceBetween(pts[0], pts[1]);
  const mid = midpointOf(pts[0], pts[1]);
  const view = store.getCanvasView(project.id);
  const rect = viewport.getBoundingClientRect();
  const targetZoom = clamp(pinchState.startZoom * (dist / pinchState.startDist), MIN_ZOOM, MAX_ZOOM);

  // re-derive pan from the pinch's starting state each move, so the point
  // under the fingers at gesture start stays under the fingers throughout
  const anchorWorldX = (pinchState.startMid.x - rect.left - pinchState.startPanX) / pinchState.startZoom;
  const anchorWorldY = (pinchState.startMid.y - rect.top - pinchState.startPanY) / pinchState.startZoom;
  view.zoom = targetZoom;
  view.pan.x = (mid.x - rect.left) - anchorWorldX * targetZoom;
  view.pan.y = (mid.y - rect.top) - anchorWorldY * targetZoom;

  store.setCanvasView(project.id, view);
  applyCanvasTransform();
}

function scheduleDragFrame() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    if (!dragState) return;
    dragState.ids.forEach((id) => {
      const boxEl = document.querySelector(`.box[data-box-id="${id}"]`);
      const box = store.getBox(id);
      if (boxEl && box) {
        boxEl.style.left = `${box.position.x}px`;
        boxEl.style.top = `${box.position.y}px`;
      }
    });
    updateLinesForBoxes(dragState.ids);
  });
}

function scheduleResizeFrame() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    if (!resizeState) return;
    const boxEl = document.querySelector(`.box[data-box-id="${resizeState.boxId}"]`);
    const box = store.getBox(resizeState.boxId);
    if (boxEl && box) {
      boxEl.style.width = `${box.size.w}px`;
      boxEl.style.height = `${box.size.h}px`;
    }
    updateLinesForBoxes([resizeState.boxId]);
  });
}

function onDocumentPointerUp(e) {
  activePointers.delete(e.pointerId);

  if (pinchState) {
    if (activePointers.size < 2) pinchState = null;
    return;
  }

  if (pendingTouch) {
    clearTimeout(pendingTouch.timer);
    if (!pendingTouch.longPressed) {
      // a genuine tap: select just this box (dblclick / double-tap, handled
      // elsewhere, is what opens the editor)
      const multiSelect = store.getState().multiSelectMode;
      if (multiSelect) store.toggleSelect(pendingTouch.boxId);
      else store.selectOnly(pendingTouch.boxId);
    }
    pendingTouch = null;
    return;
  }

  if (resizeState) {
    const box = store.getBox(resizeState.boxId);
    if (box) store.setBoxSize(resizeState.boxId, box.size);
    resizeState = null;
    return;
  }

  if (dragState) {
    if (dragState.moved) {
      dragState.ids.forEach((id) => {
        const box = store.getBox(id);
        if (box) store.setBoxPosition(id, box.position);
      });
    }
    dragState = null;
    return;
  }

  if (panState) {
    viewport.classList.remove('is-panning');
    if (!panState.moved) store.clearSelection();
    panState = null;
    return;
  }

  if (rubberState) {
    if (rubberState.moved) finishRubberSelect();
    selectionRectEl.hidden = true;
    rubberState = null;
  }
}

function finishRubberSelect() {
  const project = store.getActiveProject();
  if (!project) return;
  const rect = selectionRectEl.getBoundingClientRect();
  const boxes = store.getProjectBoxes(project.id);
  const ids = [];
  boxes.forEach((b) => {
    const boxEl = document.querySelector(`.box[data-box-id="${b.id}"]`);
    if (!boxEl) return;
    const bRect = boxEl.getBoundingClientRect();
    const overlaps = !(bRect.right < rect.left || bRect.left > rect.right || bRect.bottom < rect.top || bRect.top > rect.bottom);
    if (overlaps) ids.push(b.id);
  });
  const existing = Array.from(store.getState().selection);
  store.setSelection(Array.from(new Set(existing.concat(ids))));
}
