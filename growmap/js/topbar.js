// topbar.js
// The row of project "tabs" across the top, and the small modal
// used to create a new project. Selecting a tab is what triggers
// the pull-down reveal animation on the workspace (see main.js,
// which adds .is-revealing to the active view pane).

import * as store from './store.js';
import { el } from './utils.js';
import { PROJECT_COLORS } from './model.js';

let selectedColor = PROJECT_COLORS[0];

export function renderProjectTabs() {
  const nav = document.getElementById('project-tabs');
  nav.innerHTML = '';
  const data = store.getState().data;
  const activeId = store.getState().activeProjectId;

  Object.values(data.projects)
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((project) => {
      const tab = el('button', {
        class: `project-tab${project.id === activeId ? ' is-active' : ''}`,
        style: `--tab-accent: var(--${project.color || 'proj-red'});`,
        title: 'Pull down to open',
        onclick: () => store.setActiveProject(project.id),
      }, [
        document.createTextNode(project.name),
        el('span', {
          class: 'project-tab-delete',
          title: `Delete "${project.name}"`,
          text: '\u2715',
          onclick: (e) => {
            e.stopPropagation();
            const boxCount = store.getProjectBoxes(project.id).length;
            const msg = boxCount
              ? `Delete "${project.name}" and its ${boxCount} box${boxCount === 1 ? '' : 'es'}? This cannot be undone.`
              : `Delete "${project.name}"?`;
            if (window.confirm(msg)) store.deleteProject(project.id);
          },
        }),
      ]);
      nav.appendChild(tab);
    });
}

export function initTopbar() {
  document.getElementById('btn-new-project').addEventListener('click', openNewProjectModal);
  document.getElementById('btn-create-project').addEventListener('click', createProjectFromModal);
  document.getElementById('new-project-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') createProjectFromModal();
  });
}

function openNewProjectModal() {
  selectedColor = PROJECT_COLORS[Object.keys(store.getState().data.projects).length % PROJECT_COLORS.length];
  document.getElementById('new-project-name').value = '';
  renderColorSwatches();
  document.getElementById('project-modal').hidden = false;
  document.getElementById('new-project-name').focus();
}

function renderColorSwatches() {
  const wrap = document.getElementById('project-color-swatches');
  wrap.innerHTML = '';
  wrap.style.display = 'flex';
  wrap.style.gap = '8px';
  PROJECT_COLORS.forEach((token) => {
    const swatch = el('button', {
      type: 'button',
      title: token.replace('proj-', ''),
      style: `width:26px;height:26px;border-radius:50%;border:2px solid var(--ink);background:var(--${token});${token === selectedColor ? 'outline:2px solid var(--ink);outline-offset:2px;' : ''}`,
      onclick: () => { selectedColor = token; renderColorSwatches(); },
    });
    wrap.appendChild(swatch);
  });
}

function createProjectFromModal() {
  const name = document.getElementById('new-project-name').value.trim();
  if (!name) return;
  store.addProject(name, selectedColor);
  document.getElementById('project-modal').hidden = true;
}
