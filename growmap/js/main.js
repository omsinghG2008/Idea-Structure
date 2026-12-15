// main.js
// The only file that knows about every other module. It initializes
// everything once, subscribes to the store, and on every state change
// re-renders whichever parts of the UI are currently visible.
//
// If you're adding a new feature: add its own module, then wire it
// in here rather than reaching into other modules' internals.

import * as store from './store.js';
import * as canvas from './canvas.js';
import * as minimap from './minimap.js';
import * as topbar from './topbar.js';
import * as toolbar from './toolbar.js';
import * as search from './search.js';
import { renderBoxes } from './boxRender.js';
import { renderAllConnections } from './connections.js';
import { initBoxEditor, closeBoxEditor } from './boxEditor.js';
import { refreshSelectionUI } from './selection.js';
import { renderBoardView } from './views/viewBoard.js';
import { renderTreeView } from './views/viewTree.js';
import { renderTimelineView } from './views/viewTimeline.js';
import { renderSlideView, stepSlide } from './views/viewSlide.js';

let lastRenderKey = '';

function render(state) {
  const project = store.getActiveProject();
  const emptyState = document.getElementById('empty-state');
  const workspace = document.getElementById('workspace');

  if (!project) {
    emptyState.hidden = false;
    workspace.hidden = true;
    topbar.renderProjectTabs();
    return;
  }

  emptyState.hidden = true;
  workspace.hidden = false;

  topbar.renderProjectTabs();
  toolbar.renderFilterBar(project.id);
  toolbar.refreshUndoRedoButtons();
  toolbar.refreshViewSwitchButtons();
  toolbar.refreshSelectModeButton();
  refreshSelectionUI();

  showActivePane(project.id, state.viewMode);

  switch (state.viewMode) {
    case 'graph':
      canvas.applyCanvasTransform();
      renderBoxes(project.id);
      renderAllConnections(project.id);
      minimap.renderMinimap(project.id);
      break;
    case 'board':
      renderBoardView(project.id);
      break;
    case 'tree':
      renderTreeView(project.id);
      break;
    case 'timeline':
      renderTimelineView(project.id);
      break;
    case 'slide':
      renderSlideView(project.id);
      break;
    default:
      break;
  }
}

function showActivePane(projectId, viewMode) {
  const panes = ['graph', 'board', 'tree', 'timeline', 'slide'];
  const key = `${projectId}:${viewMode}`;
  const isNewPane = key !== lastRenderKey;
  lastRenderKey = key;

  panes.forEach((name) => {
    const pane = document.getElementById(`view-${name}`);
    const active = name === viewMode;
    pane.hidden = !active;
    if (active && isNewPane) {
      pane.classList.remove('is-revealing');
      // restart the CSS animation
      void pane.offsetWidth;
      pane.classList.add('is-revealing');
    }
  });
}

// ============ MODALS: generic close wiring ============

function initModals() {
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) closeTopModal();
    });
  });
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeTopModal);
  });
}

function closeTopModal() {
  if (!document.getElementById('box-modal').hidden) { closeBoxEditor(); return; }
  ['project-modal', 'search-modal', 'import-modal'].forEach((id) => {
    document.getElementById(id).hidden = true;
  });
}

function anyModalOpen() {
  return ['box-modal', 'project-modal', 'search-modal', 'import-modal']
    .some((id) => !document.getElementById(id).hidden);
}

// ============ KEYBOARD SHORTCUTS ============

function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      if (anyModalOpen()) closeTopModal();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      search.openGlobalSearch();
      return;
    }

    if (isTyping) return; // let every other shortcut fall through to native text editing

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      store.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y' || (e.shiftKey && (e.key === 'z' || e.key === 'Z')))) {
      e.preventDefault();
      store.redo();
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && store.getState().selection.size && document.getElementById('box-modal').hidden) {
      e.preventDefault();
      const ids = Array.from(store.getState().selection);
      const msg = ids.length === 1 ? 'Delete this box?' : `Delete these ${ids.length} boxes?`;
      if (window.confirm(msg)) store.deleteBoxes(ids);
      return;
    }
    if (store.getState().viewMode === 'slide' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const project = store.getActiveProject();
      if (project) stepSlide(project.id, e.key === 'ArrowRight' ? 1 : -1);
    }
  });
}

// ============ BOOT ============

function boot() {
  store.init();

  canvas.initCanvas();
  minimap.initMinimap();
  topbar.initTopbar();
  toolbar.initToolbar();
  search.initSearch();
  initBoxEditor();
  initModals();
  initKeyboardShortcuts();

  store.subscribe(render);
  render(store.getState());
}

document.addEventListener('DOMContentLoaded', boot);
