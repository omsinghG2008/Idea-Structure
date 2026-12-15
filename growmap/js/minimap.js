// minimap.js
// A tiny top-down view of the whole 6000x4000 canvas, so the user
// can see where their boxes are when zoomed in, and jump around a
// large project quickly.

import * as store from './store.js';
import { applyCanvasTransform } from './canvas.js';

const WORLD_W = 6000;
const WORLD_H = 4000;

let canvasEl, ctx;

export function initMinimap() {
  canvasEl = document.getElementById('minimap');
  ctx = canvasEl.getContext('2d');
  canvasEl.addEventListener('click', onMinimapClick);
}

export function renderMinimap(projectId) {
  if (!ctx) return;
  const mmW = canvasEl.width;
  const mmH = canvasEl.height;
  const scaleX = mmW / WORLD_W;
  const scaleY = mmH / WORLD_H;

  ctx.clearRect(0, 0, mmW, mmH);
  ctx.fillStyle = '#DDD8C6';
  ctx.fillRect(0, 0, mmW, mmH);

  const boxes = store.getProjectBoxes(projectId);
  ctx.fillStyle = '#1C1A15';
  boxes.forEach((b) => {
    const x = b.position.x * scaleX;
    const y = b.position.y * scaleY;
    const w = Math.max(2, ((b.size && b.size.w) || 220) * scaleX);
    const h = Math.max(2, 60 * scaleY);
    ctx.fillRect(x, y, w, h);
  });

  const view = store.getCanvasView(projectId);
  const viewport = document.getElementById('workspace-viewport');
  const rect = viewport.getBoundingClientRect();
  const vx = (-view.pan.x / view.zoom) * scaleX;
  const vy = (-view.pan.y / view.zoom) * scaleY;
  const vw = (rect.width / view.zoom) * scaleX;
  const vh = (rect.height / view.zoom) * scaleY;
  ctx.strokeStyle = '#9C3323';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vx, vy, vw, vh);
}

function onMinimapClick(e) {
  const project = store.getActiveProject();
  if (!project) return;
  const mmRect = canvasEl.getBoundingClientRect();
  const clickX = e.clientX - mmRect.left;
  const clickY = e.clientY - mmRect.top;
  const scaleX = canvasEl.width / WORLD_W;
  const scaleY = canvasEl.height / WORLD_H;
  const worldX = clickX / scaleX;
  const worldY = clickY / scaleY;

  const viewport = document.getElementById('workspace-viewport');
  const rect = viewport.getBoundingClientRect();
  const view = store.getCanvasView(project.id);
  view.pan.x = rect.width / 2 - worldX * view.zoom;
  view.pan.y = rect.height / 2 - worldY * view.zoom;
  store.setCanvasView(project.id, view);
  applyCanvasTransform();
  renderMinimap(project.id);
}
