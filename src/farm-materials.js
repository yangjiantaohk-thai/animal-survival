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

export function paintedTimber() {
  return paint(512, 128, 13272, (ctx, rnd) => {
    const base = ctx.createLinearGradient(0, 0, 0, 128);
    base.addColorStop(0, '#8d5b3d');
    base.addColorStop(0.25, '#b68053');
    base.addColorStop(0.53, '#c59865');
    base.addColorStop(1, '#965b38');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 128);

    for (let i = 0; i < 280; i++) {
      const x = rnd() * 512;
      const y = rnd() * 128;
      const length = 12 + rnd() ** 1.2 * 157;
      const warp = (rnd() - 0.5) * 15;
      ctx.strokeStyle = i % 3 ? 'rgba(85,47,31,0.22)' : 'rgba(255,213,151,0.37)';
      ctx.lineWidth = 0.5 + rnd() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + length * 0.25, y + warp, x + length * 0.7, y - warp * 0.6, x + length, y + warp * 0.35);
      ctx.stroke();
    }
    for (const [x, y] of [[123, 36], [340, 87]]) {
      ctx.lineWidth = 1.2;
      for (let ring = 1; ring < 6; ring++) {
        ctx.strokeStyle = ring % 2 ? 'rgba(84,46,28,0.54)' : 'rgba(241,190,129,0.52)';
        ctx.beginPath();
        ctx.ellipse(x, y, 5.4 * ring, 1.65 * ring, -0.045, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
}

export function paintedStraw(end) {
  const height = end ? 256 : 128;
  return paint(256, height, end ? 45009 : 5102, (ctx, rnd) => {
    ctx.fillStyle = '#c99b44';
    ctx.fillRect(0, 0, 256, height);
    const straw = ['#bd8433', '#d5a645', '#e2ba5b', '#efd080', '#f4db93', '#af7832'];
    ctx.lineCap = 'round';

    if (end) {
      const gradient = ctx.createRadialGradient(128, 127, 5, 128, 128, 127);
      gradient.addColorStop(0, '#a8743b');
      gradient.addColorStop(0.35, '#dcac51');
      gradient.addColorStop(0.90, '#e8c370');
      gradient.addColorStop(1, '#bd8839');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    }
    for (let i = 0; i < 2500; i++) {
      let x, y, direction;
      if (end) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 130;
        x = 128 + Math.cos(a) * r;
        y = 128 + Math.sin(a) * r;
        direction = a + Math.PI / 2 + (rnd() - 0.5) * 0.9;
      } else {
        x = rnd() * 256;
        y = rnd() * height;
        direction = (rnd() - 0.5) * 1.15;
      }
      const length = 2 + rnd() ** 1.7 * 14;
      ctx.strokeStyle = straw[i % straw.length];
      ctx.lineWidth = 0.38 + rnd() * 1.11;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(direction) * length, y + Math.sin(direction) * length);
      ctx.stroke();
    }

    if (end) {
      // The darker coil under the individual straw fibres reads from riding distance.
      for (const [width, color, phase] of [[1.9, 'rgba(131,84,28,0.60)', 0], [1.4, 'rgba(255,221,130,0.68)', 0.23]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < 420; i++) {
          const a = i / 420 * Math.PI * 19;
          const r = 4 + i / 420 * 119 + 1.7 * Math.sin(a * 2.4);
          ctx.lineTo(128 + r * Math.cos(a + phase), 128 + r * Math.sin(a + phase));
        }
        ctx.stroke();
      }
    }
  });
}
