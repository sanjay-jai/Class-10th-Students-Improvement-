import * as THREE from 'three';

export function createOpenBookPageTexture(
  side: 'left' | 'right',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm cream parchment paper
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    if (side === 'left') {
      grad.addColorStop(0, '#fdfbf7');
      grad.addColorStop(0.85, '#f8f3ea');
      grad.addColorStop(1, '#e5dccb');
    } else {
      grad.addColorStop(0, '#e5dccb');
      grad.addColorStop(0.15, '#f8f3ea');
      grad.addColorStop(1, '#fdfbf7');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle margin border
    ctx.strokeStyle = 'rgba(217, 155, 38, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 32, w - 56, h - 64);

    // Header rule
    ctx.fillStyle = '#1b3b6f';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(side === 'left' ? 'CHAPTER I • SCIENCE' : 'CHAPTER II • MATHS', 54, 82);

    ctx.strokeStyle = 'rgba(27, 59, 111, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, 98);
    ctx.lineTo(w - 54, 98);
    ctx.stroke();

    if (side === 'left') {
      // Neat atom & geometric illustration on left page
      const cx = w / 2;
      const cy = 235;
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, 96, 36, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();

      // Simulated crisp text paragraphs
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      for (let row = 0; row < 7; row++) {
        const y = 370 + row * 28;
        const lineW = row === 6 ? 210 : w - 108;
        ctx.fillRect(54, y, lineW, 8);
      }
    } else {
      // Right-angled triangle + golden ratio diagram on right page
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(120, 300);
      ctx.lineTo(360, 300);
      ctx.lineTo(120, 150);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(120, 276, 24, 24);

      ctx.fillStyle = '#1b3b6f';
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillText('a² + b² = c²', 160, 355);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      for (let row = 0; row < 6; row++) {
        const y = 398 + row * 28;
        const lineW = row === 5 ? 240 : w - 108;
        ctx.fillRect(54, y, lineW, 8);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createClassroomBoardTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich classroom chalkboard slate-emerald gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#133a33');
    bg.addColorStop(0.55, '#17453c');
    bg.addColorStop(1, '#10312c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Faint chalk dust grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1.5;
    for (let x = 64; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x, h - 30);
      ctx.stroke();
    }
    for (let y = 64; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(30, y);
      ctx.lineTo(w - 30, y);
      ctx.stroke();
    }

    // Chalk Heading
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText('EXCELLENCE IN EDUCATION', 68, 92);

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(68, 114);
    ctx.lineTo(620, 114);
    ctx.stroke();

    // Chalk Formulas & Symbols (Left half)
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('A+', 76, 200);
    ctx.font = '34px Georgia, serif';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('π = 3.14159', 200, 196);
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText('∑ f(x)  •  √x² + y²', 76, 278);

    // Chalk Geometry Triangle Diagram
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(86, 510);
    ctx.lineTo(310, 510);
    ctx.lineTo(175, 345);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '26px sans-serif';
    ctx.fillText('100% GOAL', 135, 558);

    // Chalk Rising Student Progress Chart (Right half)
    const chartX = 520;
    const chartY = 510;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(chartX, 200);
    ctx.lineTo(chartX, chartY);
    ctx.lineTo(940, chartY);
    ctx.stroke();

    const bars = [
      { h: 110, col: '#60a5fa' },
      { h: 165, col: '#34d399' },
      { h: 215, col: '#fbbf24' },
      { h: 270, col: '#f8fafc' },
    ];
    bars.forEach((b, idx) => {
      const bx = chartX + 42 + idx * 92;
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, chartY - b.h, 54, b.h);
    });

    // Chalk upward trend arrow
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(chartX + 55, 380);
    ctx.lineTo(chartX + 160, 315);
    ctx.lineTo(chartX + 255, 255);
    ctx.lineTo(chartX + 355, 185);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createGlobeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Ocean blue
    const ocean = ctx.createLinearGradient(0, 0, 0, h);
    ocean.addColorStop(0, '#60a5fa');
    ocean.addColorStop(0.5, '#2563eb');
    ocean.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, w, h);

    // Stylized emerald & sunlit-gold continents
    ctx.fillStyle = '#10b981';
    const blobs = [
      [180, 160, 95, 65],
      [250, 290, 62, 90],
      [510, 155, 130, 75],
      [540, 295, 85, 95],
      [710, 190, 140, 90],
      [810, 355, 72, 48],
    ];
    for (const [bx, by, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle longitude & latitude graticule lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += h / 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createCourtyardTileTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(27, 59, 111, 0.11)';
    ctx.lineWidth = 1.5;
    const step = size / 4;
    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProjectionBeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    grad.addColorStop(0.45, 'rgba(96, 165, 250, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, size / 2);
    grad.addColorStop(0, 'rgba(15, 35, 80, 0.3)');
    grad.addColorStop(0.55, 'rgba(15, 35, 80, 0.11)');
    grad.addColorStop(1, 'rgba(15, 35, 80, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
