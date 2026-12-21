import * as THREE from "three";

function canvas(size: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  return { c, ctx };
}

function toTexture(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormal(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const { c, ctx } = canvas(size);
  const img = ctx.createImageData(size, size);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * size + x) * 4;
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function makeStripeMaps(base: string, stripe: string): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const { c, ctx } = canvas(size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const wave = Math.sin((u * 7 + v * 1.6) * Math.PI * 2);
      const band = wave > 0.22 ? 1 : 0;
      const sugar = (Math.sin(x * 0.7) * Math.sin(y * 0.9) + 1) * 0.04;
      height[y * size + x] = band * 0.55 + sugar;
      ctx.fillStyle = band ? stripe : base;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return {
    map: toTexture(c, true),
    normal: toTexture(heightToNormal(height, size, 2.4), false),
  };
}

export function makeSugarMaps(base: string, spark: string): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const { c, ctx } = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const height = new Float32Array(size * size);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.2 + Math.random() * 2.4;
    ctx.fillStyle = spark;
    ctx.globalAlpha = 0.35 + Math.random() * 0.45;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let oy = -3; oy <= 3; oy++) {
      for (let ox = -3; ox <= 3; ox++) {
        const d = Math.hypot(ox, oy);
        if (d > 3) continue;
        const px = (cx + ox + size) % size;
        const py = (cy + oy + size) % size;
        height[py * size + px] = Math.max(height[py * size + px] ?? 0, (1 - d / 3) * 0.8);
      }
    }
  }
  ctx.globalAlpha = 1;
  return {
    map: toTexture(c, true),
    normal: toTexture(heightToNormal(height, size, 3.2), false),
  };
}

export function makeBackdropTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#3a1848");
  g.addColorStop(0.28, "#241033");
  g.addColorStop(0.62, "#160c22");
  g.addColorStop(1, "#0c0712");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.28, 20, w * 0.5, h * 0.32, 280);
  glow.addColorStop(0, "rgba(255, 120, 170, 0.28)");
  glow.addColorStop(0.45, "rgba(140, 70, 220, 0.12)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const floor = ctx.createRadialGradient(w * 0.5, h * 0.86, 10, w * 0.5, h * 0.9, 260);
  floor.addColorStop(0, "rgba(255, 196, 90, 0.16)");
  floor.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeLabelTexture(text: string, gold: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.clearRect(0, 0, 256, 128);
  ctx.font = "700 72px WenQuanYi Micro Hei, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = gold ? "#ffe7a0" : "#f4f7ff";
  ctx.shadowColor = gold ? "rgba(255, 190, 60, 0.9)" : "rgba(160, 210, 255, 0.7)";
  ctx.shadowBlur = 18;
  ctx.fillText(text, 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
