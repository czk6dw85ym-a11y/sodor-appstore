import * as THREE from 'three';
import type { ThomasExpression } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TextureLibrary {
  grass: THREE.CanvasTexture;
  ballast: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  roofSlate: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  coal: THREE.CanvasTexture;
  thomasSideTank: THREE.CanvasTexture;
  thomasCabSide: THREE.CanvasTexture;
  annieSide: THREE.CanvasTexture;
  clarabelSide: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  stationSigns: Record<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const aniso = Math.min(maxAnisotropy, 8);
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Lush 2009 painted meadow grass
  const grass = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(101);
      ctx.fillStyle = '#5ab040';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 6 + rand() * 18;
        ctx.fillStyle =
          rand() > 0.5
            ? `rgba(116, 198, 72, ${0.14 + rand() * 0.12})`
            : `rgba(60, 134, 42, ${0.14 + rand() * 0.12})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle painted grass blades
      for (let i = 0; i < 900; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        ctx.strokeStyle = rand() > 0.45 ? 'rgba(138, 212, 82, 0.35)' : 'rgba(48, 114, 34, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 4, y - 5 - rand() * 6);
        ctx.stroke();
      }
      return configureTexture(c, aniso, 28, 28);
    })()
  );

  // 2. Gravel ballast bed
  const ballast = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(202);
      ctx.fillStyle = '#92887b';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2400; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const w = 2 + rand() * 5;
        const h = 2 + rand() * 4;
        const shade = Math.floor(110 + rand() * 80);
        const warm = Math.floor(rand() * 14);
        ctx.fillStyle = `rgb(${shade + warm},${shade + warm * 0.5},${shade - 6})`;
        ctx.fillRect(x, y, w, h);
      }
      return configureTexture(c, aniso, 1, 90);
    })()
  );

  // 3. Weathered oak wood grain
  const wood = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 128);
      const rand = mulberry32(303);
      ctx.fillStyle = '#6c492d';
      ctx.fillRect(0, 0, 256, 128);
      for (let y = 0; y < 128; y += 3) {
        const v = Math.floor(rand() * 24 - 12);
        ctx.fillStyle = `rgb(${102 + v}, ${68 + Math.floor(v * 0.7)}, ${42 + Math.floor(v * 0.5)})`;
        ctx.fillRect(0, y, 256, 3);
      }
      for (let i = 0; i < 26; i++) {
        ctx.strokeStyle = 'rgba(42, 24, 12, 0.35)';
        ctx.lineWidth = 1;
        const y = rand() * 128;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(80, y + (rand() - 0.5) * 10, 170, y + (rand() - 0.5) * 10, 256, y);
        ctx.stroke();
      }
      return configureTexture(c, aniso, 1, 1);
    })()
  );

  // 4. Warm Sodor red brick (Tidmouth, Knapford, cottages)
  const brick = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(404);
      ctx.fillStyle = '#c8bca6'; // warm mortar
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const cols = 4;
      const bh = 256 / rows;
      const bw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * bw + offset;
          const y = r * bh;
          const tone = Math.floor(rand() * 26 - 13);
          ctx.fillStyle = `rgb(${168 + tone}, ${72 + Math.floor(tone * 0.6)}, ${56 + Math.floor(tone * 0.5)})`;
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          ctx.fillStyle = 'rgba(255,220,190,0.08)';
          ctx.fillRect(x + 2, y + 2, bw - 4, 4);
        }
      }
      return configureTexture(c, aniso, 3, 2);
    })()
  );

  // 5. Viaduct / Wellsworth dressed limestone
  const stone = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(505);
      ctx.fillStyle = '#7e776a';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 6;
      const cols = 4;
      const bh = 256 / rows;
      const bw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * bw + offset;
          const y = r * bh;
          const v = Math.floor(rand() * 28 - 14);
          ctx.fillStyle = `rgb(${166 + v}, ${158 + v}, ${142 + v})`;
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        }
      }
      return configureTexture(c, aniso, 4, 2);
    })()
  );

  // 6. Cream cottage stucco plaster
  const plaster = track(
    (() => {
      const [c, ctx] = makeCanvas(128, 128);
      const rand = mulberry32(606);
      ctx.fillStyle = '#efe5ca';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 400; i++) {
        const v = Math.floor(rand() * 14 - 7);
        ctx.fillStyle = `rgba(${225 + v},${212 + v},${184 + v},0.35)`;
        ctx.fillRect(rand() * 128, rand() * 128, 6, 6);
      }
      return configureTexture(c, aniso, 2, 2);
    })()
  );

  // 7. Blue-grey slate roof
  const roofSlate = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(707);
      ctx.fillStyle = '#3c4c5c';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 10;
      const cols = 8;
      const rh = 256 / rows;
      const cw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const v = Math.floor(rand() * 22 - 11);
          ctx.fillStyle = `rgb(${68 + v},${84 + v},${102 + v})`;
          ctx.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
        }
      }
      return configureTexture(c, aniso, 3, 2);
    })()
  );

  // 8. Terracotta cottage roof tile
  const roofTile = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(808);
      ctx.fillStyle = '#99422b';
      ctx.fillRect(0, 0, 256, 256);
      const rows = 8;
      const cols = 8;
      const rh = 256 / rows;
      const cw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const v = Math.floor(rand() * 20 - 10);
          ctx.fillStyle = `rgb(${182 + v},${82 + Math.floor(v * 0.6)},${54 + Math.floor(v * 0.5)})`;
          ctx.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
        }
      }
      return configureTexture(c, aniso, 2, 2);
    })()
  );

  // 9. Sparkling 2009 CGI blue water
  const water = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      const rand = mulberry32(909);
      ctx.fillStyle = '#2d8cd8';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 160; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const w = 16 + rand() * 34;
        ctx.strokeStyle =
          rand() > 0.35 ? 'rgba(180, 232, 255, 0.32)' : 'rgba(22, 92, 162, 0.35)';
        ctx.lineWidth = 2 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w * 0.5, y - 4, x + w, y);
        ctx.stroke();
      }
      return configureTexture(c, aniso, 6, 6);
    })()
  );

  // 10. Coal texture
  const coal = track(
    (() => {
      const [c, ctx] = makeCanvas(128, 128);
      const rand = mulberry32(111);
      ctx.fillStyle = '#1b1d22';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 240; i++) {
        const s = 18 + Math.floor(rand() * 44);
        ctx.fillStyle = `rgb(${s},${s + 2},${s + 6})`;
        ctx.fillRect(rand() * 128, rand() * 128, 6 + rand() * 8, 5 + rand() * 7);
      }
      return configureTexture(c, aniso, 2, 2);
    })()
  );

  // 11. Thomas side tank livery: Bright NWR Blue + scarlet lining + bold yellow "1"
  const thomasSideTank = track(
    (() => {
      const [c, ctx] = makeCanvas(512, 256);
      // Bright classic blue
      ctx.fillStyle = '#167be5';
      ctx.fillRect(0, 0, 512, 256);

      // Subtle painted panel shading (2009 CGI look)
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, 'rgba(255,255,255,0.12)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(8,36,84,0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      // Red outer border lining
      ctx.strokeStyle = '#d92624';
      ctx.lineWidth = 14;
      ctx.strokeRect(20, 20, 472, 216);

      // Subtle inner black hairline
      ctx.strokeStyle = '#182230';
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, 452, 196);

      // Bold iconic yellow "1" with red outline
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 172px "Fredoka", "Arial Black", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 18;
      ctx.strokeStyle = '#c81d1c';
      ctx.strokeText('1', 256, 134);
      ctx.fillStyle = '#ffd529';
      ctx.fillText('1', 256, 134);
      ctx.restore();

      return configureTexture(c, aniso, 1, 1, false);
    })()
  );

  // 12. Thomas cab side (blue with red lining & brass oval window border)
  const thomasCabSide = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      ctx.fillStyle = '#167be5';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#d92624';
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, 228, 228);
      // Small lower panel line
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fillRect(24, 146, 208, 6);
      // Brass handrail glint
      ctx.fillStyle = '#e5bc48';
      ctx.fillRect(20, 118, 12, 74);
      return configureTexture(c, aniso, 1, 1, false);
    })()
  );

  // 13. Coach sides (Annie & Clarabel)
  const makeCoachSide = (label: string) => {
    const [c, ctx] = makeCanvas(512, 256);
    // Classic warm orange-ochre lower body
    ctx.fillStyle = '#d88228';
    ctx.fillRect(0, 0, 512, 256);
    // Subtle vertical wooden planking
    for (let x = 0; x < 512; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(90, 42, 8, 0.14)' : 'rgba(255, 226, 175, 0.08)';
      ctx.fillRect(x, 124, 2, 132);
    }
    // Cream upper band
    ctx.fillStyle = '#f2e4bd';
    ctx.fillRect(0, 22, 512, 100);
    // Gold/maroon trim line
    ctx.fillStyle = '#8b2f1c';
    ctx.fillRect(0, 120, 512, 8);
    ctx.fillRect(0, 16, 512, 8);
    ctx.fillRect(0, 238, 512, 10);

    // 4 coach windows with sky reflection
    for (let i = 0; i < 4; i++) {
      const wx = 34 + i * 116;
      ctx.fillStyle = '#6c3e1c';
      ctx.fillRect(wx - 4, 34, 96, 76);
      const wg = ctx.createLinearGradient(wx, 38, wx + 88, 106);
      wg.addColorStop(0, '#a8dbf7');
      wg.addColorStop(0.55, '#598ec0');
      wg.addColorStop(1, '#31547c');
      ctx.fillStyle = wg;
      ctx.fillRect(wx, 38, 88, 68);
      // diagonal specular gleam
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(wx + 12, 38);
      ctx.lineTo(wx + 34, 38);
      ctx.lineTo(wx + 10, 106);
      ctx.lineTo(wx, 106);
      ctx.closePath();
      ctx.fill();
    }

    // Nameplate
    ctx.fillStyle = '#6b2218';
    ctx.fillRect(156, 152, 200, 44);
    ctx.strokeStyle = '#f0c85c';
    ctx.lineWidth = 4;
    ctx.strokeRect(156, 152, 200, 44);
    ctx.fillStyle = '#ffe28a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px "Fredoka", sans-serif';
    ctx.fillText(label, 256, 175);

    return configureTexture(c, aniso, 1, 1, false);
  };

  const annieSide = track(makeCoachSide('ANNIE'));
  const clarabelSide = track(makeCoachSide('CLARABEL'));

  // 14. Station clock face
  const clockFace = track(
    (() => {
      const [c, ctx] = makeCanvas(256, 256);
      ctx.fillStyle = '#fcf6e3';
      ctx.beginPath();
      ctx.arc(128, 128, 122, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 10;
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = i % 3 === 0 ? 8 : 4;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
        ctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
        ctx.stroke();
      }
      // Hands at classic sunny morning 9:10
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(74, 122);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(186, 94);
      ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(128, 128, 9, 0, Math.PI * 2);
      ctx.fill();
      return configureTexture(c, aniso, 1, 1, false);
    })()
  );

  // 15. Station nameboards
  const stationNames = ['KNAPFORD', 'WELLSWORTH', 'MARON', 'ELSBRIDGE', 'TIDMOUTH'];
  const stationSigns: Record<string, THREE.CanvasTexture> = {};
  for (const name of stationNames) {
    const [c, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = '#13447e';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f8ebc2';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.fillStyle = '#fff9e6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 58px "Fredoka", sans-serif';
    ctx.fillText(name, 256, 66);
    stationSigns[name] = track(configureTexture(c, aniso, 1, 1, false));
  }

  return {
    grass,
    ballast,
    wood,
    brick,
    stone,
    plaster,
    roofSlate,
    roofTile,
    water,
    coal,
    thomasSideTank,
    thomasCabSide,
    annieSide,
    clarabelSide,
    clockFace,
    stationSigns,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}

/**
 * Draws Thomas's charming 2009-era CGI face onto a canvas texture.
 * Calling this only on expression change keeps per-frame cost near zero.
 */
export function drawThomasFace(
  ctx: CanvasRenderingContext2D,
  expression: ThomasExpression,
  eyeOffsetX = 0,
  eyeOffsetY = 0
): void {
  const s = 256;
  ctx.clearRect(0, 0, s, s);

  // Base soft pale warm-grey CGI face tone with gentle spherical shading
  const bg = ctx.createRadialGradient(128, 108, 20, 128, 128, 130);
  bg.addColorStop(0, '#dfe3e8');
  bg.addColorStop(0.7, '#c7ccd2');
  bg.addColorStop(1, '#9ca3ad');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Subtle rosy cheeks (2009 friendly charm)
  const cheekAlpha = expression === 'happy' || expression === 'excited' || expression === 'whistle' ? 0.42 : 0.24;
  ctx.fillStyle = `rgba(235, 130, 128, ${cheekAlpha})`;
  ctx.beginPath();
  ctx.ellipse(66, 152, 26, 17, 0, 0, Math.PI * 2);
  ctx.ellipse(190, 152, 26, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle nose bridge shadow (real 3D nose sits on top too)
  ctx.fillStyle = 'rgba(110, 118, 128, 0.26)';
  ctx.beginPath();
  ctx.ellipse(128, 146, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = '#3b424d';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  const browLift =
    expression === 'surprised' || expression === 'whistle'
      ? -10
      : expression === 'excited' || expression === 'happy'
        ? -6
        : expression === 'brake'
          ? 6
          : 0;

  ctx.beginPath();
  if (expression === 'brake') {
    ctx.moveTo(64, 68 + browLift);
    ctx.quadraticCurveTo(88, 60 + browLift, 110, 74 + browLift);
    ctx.moveTo(192, 68 + browLift);
    ctx.quadraticCurveTo(168, 60 + browLift, 146, 74 + browLift);
  } else {
    ctx.moveTo(64, 72 + browLift);
    ctx.quadraticCurveTo(88, 54 + browLift, 112, 68 + browLift);
    ctx.moveTo(144, 68 + browLift);
    ctx.quadraticCurveTo(168, 54 + browLift, 192, 72 + browLift);
  }
  ctx.stroke();

  // Eyes
  const drawEye = (cx: number, cy: number) => {
    if (expression === 'blink') {
      ctx.strokeStyle = '#333942';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 4);
      ctx.quadraticCurveTo(cx, cy + 14, cx + 20, cy + 4);
      ctx.stroke();
      return;
    }

    if (expression === 'happy') {
      // Joyful squinting-smiling eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#434c59';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 22, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1d222b';
      const px = cx + eyeOffsetX * 6;
      const py = cy + eyeOffsetY * 4;
      ctx.beginPath();
      ctx.arc(px, py, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px - 3.5, py - 4, 3.8, 0, Math.PI * 2);
      ctx.fill();
      // Happy cheek push on lower lid
      ctx.fillStyle = '#c7ccd2';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#535d6b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 13);
      ctx.quadraticCurveTo(cx, cy + 7, cx + 20, cy + 13);
      ctx.stroke();
      return;
    }

    // Standard open bright eyes
    const ry = expression === 'surprised' ? 28 : expression === 'whistle' ? 26 : 24;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#434c59';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupil
    const pr = expression === 'surprised' ? 8.5 : 11;
    const px = cx + eyeOffsetX * 7;
    const py = cy + eyeOffsetY * 5;
    ctx.fillStyle = '#1b2029';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    // Glossy 2009 CGI eye catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px - 3.8, py - 4.2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px + 3, py + 3, 1.8, 0, Math.PI * 2);
    ctx.fill();
  };

  drawEye(88, 108);
  drawEye(168, 108);

  // Subtle smile creases
  ctx.strokeStyle = 'rgba(84, 92, 104, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(76, 168, 12, Math.PI * 0.7, Math.PI * 1.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(180, 168, 12, Math.PI * -0.15, Math.PI * 0.3);
  ctx.stroke();

  // Mouth
  if (expression === 'whistle') {
    // Joyful "O / peep-peep" whistle mouth
    ctx.fillStyle = '#6b2525';
    ctx.strokeStyle = '#3a414c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(128, 184, 18, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c45b5b';
    ctx.beginPath();
    ctx.ellipse(128, 195, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'excited' || expression === 'happy') {
    // Big cheerful open smile
    ctx.fillStyle = '#6e2424';
    ctx.strokeStyle = '#3b424d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(86, 174);
    ctx.quadraticCurveTo(128, 170, 170, 174);
    ctx.quadraticCurveTo(164, 212, 128, 212);
    ctx.quadraticCurveTo(92, 212, 86, 174);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright teeth arc
    ctx.fillStyle = '#fafaf8';
    ctx.fillRect(96, 174, 64, 12);
    ctx.fillStyle = '#d16b6b';
    ctx.beginPath();
    ctx.ellipse(128, 202, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'surprised') {
    ctx.fillStyle = '#6b2525';
    ctx.strokeStyle = '#3b424d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(128, 186, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'brake') {
    // Determined grimace / pursed lips
    ctx.strokeStyle = '#3b424d';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(96, 184);
    ctx.quadraticCurveTo(128, 174, 160, 184);
    ctx.stroke();
  } else {
    // Classic warm friendly Thomas smile
    ctx.strokeStyle = '#3a414c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(86, 176);
    ctx.quadraticCurveTo(128, 206, 170, 176);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(106, 198);
    ctx.quadraticCurveTo(128, 206, 150, 198);
    ctx.stroke();
  }
}
