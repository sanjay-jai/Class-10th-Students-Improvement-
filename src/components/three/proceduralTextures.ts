import * as THREE from 'three';

export function createCompassDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    ctx.clearRect(0, 0, size, size);

    // Subtle concentric blueprint rings
    ctx.strokeStyle = 'rgba(27, 59, 111, 0.22)';
    ctx.lineWidth = 3;
    for (const r of [190, 290, 390, 460]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Precision degree tick marks around outer perimeter
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const isMedium = deg % 15 === 0;
      const rInner = isMajor ? 426 : isMedium ? 438 : 448;
      const rOuter = 460;

      ctx.strokeStyle = isMajor
        ? 'rgba(27, 59, 111, 0.55)'
        : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = isMajor ? 3.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
      ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
      ctx.stroke();
    }

    // 5 radial sector axes matching the 5 subject pillars
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * 190, cy + Math.sin(angle) * 190);
      ctx.lineTo(cx + Math.cos(angle) * 420, cy + Math.sin(angle) * 420);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, size / 2);
    grad.addColorStop(0, 'rgba(15, 35, 68, 0.32)');
    grad.addColorStop(0.55, 'rgba(15, 35, 68, 0.12)');
    grad.addColorStop(1, 'rgba(15, 35, 68, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
