import * as THREE from 'three';
import type { FacadeMaterial, FloorFinish } from '../types/architecture';

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

export function createFacadeTexture(
  facade: FacadeMaterial,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (facade === 'plaster') {
    ctx.fillStyle = '#E6E2DA';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle mineral grain
    for (let i = 0; i < 6500; i++) {
      const x = (i * 97) % 512;
      const y = (i * 53 + Math.floor(i / 7)) % 512;
      const bright = i % 2 === 0;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.22)' : 'rgba(120,114,104,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
    return configureTexture(canvas, 2, 2, maxAnisotropy);
  }

  const palette =
    facade === 'black-timber'
      ? { base: '#2B2E33', groove: '#181A1E', plankA: '#2E3137', plankB: '#25282D' }
      : facade === 'falu-red'
      ? { base: '#8B2E24', groove: '#5B1A13', plankA: '#943328', plankB: '#812920' }
      : { base: '#B58D62', groove: '#755636', plankA: '#BE966A', plankB: '#A98156' };

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, 512, 512);

  // Vertical Scandinavian lockpanel planks
  const plankCount = 16;
  const plankW = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const x = i * plankW;
    ctx.fillStyle = i % 2 === 0 ? palette.plankA : palette.plankB;
    ctx.fillRect(x, 0, plankW - 3, 512);
    // Subtle vertical wood grain streaks
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    for (let g = 0; g < 4; g++) {
      ctx.fillRect(x + 4 + g * 6, 0, 1.5, 512);
    }
    // Shadow gap between boards
    ctx.fillStyle = palette.groove;
    ctx.fillRect(x + plankW - 3, 0, 3, 512);
  }

  return configureTexture(canvas, 2.5, 1, maxAnisotropy);
}

export function createRoofTexture(
  roofColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = roofColor || '#2C3036';
  ctx.fillRect(0, 0, 512, 512);

  // Standing seam Scandinavian metal roof ribs
  const seamCount = 12;
  const seamW = 512 / seamCount;
  for (let i = 0; i < seamCount; i++) {
    const x = i * seamW;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + 2, 0, 3, 512);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 2, 512);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 5, 0, 2, 512);
  }
  return configureTexture(canvas, 3, 2, maxAnisotropy);
}

export function createFloorTexture(
  finish: FloorFinish,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (finish === 'tile') {
    ctx.fillStyle = '#CFD6DC';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#9EA8B3';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else if (finish === 'concrete') {
    ctx.fillStyle = '#B8BDC4';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2000; i++) {
      const x = (i * 73) % 256;
      const y = (i * 41) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,65,72,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
  } else if (finish === 'stone') {
    ctx.fillStyle = '#C9C4BA';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#A8A297';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);
  } else {
    // Oak or pine parquet planks
    const base = finish === 'pine' ? '#D6B88A' : '#C8AA82';
    const alt = finish === 'pine' ? '#CCA977' : '#BD9D73';
    const line = finish === 'pine' ? '#A48254' : '#967852';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = r % 2 === 0 ? base : alt;
      ctx.fillRect(0, r * rh, 256, rh - 1.5);
      ctx.fillStyle = line;
      ctx.fillRect(0, (r + 1) * rh - 1.5, 256, 1.5);
      const splitX = ((r * 97) % 190) + 32;
      ctx.fillRect(splitX, r * rh, 1.5, rh);
    }
  }

  return configureTexture(canvas, 2, 2, maxAnisotropy);
}

export function createDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#B79B78';
  ctx.fillRect(0, 0, 256, 256);
  const boards = 12;
  const bw = 256 / boards;
  for (let i = 0; i < boards; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#BCA17E' : '#AD906D';
    ctx.fillRect(i * bw, 0, bw - 2, 256);
    ctx.fillStyle = '#6A5640';
    ctx.fillRect((i + 1) * bw - 2, 0, 2, 256);
  }
  return configureTexture(canvas, 2, 2, maxAnisotropy);
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6F8B55';
  ctx.fillRect(0, 0, 512, 512);
  // Same lawn every time, but without rows the eye can follow
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = ['rgba(92,122,66,0.3)', 'rgba(138,164,104,0.26)', 'rgba(78,104,58,0.24)'][i % 3];
    ctx.fillRect(random() * 512, random() * 512, 1.5, 2 + random() * 3);
  }
  return configureTexture(canvas, 24, 24, maxAnisotropy);
}
