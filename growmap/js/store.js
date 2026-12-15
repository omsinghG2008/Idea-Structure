// store.js
// The single source of truth for app state. Every mutation to
// projects/boxes/connections goes through an action here, so that
// history (undo/redo) and autosave stay consistent no matter which
// part of the UI triggered the change.
//
// UI modules should not mutate `state.data` directly — call an
// action, then re-render from `store.getState()` inside a subscriber.

import * as storage from './storage.js';
import * as history from './history.js';
import { createProject, createBox, createConnection, createChecklistItem, createLinkItem } from './model.js';

const state = {
  data: null,              // { projects, boxes, connections }
  activeProjectId: null,
  selection: new Set(),    // selected box ids, current project only
  viewMode: 'graph',       // graph | board | tree | timeline | slide
  filters: { tags: new Set(), statuses: new Set(), grades: new Set(), query: '' },
  canvasViews: {},         // projectId -> { pan:{x,y}, zoom }
  multiSelectMode: false,  // touch-friendly alternative to ctrl/shift+click
};

const subscribers = [];

export function subscribe(fn) {
  subscribers.push(fn);
  return () => {
    const i = subscribers.indexOf(fn);
    if (i >= 0) subscribers.splice(i, 1);
  };
}

function notify() {
  subscribers.forEach((fn) => fn(state));
}

function persist() {
  storage.saveDataDebounced(state.data);
}

// Wrap a mutation: optionally record undo history first, always persist + notify after.
function commit(mutator, opts) {
  const record = !opts || opts.record !== false;
  if (record) history.recordBeforeChange(state.data);
  mutator(state.data);
  persist();
  notify();
}

export function init() {
  state.data = storage.loadData();
  state.activeProjectId = state.data.activeProjectId || Object.keys(state.data.projects)[0] || null;
  history.resetHistory();
  notify();
}

export function getState() {
  return state;
}

// ============ PROJECTS ============

export function addProject(name, color) {
  const project = createProject(name, color);
  commit((data) => { data.projects[project.id] = project; });
  setActiveProject(project.id);
  return project;
}

export function deleteProject(projectId) {
  commit((data) => {
    delete data.projects[projectId];
    Object.keys(data.boxes).forEach((id) => { if (data.boxes[id].projectId === projectId) delete data.boxes[id]; });
    Object.keys(data.connections).forEach((id) => { if (data.connections[id].projectId === projectId) delete data.connections[id]; });
  });
  if (state.activeProjectId === projectId) {
    const remaining = Object.keys(state.data.projects);
    setActiveProject(remaining[0] || null);
  }
}

export function setActiveProject(projectId) {
  state.activeProjectId = projectId;
  state.data.activeProjectId = projectId;
  state.selection = new Set();
  state.viewMode = 'graph';
  storage.saveDataDebounced(state.data);
  notify();
}

export function getActiveProject() {
  return state.activeProjectId ? state.data.projects[state.activeProjectId] : null;
}

export function getProjectBoxes(projectId) {
  return Object.values(state.data.boxes).filter((b) => b.projectId === projectId);
}

export function getProjectConnections(projectId) {
  return Object.values(state.data.connections).filter((c) => c.projectId === projectId);
}

// ============ BOXES ============

export function addBox(projectId, overrides) {
  const box = createBox(projectId, overrides);
  commit((data) => { data.boxes[box.id] = box; });
  return box;
}

export function updateBox(boxId, patch, opts) {
  commit((data) => {
    const box = data.boxes[boxId];
    if (!box) return;
    Object.assign(box, patch, { updatedAt: Date.now() });
  }, opts);
}

// Used during drag — very frequent, so it skips undo history and
// relies on the caller to have recorded a checkpoint once at drag start.
export function setBoxPosition(boxId, position) {
  const box = state.data.boxes[boxId];
  if (!box) return;
  box.position = position;
  box.updatedAt = Date.now();
  persist();
  notify();
}

// Same idea as setBoxPosition, but for live-resize (see canvas.js).
export function setBoxSize(boxId, size) {
  const box = state.data.boxes[boxId];
  if (!box) return;
  box.size = size;
  box.sizeLocked = true;
  box.updatedAt = Date.now();
  persist();
  notify();
}

