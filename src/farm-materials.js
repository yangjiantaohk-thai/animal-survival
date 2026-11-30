import * as THREE from 'three';
import { mulberry32 } from './noise.js';

function paint(width, height, seed, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), mulberry32(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function brush(ctx, rnd, width, height, count, warm, pale) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * width;
    const y = rnd() * height;
    const radius = 1.4 + rnd() ** 1.6 * 19;
    ctx.fillStyle = rnd() < 0.57 ? pale : warm;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * (0.22 + rnd() * 0.31), (rnd() - 0.5) * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function paintedPlaster(tower) {
  return paint(512, 256, tower ? 139752 : 5401, (ctx, rnd) => {
    const ground = ctx.createLinearGradient(10, 0, 36, 215);
    ground.addColorStop(0, '#fff3d8');
    ground.addColorStop(0.60, '#f0d2a6');
    ground.addColorStop(1, '#c9a77d');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, 512, 256);

    // Expose pieces of the stone footing beneath the plaster.
    const mortarY = tower ? 213 : 199;
    const stonePalette = ['#c0a088', '#d7b99b', '#bd997d', '#e3c3a0', '#ab8b78', '#c9aa91'];
    ctx.fillStyle = '#a98c74';
    ctx.fillRect(0, mortarY + 12, 512, 256 - mortarY);
    for (let row = 0; row < 5; row++) {
      const y = mortarY + row * 14;
      for (let col = -1; col <= 12; col++) {
        if (row === 0 && rnd() > 0.48) continue;
        const x = col * 45 + (row % 2 ? 22 : 0) + (rnd() - 0.5) * 4;
        const w = 39 + rnd() * 6;
        const h = 11 + rnd() * 2;
        ctx.fillStyle = stonePalette[Math.floor(rnd() * stonePalette.length)];
        const top = y + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(x + 2, top);
        ctx.lineTo(x + w - 3, top);
        ctx.lineTo(x + w, top + 2);
        ctx.lineTo(x + w - 1, top + h - 2);
        ctx.lineTo(x + w - 4, top + h);
        ctx.lineTo(x + 3, top + h);
        ctx.lineTo(x, top + h - 2);
        ctx.lineTo(x + 1, top + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,229,185,0.33)';
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 1.5);
        ctx.lineTo(x + w - 3, y + 1.1);
        ctx.stroke();
      }
    }

    brush(ctx, rnd, 512, 256, 1860, 'rgba(156,97,52,0.10)', 'rgba(255,246,218,0.19)');
  });
}

export function paintedSail() {
  return paint(256, 512, 1243, (ctx, rnd) => {
    const linen = ctx.createLinearGradient(0, 0, 256, 0);
    linen.addColorStop(0, '#a7865d');
    linen.addColorStop(0.10, '#d7be92');
    linen.addColorStop(0.30, '#f1dfb3');
    linen.addColorStop(0.72, '#fff0cd');
    linen.addColorStop(0.90, '#f0d7a8');
    linen.addColorStop(1, '#caa777');
    ctx.fillStyle = linen;
    ctx.fillRect(0, 0, 256, 512);
    brush(ctx, rnd, 256, 512, 1800, 'rgba(122,87,55,0.14)', 'rgba(255,254,234,0.23)');

    ctx.lineWidth = 1.1;
    for (let i = 0; i < 64; i++) {
      const y = (i + 0.5) * 8;
      ctx.strokeStyle = i % 2 ? 'rgba(255,252,219,0.30)' : 'rgba(115,78,36,0.12)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(115, y + 4, 256, y - 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(110,72,31,0.37)';
    ctx.lineWidth = 3.0;
    ctx.strokeRect(8, 8, 240, 496);
    ctx.beginPath();
    const seams = [120, 253, 388];
    for (const y of seams) {
      ctx.moveTo(10, y);
      ctx.quadraticCurveTo(115, y + 9, 247, y);
    }
    ctx.stroke();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(255,250,215,0.88)';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 232, 488);
    ctx.beginPath();
    for (const y of seams) {
      ctx.moveTo(12, y + 4);
      ctx.quadraticCurveTo(115, y + 13, 244, y + 4);
    }
    ctx.stroke();
  });
}

export function paintedClay() {
  return paint(128, 128, 7413, (ctx, rnd) => {
    const clay = ctx.createLinearGradient(0, 0, 0, 128);
    clay.addColorStop(0, '#a16a50');
    clay.addColorStop(0.14, '#e7b591');
    clay.addColorStop(0.42, '#fae3c2');
    clay.addColorStop(0.65, '#edc8a8');
    clay.addColorStop(1, '#baa189');
    ctx.fillStyle = clay;
    ctx.fillRect(0, 0, 128, 128);
    brush(ctx, rnd, 128, 128, 285, 'rgba(125,78,59,0.18)', 'rgba(255,242,207,0.27)');
  });
}
