// storage.js
// Everything to do with getting data in and out of the browser:
// localStorage autosave, JSON export, JSON import.
// This file does not know about the UI or the store's pub/sub —
// it only reads/writes plain data objects.

import { buildSeedData } from './model.js';
import { debounce, showToast } from './utils.js';

const STORAGE_KEY = 'growmap_data_v1';

// Fills in any fields older/foreign data might be missing, so the
// rest of the app can always assume a box has arrays for tags,
// checklist, links, images and files rather than checking everywhere.
function normalizeData(data) {
  Object.values(data.boxes || {}).forEach((box) => {
    box.tags = Array.isArray(box.tags) ? box.tags : [];
    box.checklist = Array.isArray(box.checklist) ? box.checklist : [];
    box.links = Array.isArray(box.links) ? box.links : [];
    box.images = Array.isArray(box.images) ? box.images : [];
    box.files = Array.isArray(box.files) ? box.files : [];
    box.position = box.position || { x: 2800, y: 1800 };
    box.size = box.size || { w: 220, h: 110 };
    box.status = box.status || 'idea';
    box.type = box.type || 'note';
    box.grade = box.grade || null;
    box.sizeLocked = !!box.sizeLocked;
  });
  return data;
}

export function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSeedData();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.projects || !parsed.boxes || !parsed.connections) {
      return buildSeedData();
    }
    return normalizeData(parsed);
  } catch (err) {
    console.error('GrowMap: failed to read saved data, starting fresh.', err);
    return buildSeedData();
  }
}

function writeNow(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.error('GrowMap: failed to save.', err);
    showToast('Could not save — storage may be full. Export a backup soon.', 3500);
    return false;
  }
}

// Debounced so rapid edits (typing, dragging) don't hammer localStorage.
export const saveDataDebounced = debounce((data) => writeNow(data), 400);

export function saveDataImmediately(data) {
  return writeNow(data);
}

export function exportData(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `growmap-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Backup downloaded.');
}

export function readImportFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || !parsed.projects || !parsed.boxes || !parsed.connections) {
          reject(new Error('This file does not look like a GrowMap backup.'));
          return;
        }
        resolve(normalizeData(parsed));
      } catch (err) {
        reject(new Error('This file is not valid JSON.'));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function summarizeData(data) {
  const projectCount = Object.keys(data.projects || {}).length;
  const boxCount = Object.keys(data.boxes || {}).length;
  const connCount = Object.keys(data.connections || {}).length;
  return `${projectCount} project${projectCount === 1 ? '' : 's'}, ${boxCount} box${boxCount === 1 ? '' : 'es'}, ${connCount} connection${connCount === 1 ? '' : 's'}`;
}
