import * as THREE from 'three';
import { mulberry32 } from './utils.js';

// All textures are drawn with the Canvas API, so no image files are needed.

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

// Weathered vertical wooden planks (greyscale-ish, tinted by the material color).
export function createPlankTexture() {
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(11);
  const planks = 8;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const v = 150 + Math.floor(rng() * 70);
    ctx.fillStyle = `rgb(${v},${v - 8},${v - 20})`;
    ctx.fillRect(i * pw, 0, pw, size);
    // grain
    for (let g = 0; g < 14; g++) {
      const gv = v - 30 - Math.floor(rng() * 30);
      ctx.fillStyle = `rgba(${gv},${gv - 8},${gv - 18},0.5)`;
      ctx.fillRect(i * pw + rng() * pw, rng() * size, 1, 6 + rng() * 30);
    }
    // gap between planks
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(i * pw, 0, 2, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

// A pale moon with dark "seas" and craters.
export function createMoonTexture() {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(99);
  ctx.fillStyle = '#e6e8d8';
  ctx.fillRect(0, 0, size, size);

  const blob = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // large dark seas
  for (let i = 0; i < 14; i++) blob(rng() * size, 50 + rng() * 150, 20 + rng() * 40, 'rgba(110,120,135,0.45)');
  // craters
  for (let i = 0; i < 60; i++) {
    const x = rng() * size, y = rng() * size, r = 2 + rng() * 9;
    ctx.fillStyle = 'rgba(90,95,105,0.35)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,245,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x - 0.5, y - 0.5, r, 0, Math.PI * 2); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft round glow used around the moon.
export function createGlowTexture() {
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(190,210,255,0.55)');
  g.addColorStop(0.35, 'rgba(120,150,220,0.2)');
  g.addColorStop(1, 'rgba(60,90,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