export function beginTransientChange() {
  history.recordBeforeChange(state.data);
}

export function deleteBox(boxId) {
  commit((data) => {
    delete data.boxes[boxId];
    Object.keys(data.connections).forEach((id) => {
      const c = data.connections[id];
      if (c.fromId === boxId || c.toId === boxId) delete data.connections[id];
    });
  });
  state.selection.delete(boxId);
}

export function deleteBoxes(boxIds) {
  commit((data) => {
    boxIds.forEach((boxId) => {
      delete data.boxes[boxId];
      Object.keys(data.connections).forEach((id) => {
        const c = data.connections[id];
        if (c.fromId === boxId || c.toId === boxId) delete data.connections[id];
      });
    });
  });
  boxIds.forEach((id) => state.selection.delete(id));
}

export function getBox(boxId) {
  return state.data.boxes[boxId];
}

// ---- checklist / links / images / files helpers (operate on a box patch) ----

export function addChecklistItem(boxId, text) {
  const box = state.data.boxes[boxId];
  const items = box.checklist.concat([createChecklistItem(text)]);
  updateBox(boxId, { checklist: items });
}
export function updateChecklistItem(boxId, itemId, patch) {
  const box = state.data.boxes[boxId];
  const items = box.checklist.map((it) => (it.id === itemId ? Object.assign({}, it, patch) : it));
  updateBox(boxId, { checklist: items }, { record: false });
}
export function removeChecklistItem(boxId, itemId) {
  const box = state.data.boxes[boxId];
  const items = box.checklist.filter((it) => it.id !== itemId);
  updateBox(boxId, { checklist: items });
}

export function addLinkItem(boxId, label, url) {
  const box = state.data.boxes[boxId];
  const items = box.links.concat([createLinkItem(label, url)]);
  updateBox(boxId, { links: items });
}
export function updateLinkItem(boxId, itemId, patch) {
  const box = state.data.boxes[boxId];
  const items = box.links.map((it) => (it.id === itemId ? Object.assign({}, it, patch) : it));
  updateBox(boxId, { links: items }, { record: false });
}
export function removeLinkItem(boxId, itemId) {
  const box = state.data.boxes[boxId];
  const items = box.links.filter((it) => it.id !== itemId);
  updateBox(boxId, { links: items });
}

export function addImage(boxId, name, dataUrl) {
  const box = state.data.boxes[boxId];
  const items = box.images.concat([{ id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name, dataUrl }]);
  updateBox(boxId, { images: items });
}
export function removeImage(boxId, imageId) {
  const box = state.data.boxes[boxId];
  const items = box.images.filter((it) => it.id !== imageId);
  updateBox(boxId, { images: items });
}

export function addFile(boxId, name, dataUrl, size) {
  const box = state.data.boxes[boxId];
  const items = box.files.concat([{ id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name, dataUrl, size }]);
  updateBox(boxId, { files: items });
}
export function removeFile(boxId, fileId) {
  const box = state.data.boxes[boxId];
  const items = box.files.filter((it) => it.id !== fileId);
  updateBox(boxId, { files: items });
}

// ============ CONNECTIONS ============

function connectionExists(data, aId, bId) {
  return Object.values(data.connections).some(
    (c) => (c.fromId === aId && c.toId === bId) || (c.fromId === bId && c.toId === aId)
  );
}

export function addConnection(projectId, fromId, toId, type) {
  if (fromId === toId) return null;
  if (connectionExists(state.data, fromId, toId)) return null;
  const conn = createConnection(projectId, fromId, toId, type);
  commit((data) => { data.connections[conn.id] = conn; });
  return conn;
}

// Connect a set of selected boxes: exactly two -> one link between them.
// More than two -> hub-and-spoke, first selected box is the hub.
export function connectBoxes(projectId, boxIds) {
  const ids = Array.from(boxIds);
  if (ids.length < 2) return 0;
  let created = 0;
  if (ids.length === 2) {
    if (addConnection(projectId, ids[0], ids[1])) created++;
  } else {
    const hub = ids[0];
    for (let i = 1; i < ids.length; i++) {
      if (addConnection(projectId, hub, ids[i])) created++;
    }
  }
  return created;
}

