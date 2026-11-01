import * as THREE from 'three';
import type { BlockLook } from '@spidi/shared';

type GreyLook = 'floor' | 'wall' | 'step' | 'ramp' | 'accent' | 'platform';

/**
 * Procedural "prototype" textures for the grey level: a 1 m grid with a fine 25 cm grid inside, like
 * the Kenney Prototype Kit. Used while that kit is not in the repo (concept chapter 9: fallback).
 */
const COLORS: Record<GreyLook, [string, string]> = {
  floor: ['#9aa3ad', '#7c858f'],
  wall: ['#c9a27a', '#a8835e'],
  step: ['#8fb3d9', '#6f93b9'],
  ramp: ['#9fd08a', '#7fb06a'],
  accent: ['#f2c14e', '#d19f2c'],
  platform: ['#f07f4f', '#cf5f30'],
};

const cache = new Map<string, THREE.Texture>();

const isGrey = (look: BlockLook): look is GreyLook => Object.hasOwn(COLORS, look);

/** Texture of a block face: 1 texture tile = 1 m. Grey looks get the grid, meadow looks are drawn. */
export function blockTexture(look: BlockLook, face: 'top' | 'side' = 'top'): THREE.Texture {
  if (isGrey(look)) return gridTexture(look);
  const key = `${look}:${face}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  // deterministic noise: the same look always gets the same texture
  let seed = [...key].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const speckle = (colors: string[], n: number, px = 4, y0 = 0, y1 = size) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      g.fillRect(Math.floor((rnd() * size) / px) * px, y0 + Math.floor((rnd() * (y1 - y0)) / px) * px, px, px);
    }
  };
  const fill = (col: string) => {
    g.fillStyle = col;
    g.fillRect(0, 0, size, size);
  };
  const dirt = () => {
    fill('#9a6a3f');
    speckle(['#875a33', '#a97a4c', '#7b5030', '#b38556'], 90);
  };
  if (look === 'grass' && face === 'top') {
    fill('#6cc24a');
    speckle(['#5fb33f', '#7bd156', '#58a83a', '#86da62'], 120);
  } else if (look === 'grass' || look === 'dirt') {
    dirt();
    if (look === 'grass') {
      // a wavy band of grass along the top edge of the side
      g.fillStyle = '#6cc24a';
      for (let x = 0; x < size; x += 4) g.fillRect(x, 0, 4, 14 + Math.floor(rnd() * 3) * 4);
      speckle(['#5fb33f', '#7bd156'], 20, 4, 0, 12);
    }
  } else if (look === 'stone') {
    fill('#a3a8b0');
    speckle(['#959aa3', '#b0b5bc', '#8c9199'], 80);
    g.fillStyle = '#7d828a';
    g.fillRect(0, 31, size, 2);
    g.fillRect(31, 0, 2, 32);
    g.fillRect(0, 0, 2, size);
    g.fillRect(0, 62, size, 2);
  } else if (look === 'wood') {
    fill('#c08a52');
    for (let y = 0; y < size; y += 16) {
      g.fillStyle = '#8e5f33';
      g.fillRect(0, y, size, 2);
      speckle(['#b07c48', '#cb9762'], 14, 4, y + 2, y + 16);
    }
  } else if (look === 'bark') {
    if (face === 'top') {
      fill('#d9b47a');
      g.strokeStyle = '#b48a55';
      g.lineWidth = 3;
      for (let r = 8; r < 32; r += 8) {
        g.beginPath();
        g.arc(32, 32, r, 0, Math.PI * 2);
        g.stroke();
      }
    } else {
      fill('#7a5232');
      for (let x = 0; x < size; x += 8) {
        g.fillStyle = rnd() < 0.5 ? '#6a4529' : '#8a6040';
        g.fillRect(x, 0, 4, size);
      }
    }
  } else if (look === 'cloud') {
    fill('#f6fbff');
    speckle(['#e6f1fb', '#ffffff', '#dceaf7'], 40, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function gridTexture(look: GreyLook): THREE.Texture {
  const hit = cache.get(look);
  if (hit) return hit;
  const [base, line] = COLORS[look];
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = line;
  g.globalAlpha = 0.35;
  g.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const p = (i * size) / 4 + 0.5;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, size);
    g.moveTo(0, p);
    g.lineTo(size, p);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.lineWidth = 4;
  g.strokeRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(look, tex);
  return tex;
}

/** Soft round shadow for the blob under Spidi. */
export function blobTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** A sign board with text (wrapped). */
export function signTexture(text: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6b4a2e';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#f3e2c4';
  g.fillRect(12, 12, 488, 232);
  g.fillStyle = '#2a1a0a';
  g.font = 'bold 34px Verdana, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > 460 && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  lines.push(line);
  const h = 42;
  lines.forEach((l, i) => g.fillText(l, 256, 128 + (i - (lines.length - 1) / 2) * h));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
