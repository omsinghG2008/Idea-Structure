// boxEditor.js
// The modal where a box's full content is edited: title, type,
// status, tags, notes, checklist, links, images, files, and its
// related boxes. Deliberately self-contained: it reads the box
// once when opened and writes straight to the store on every
// change, so it never has to re-render itself while the user is
// mid-keystroke (which would steal focus out of whatever they're
// typing in).

import * as store from './store.js';
import { el, readFileAsDataURL, showToast, formatDateTime } from './utils.js';

let currentBoxId = null;
let sessionDirty = false; // used to group free-typing edits into one undo step

function ensureCheckpoint() {
  if (!sessionDirty) {
    store.beginTransientChange();
    sessionDirty = true;
  }
}

export function openBoxEditor(boxId) {
  const box = store.getBox(boxId);
  if (!box) return;
  currentBoxId = boxId;
  sessionDirty = false;

  document.getElementById('box-title-input').value = box.title;
  document.getElementById('box-type-select').value = box.type;
  document.getElementById('box-status-select').value = box.status;
  document.getElementById('box-grade-select').value = box.grade || '';
  document.getElementById('box-starred-input').checked = !!box.starred;
  document.getElementById('box-tags-input').value = (box.tags || []).join(', ');
  document.getElementById('box-text-input').value = box.text || '';

  renderChecklist();
  renderLinks();
  renderImages();
  renderFiles();
  renderRelated();

  const hasOptionalContent = (box.tags && box.tags.length) || box.text
    || (box.checklist && box.checklist.length) || (box.links && box.links.length)
    || (box.images && box.images.length) || (box.files && box.files.length);
  setOptionalFieldsVisible(!!hasOptionalContent);

  document.getElementById('box-modal').hidden = false;
  document.getElementById('box-title-input').focus();
}

function setOptionalFieldsVisible(visible) {
  document.getElementById('box-optional-fields').hidden = !visible;
  document.getElementById('btn-toggle-optional').textContent = visible
    ? '\u2212 Hide extra details'
    : '+ Add more details (optional)';
}

export function closeBoxEditor() {
  document.getElementById('box-modal').hidden = true;
  currentBoxId = null;
}

export function isBoxEditorOpenFor(boxId) {
  return currentBoxId === boxId;
}

function patch(fields, opts) {
  if (!currentBoxId) return;
  store.updateBox(currentBoxId, fields, opts);
}

export function initBoxEditor() {
  document.getElementById('box-title-input').addEventListener('input', (e) => {
    ensureCheckpoint();
    patch({ title: e.target.value }, { record: false });
  });
  document.getElementById('box-type-select').addEventListener('change', (e) => {
    patch({ type: e.target.value });
  });
  document.getElementById('box-status-select').addEventListener('change', (e) => {
    patch({ status: e.target.value });
  });
  document.getElementById('box-grade-select').addEventListener('change', (e) => {
    patch({ grade: e.target.value || null });
  });
  document.getElementById('btn-toggle-optional').addEventListener('click', () => {
    const nowHidden = document.getElementById('box-optional-fields').hidden;
    setOptionalFieldsVisible(nowHidden);
  });
  document.getElementById('box-starred-input').addEventListener('change', (e) => {
    patch({ starred: e.target.checked });
  });
  document.getElementById('box-tags-input').addEventListener('input', (e) => {
    ensureCheckpoint();
    const tags = e.target.value.split(',').map((t) => t.trim()).filter(Boolean);
    patch({ tags }, { record: false });
  });
  document.getElementById('box-text-input').addEventListener('input', (e) => {
    ensureCheckpoint();
    patch({ text: e.target.value }, { record: false });
  });

  document.getElementById('btn-add-checklist-item').addEventListener('click', () => {
    store.addChecklistItem(currentBoxId, '');
    renderChecklist();
  });
  document.getElementById('btn-add-link').addEventListener('click', () => {
    store.addLinkItem(currentBoxId, '', '');
    renderLinks();
  });

  document.getElementById('image-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readFileAsDataURL(file);
        store.addImage(currentBoxId, file.name, dataUrl);
      } catch (err) {
        showToast('Could not read that image.');
      }
    }
    renderImages();
    e.target.value = '';
  });

  document.getElementById('attachment-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > 4 * 1024 * 1024) {
        showToast(`${file.name} is over 4MB — skipped (localStorage has limited space).`, 3200);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataURL(file);
        store.addFile(currentBoxId, file.name, dataUrl, file.size);
      } catch (err) {
        showToast('Could not read that file.');
      }
    }
    renderFiles();
    e.target.value = '';
  });

  document.getElementById('btn-delete-box').addEventListener('click', () => {
    if (!currentBoxId) return;
    if (window.confirm('Delete this box and every connection attached to it? This cannot be undone from here, but Ctrl+Z will bring it back.')) {
      store.deleteBox(currentBoxId);
      closeBoxEditor();
    }
  });
  document.getElementById('btn-close-box-modal').addEventListener('click', closeBoxEditor);
}