export function deleteConnection(connId) {
  commit((data) => { delete data.connections[connId]; });
}

export function getConnectionsForBox(boxId) {
  return Object.values(state.data.connections).filter((c) => c.fromId === boxId || c.toId === boxId);
}

export function getRelatedBoxes(boxId) {
  const conns = getConnectionsForBox(boxId);
  return conns.map((c) => {
    const otherId = c.fromId === boxId ? c.toId : c.fromId;
    return { connection: c, box: state.data.boxes[otherId] };
  }).filter((r) => !!r.box);
}

// ============ SELECTION ============

export function selectOnly(boxId) {
  state.selection = new Set(boxId ? [boxId] : []);
  notify();
}
export function toggleSelect(boxId) {
  if (state.selection.has(boxId)) state.selection.delete(boxId);
  else state.selection.add(boxId);
  notify();
}
export function setSelection(ids) {
  state.selection = new Set(ids);
  notify();
}
export function clearSelection() {
  state.selection = new Set();
  notify();
}

// ============ VIEW MODE / FILTERS ============

export function setViewMode(mode) {
  state.viewMode = mode;
  notify();
}

export function setSearchQuery(query) {
  state.filters.query = query;
  notify();
}
export function toggleTagFilter(tag) {
  if (state.filters.tags.has(tag)) state.filters.tags.delete(tag);
  else state.filters.tags.add(tag);
  notify();
}
export function toggleStatusFilter(status) {
  if (state.filters.statuses.has(status)) state.filters.statuses.delete(status);
  else state.filters.statuses.add(status);
  notify();
}
export function toggleGradeFilter(grade) {
  if (state.filters.grades.has(grade)) state.filters.grades.delete(grade);
  else state.filters.grades.add(grade);
  notify();
}
export function clearFilters() {
  state.filters = { tags: new Set(), statuses: new Set(), grades: new Set(), query: '' };
  notify();
}

export function boxMatchesFilters(box) {
  const f = state.filters;
  if (f.tags.size && !box.tags.some((t) => f.tags.has(t))) return false;
  if (f.statuses.size && !f.statuses.has(box.status)) return false;
  if (f.grades.size && !f.grades.has(box.grade || 'ungraded')) return false;
  if (f.query) {
    const q = f.query.toLowerCase();
    const haystack = `${box.title} ${box.text} ${box.tags.join(' ')}`.toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  return true;
}

// ============ MULTI-SELECT MODE (touch-friendly alternative to ctrl/shift+click) ============

export function setMultiSelectMode(on) {
  state.multiSelectMode = !!on;
  notify();
}
export function toggleMultiSelectMode() {
  state.multiSelectMode = !state.multiSelectMode;
  notify();
}

// ============ CANVAS VIEW (pan / zoom) PER PROJECT ============

export function getCanvasView(projectId) {
  if (!state.canvasViews[projectId]) {
    state.canvasViews[projectId] = { pan: { x: -2500, y: -1550 }, zoom: 1 };
  }
  return state.canvasViews[projectId];
}
export function setCanvasView(projectId, view) {
  state.canvasViews[projectId] = view;
}

// ============ UNDO / REDO ============

export function undo() {
  const restored = history.undo(state.data);
  if (!restored) return false;
  Object.assign(state.data, restored);
  persist();
  notify();
  return true;
}
export function redo() {
  const restored = history.redo(state.data);
  if (!restored) return false;
  Object.assign(state.data, restored);
  persist();
  notify();
  return true;
}
export function canUndo() { return history.canUndo(); }
export function canRedo() { return history.canRedo(); }

// ============ IMPORT ============

export function replaceAllData(newData) {
  state.data = newData;
  state.activeProjectId = newData.activeProjectId || Object.keys(newData.projects)[0] || null;
  state.selection = new Set();
  state.canvasViews = {};
  history.resetHistory();
  storage.saveDataImmediately(state.data);
  notify();
}
