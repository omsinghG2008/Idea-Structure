// selection.js
// Bridges the current box selection (held in store.js) to the two
// toolbar actions that only make sense with something selected:
// Merge/Connect and Delete.

import * as store from './store.js';
import { showToast } from './utils.js';

export function refreshSelectionUI() {
  const size = store.getState().selection.size;
  const connectBtn = document.getElementById('btn-connect');
  const deleteBtn = document.getElementById('btn-delete-selected');
  connectBtn.disabled = size < 2;
  deleteBtn.disabled = size < 1;
  connectBtn.textContent = size >= 2 ? `Merge / Connect (${size})` : 'Merge / Connect';
  deleteBtn.textContent = size >= 1 ? `Delete (${size})` : 'Delete';
}

export function handleConnectClick() {
  const project = store.getActiveProject();
  if (!project) return;
  const ids = Array.from(store.getState().selection);
  if (ids.length < 2) return;
  const created = store.connectBoxes(project.id, ids);
  if (created > 0) {
    showToast(ids.length === 2 ? 'Connected.' : `Connected ${created} box${created === 1 ? '' : 'es'} to the first selected box.`);
  } else {
    showToast('Those boxes are already connected.');
  }
}

export function handleDeleteSelectedClick() {
  const ids = Array.from(store.getState().selection);
  if (!ids.length) return;
  const msg = ids.length === 1 ? 'Delete this box?' : `Delete these ${ids.length} boxes?`;
  if (window.confirm(msg)) {
    store.deleteBoxes(ids);
    showToast('Deleted.');
  }
}
