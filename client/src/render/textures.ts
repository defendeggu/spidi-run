import * as THREE from 'three';
import type { BoxLook } from '@spidi/shared';

/**
 * Procedural "prototype" textures for the grey level: a 1 m grid with a fine 25 cm grid inside, like
 * the Kenney Prototype Kit. Used while that kit is not in the repo (concept chapter 9: fallback).
 */
const COLORS: Record<BoxLook, [string, string]> = {
  floor: ['#9aa3ad', '#7c858f'],
  wall: ['#c9a27a', '#a8835e'],
  step: ['#8fb3d9', '#6f93b9'],
  ramp: ['#9fd08a', '#7fb06a'],
  accent: ['#f2c14e', '#d19f2c'],
  platform: ['#f07f4f', '#cf5f30'],
};

const cache = new Map<BoxLook, THREE.Texture>();

export function gridTexture(look: BoxLook): THREE.Texture {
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