// ============ CHECKLIST ============

function renderChecklist() {
  const box = store.getBox(currentBoxId);
  const list = document.getElementById('checklist-items');
  list.innerHTML = '';
  (box.checklist || []).forEach((item) => {
    const li = el('li', { class: `checklist-item${item.done ? ' is-done' : ''}` }, [
      el('input', {
        type: 'checkbox', checked: item.done ? 'checked' : null,
        onchange: (e) => store.updateChecklistItem(currentBoxId, item.id, { done: e.target.checked }),
      }),
      el('input', {
        type: 'text', value: item.text, placeholder: 'Checklist item',
        oninput: (e) => { ensureCheckpoint(); store.updateChecklistItem(currentBoxId, item.id, { text: e.target.value }); },
      }),
      el('button', { class: 'remove-x', title: 'Remove', text: '\u2715', onclick: () => { store.removeChecklistItem(currentBoxId, item.id); renderChecklist(); } }),
    ]);
    list.appendChild(li);
  });
}

// ============ LINKS ============

function renderLinks() {
  const box = store.getBox(currentBoxId);
  const list = document.getElementById('link-items');
  list.innerHTML = '';
  (box.links || []).forEach((item) => {
    const li = el('li', {}, [
      el('input', {
        type: 'text', value: item.label, placeholder: 'Label', style: 'flex:0 0 40%;',
        oninput: (e) => { ensureCheckpoint(); store.updateLinkItem(currentBoxId, item.id, { label: e.target.value }); },
      }),
      el('input', {
        type: 'text', value: item.url, placeholder: 'https://…',
        oninput: (e) => { ensureCheckpoint(); store.updateLinkItem(currentBoxId, item.id, { url: e.target.value }); },
      }),
      el('button', { class: 'remove-x', title: 'Remove', text: '\u2715', onclick: () => { store.removeLinkItem(currentBoxId, item.id); renderLinks(); } }),
    ]);
    list.appendChild(li);
  });
}

// ============ IMAGES ============

function renderImages() {
  const box = store.getBox(currentBoxId);
  const grid = document.getElementById('image-items');
  grid.innerHTML = '';
  (box.images || []).forEach((img) => {
    grid.appendChild(el('div', { class: 'thumb-item' }, [
      el('img', { src: img.dataUrl, alt: img.name || '' }),
      el('button', { class: 'remove-x', title: 'Remove', text: '\u2715', onclick: () => { store.removeImage(currentBoxId, img.id); renderImages(); } }),
    ]));
  });
}

// ============ FILES ============

function renderFiles() {
  const box = store.getBox(currentBoxId);
  const list = document.getElementById('file-items');
  list.innerHTML = '';
  (box.files || []).forEach((f) => {
    const sizeKb = f.size ? `${Math.round(f.size / 1024)}KB` : '';
    const link = el('a', { href: f.dataUrl, download: f.name, text: f.name, style: 'flex:1 1 auto;' });
    list.appendChild(el('li', {}, [
      link,
      el('span', { class: 'hint', text: sizeKb }),
      el('button', { class: 'remove-x', title: 'Remove', text: '\u2715', onclick: () => { store.removeFile(currentBoxId, f.id); renderFiles(); } }),
    ]));
  });
}

// ============ RELATED (backlinks) ============

function renderRelated() {
  const related = store.getRelatedBoxes(currentBoxId);
  const list = document.getElementById('related-items');
  list.innerHTML = '';
  if (!related.length) {
    list.appendChild(el('li', { class: 'hint', text: 'No connections yet. Select this box and another, then click Merge / Connect.' }));
    return;
  }
  related.forEach(({ box, connection }) => {
    list.appendChild(el('li', {}, [
      el('button', {
        class: 'related-link', text: box.title || 'Untitled box',
        onclick: () => openBoxEditor(box.id),
      }),
      el('span', { class: 'hint', text: connection.type === 'belongs-to' ? 'belongs to' : 'related' }),
      el('button', { class: 'remove-x', title: 'Unlink', text: '\u2715', onclick: () => { store.deleteConnection(connection.id); renderRelated(); } }),
    ]));
  });
  list.appendChild(el('li', { class: 'hint', text: `Last updated ${formatDateTime(store.getBox(currentBoxId).updatedAt)}` }));
}
