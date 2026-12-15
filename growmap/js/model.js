// model.js
// Defines the shape of everything the app stores, and factory
// functions to create new instances. No rendering or storage
// logic lives here — just data.

import { uid } from './utils.js';

export const PROJECT_COLORS = ['proj-red', 'proj-blue', 'proj-green', 'proj-gold', 'proj-plum', 'proj-teal'];

export const BOX_TYPES = ['note', 'task', 'resource', 'media', 'file', 'generic'];
export const BOX_STATUSES = ['idea', 'active', 'done', 'archived'];
export const GRADES = ['C', 'B', 'A', 'Special'];
export const CONNECTION_TYPES = ['related', 'belongs-to'];

export function createProject(name, colorToken) {
  const now = Date.now();
  return {
    id: uid('proj'),
    name: name || 'Untitled project',
    color: colorToken || PROJECT_COLORS[0],
    createdAt: now,
    updatedAt: now,
  };
}

export function createBox(projectId, overrides) {
  const now = Date.now();
  const base = {
    id: uid('box'),
    projectId,
    title: 'Untitled box',
    type: 'note',
    status: 'idea',
    grade: null,     // null | 'C' | 'B' | 'A' | 'Special' — how important this box is
    starred: false,
    tags: [],
    text: '',
    checklist: [],   // [{ id, text, done }]
    links: [],       // [{ id, label, url }]
    images: [],      // [{ id, name, dataUrl }]
    files: [],       // [{ id, name, dataUrl, size }]
    position: { x: 2800, y: 1800 },
    size: { w: 220, h: 110 },
    sizeLocked: false, // true once the user has manually resized this box
    collapsed: false,
    createdAt: now,
    updatedAt: now,
  };
  return Object.assign(base, overrides || {});
}

export function createConnection(projectId, fromId, toId, type, label) {
  return {
    id: uid('conn'),
    projectId,
    fromId,
    toId,
    type: type || 'related',
    label: label || '',
    createdAt: Date.now(),
  };
}

export function createChecklistItem(text) {
  return { id: uid('chk'), text: text || '', done: false };
}

export function createLinkItem(label, url) {
  return { id: uid('lnk'), label: label || '', url: url || '' };
}

// ---- seed data, shown the very first time the app is opened ----
export function buildSeedData() {
  const projects = {};
  const boxes = {};
  const connections = {};

  function addProject(name, color) {
    const p = createProject(name, color);
    projects[p.id] = p;
    return p;
  }
  function addBox(projectId, overrides) {
    const b = createBox(projectId, overrides);
    boxes[b.id] = b;
    return b;
  }
  function addConn(projectId, a, b, type) {
    const c = createConnection(projectId, a.id, b.id, type);
    connections[c.id] = c;
    return c;
  }

  const trading = addProject('Trading', 'proj-red');
  const strategy = addBox(trading.id, {
    title: 'Strategy', type: 'note', status: 'active', starred: true, grade: 'A',
    tags: ['core'], position: { x: 2650, y: 1650 },
    text: 'Rules-based approach: trend confirmation + volatility filter before entry.',
  });
  const marketData = addBox(trading.id, {
    title: 'Market Data', type: 'resource', status: 'active',
    tags: ['data'], position: { x: 2950, y: 1600 },
    links: [createLinkItem('Daily OHLC feed', 'https://example.com/data')],
    text: 'Where price and volume data comes from.',
  });
  const risk = addBox(trading.id, {
    title: 'Risk Management', type: 'task', status: 'idea',
    tags: ['core', 'rules'], position: { x: 2650, y: 1850 },
    checklist: [createChecklistItem('Define max position size'), createChecklistItem('Set daily loss limit')],
  });
  const backtest = addBox(trading.id, {
    title: 'Backtesting', type: 'generic', status: 'idea',
    tags: ['data'], position: { x: 2950, y: 1850 },
    text: 'Historical simulation of the strategy before risking real capital.',
  });
  addConn(trading.id, strategy, marketData, 'related');
  addConn(trading.id, strategy, risk, 'related');
  addConn(trading.id, strategy, backtest, 'related');
  addConn(trading.id, backtest, marketData, 'related');

  const programming = addProject('Programming', 'proj-blue');
  const growmapIdea = addBox(programming.id, {
    title: 'GrowMap', type: 'note', status: 'active', starred: true, grade: 'Special',
    tags: ['project'], position: { x: 2750, y: 1700 },
    text: 'This app. A visual system for organising projects, ideas and notes.',
  });
  const uiNotes = addBox(programming.id, {
    title: 'UI style notes', type: 'note', status: 'active',
    tags: ['design'], position: { x: 3000, y: 1650 },
    text: 'Paper-and-ink, neo-brutalist. Hard borders, offset shadows, no blur.',
  });
  addConn(programming.id, growmapIdea, uiNotes, 'related');

  const business = addProject('Business', 'proj-gold');
  addBox(business.id, {
    title: 'GrowWithWebs', type: 'note', status: 'active', starred: true,
    tags: ['freelance'], position: { x: 2800, y: 1750 },
    text: 'Freelance web development brand for local businesses — gyms, schools, salons, clinics.',
  });

  return {
    schemaVersion: 1,
    projects,
    boxes,
    connections,
    activeProjectId: trading.id,
  };
}
