// history.js
// Simple snapshot-based undo/redo. Before any action that mutates
// projects/boxes/connections, the caller takes a snapshot of the
// data as it was *before* the change. Undo/redo just replay those
// snapshots. This is not the most memory-efficient approach, but
// it is easy to reason about and hard to break.

const MAX_HISTORY = 60;

let undoStack = [];
let redoStack = [];

function snapshotOf(data) {
  // Only the "content" of the app is undoable — active project,
  // selection and view mode are UI state, not content.
  return JSON.stringify({
    projects: data.projects,
    boxes: data.boxes,
    connections: data.connections,
  });
}

export function resetHistory() {
  undoStack = [];
  redoStack = [];
}

// Call this BEFORE mutating data, passing the data as it currently is.
export function recordBeforeChange(data) {
  undoStack.push(snapshotOf(data));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
}

export function canUndo() { return undoStack.length > 0; }
export function canRedo() { return redoStack.length > 0; }

// Returns the restored {projects, boxes, connections} slice, or null.
export function undo(currentData) {
  if (!undoStack.length) return null;
  redoStack.push(snapshotOf(currentData));
  const prev = undoStack.pop();
  return JSON.parse(prev);
}

export function redo(currentData) {
  if (!redoStack.length) return null;
  undoStack.push(snapshotOf(currentData));
  const next = redoStack.pop();
  return JSON.parse(next);
}
