// toolbar.js
// Wires up the toolbar that sits above the workspace: adding a
// box, undo/redo, switching view mode, zoom controls, the tag and
// status filter chips, and export/import.

import * as store from './store.js';
import * as canvas from './canvas.js';
import * as storage from './storage.js';
import { el, showToast } from './utils.js';
import { openBoxEditor } from './boxEditor.js';
import { handleConnectClick, handleDeleteSelectedClick } from './selection.js';
import { BOX_STATUSES, GRADES } from './model.js';

let pendingImportData = null;

export function initToolbar() {
  document.getElementById('btn-add-box').addEventListener('click', handleAddBox);
  document.getElementById('btn-connect').addEventListener('click', handleConnectClick);
  document.getElementById('btn-delete-selected').addEventListener('click', handleDeleteSelectedClick);

  document.getElementById('btn-undo').addEventListener('click', () => {
    if (!store.undo()) showToast('Nothing to undo.');
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    if (!store.redo()) showToast('Nothing to redo.');
  });

  document.getElementById('view-switch').addEventListener('click', (e) => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    store.setViewMode(btn.dataset.view);
  });

  document.getElementById('btn-zoom-in').addEventListener('click', () => canvas.zoomBy(1.2));
  document.getElementById('btn-zoom-out').addEventListener('click', () => canvas.zoomBy(1 / 1.2));
  document.getElementById('btn-zoom-reset').addEventListener('click', () => canvas.resetView());
  document.getElementById('btn-fit-view').addEventListener('click', () => canvas.fitToBoxes());

  document.getElementById('btn-select-mode').addEventListener('click', () => {
    store.toggleMultiSelectMode();
  });

  document.getElementById('btn-clear-filters').addEventListener('click', () => {
    store.clearFilters();
    document.getElementById('box-search-input').value = '';
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    storage.exportData(store.getState().data);
  });
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-import-input').click();
  });
  document.getElementById('file-import-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      pendingImportData = await storage.readImportFile(file);
      document.getElementById('import-summary').textContent = storage.summarizeData(pendingImportData);
      document.getElementById('import-modal').hidden = false;
    } catch (err) {
      showToast(err.message || 'Could not read that file.');
    }
    e.target.value = '';
  });
  document.getElementById('btn-export-before-import').addEventListener('click', () => {
    storage.exportData(store.getState().data);
  });
  document.getElementById('btn-cancel-import').addEventListener('click', () => {
    pendingImportData = null;
    document.getElementById('import-modal').hidden = true;
  });
  document.getElementById('btn-confirm-import').addEventListener('click', () => {
    if (pendingImportData) {
      store.replaceAllData(pendingImportData);
      showToast('Backup imported.');
    }
    pendingImportData = null;
    document.getElementById('import-modal').hidden = true;
  });
}

function handleAddBox() {
  const project = store.getActiveProject();
  if (!project) return;
  const view = store.getCanvasView(project.id);
  const viewport = document.getElementById('workspace-viewport');
  const rect = viewport.getBoundingClientRect();
  const centerWorldX = (rect.width / 2 - view.pan.x) / view.zoom - 110;
  const centerWorldY = (rect.height / 2 - view.pan.y) / view.zoom - 55;

  const box = store.addBox(project.id, {
    title: 'New box',
    position: { x: centerWorldX, y: centerWorldY },
  });
  store.selectOnly(box.id);
  requestAnimationFrame(() => {
    const el2 = document.querySelector(`.box[data-box-id="${box.id}"]`);
    if (el2) el2.classList.add('is-new');
  });
  openBoxEditor(box.id);
}

export function refreshUndoRedoButtons() {
  document.getElementById('btn-undo').disabled = !store.canUndo();
  document.getElementById('btn-redo').disabled = !store.canRedo();
}

export function refreshViewSwitchButtons() {
  const mode = store.getState().viewMode;
  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === mode);
  });
}

export function refreshSelectModeButton() {
  const on = store.getState().multiSelectMode;
  const btn = document.getElementById('btn-select-mode');
  btn.classList.toggle('is-active', on);
  btn.textContent = on ? 'Select: On' : 'Select: Off';
  btn.title = on
    ? 'Multi-select is on — tap boxes to add/remove them from the selection. Tap again to turn off.'
    : 'Multi-select mode — tap boxes to add them to the selection (handy on touch, where there\u2019s no ctrl/shift key)';
}

export function renderFilterBar(projectId) {
  const boxes = store.getProjectBoxes(projectId);
  const tagSet = new Set();
  boxes.forEach((b) => (b.tags || []).forEach((t) => tagSet.add(t)));
  const filters = store.getState().filters;

  const tagList = document.getElementById('tag-filter-list');
  tagList.innerHTML = '';
  if (!tagSet.size) {
    tagList.appendChild(el('span', { class: 'hint', text: 'none yet' }));
  } else {
    Array.from(tagSet).sort().forEach((tag) => {
      tagList.appendChild(el('span', {
        class: `tag-chip is-filter${filters.tags.has(tag) ? ' is-active' : ''}`,
        text: tag,
        onclick: () => store.toggleTagFilter(tag),
      }));
    });
  }

  const statusList = document.getElementById('status-filter-list');
  statusList.innerHTML = '';
  BOX_STATUSES.forEach((status) => {
    statusList.appendChild(el('span', {
      class: `status-chip${filters.statuses.has(status) ? ' is-active' : ''}`,
      text: status,
      onclick: () => store.toggleStatusFilter(status),
    }));
  });

  const gradeList = document.getElementById('grade-filter-list');
  gradeList.innerHTML = '';
  GRADES.forEach((grade) => {
    gradeList.appendChild(el('span', {
      class: `status-chip${filters.grades.has(grade) ? ' is-active' : ''}`,
      text: grade,
      onclick: () => store.toggleGradeFilter(grade),
    }));
  });
}
