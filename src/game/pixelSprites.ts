import * as THREE from 'three';

export interface PlayerKitSpec {
  jerseyPrimary: string;
  jerseySecondary: string;
  striped: boolean;
  shorts: string;
  socks: string;
  cleats: string;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'curly' | 'fade' | 'blonde';
  number: number;
}

function makePixelTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

// Mini 3x5 pixel digits for jersey back numbers
const PIXEL_DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

function drawPixelNumber(
  ctx: CanvasRenderingContext2D,
  num: number,
  cx: number,
  cy: number,
  color: string,
  outlineColor: string,
) {
  const str = String(num);
  const totalW = str.length * 4 - 1;
  const startX = Math.round(cx - totalW / 2);

  // Subtle dark shadow behind number for readability
  ctx.fillStyle = outlineColor;
  str.split('').forEach((ch, idx) => {
    const grid = PIXEL_DIGITS[ch] || PIXEL_DIGITS['0'];
    const ox = startX + idx * 4;
    grid.forEach((row, ry) => {
      for (let rx = 0; rx < 3; rx++) {
        if (row[rx] === '1') {
          ctx.fillRect(ox + rx + 1, cy + ry + 1, 1, 1);
        }
      }
    });
  });

  ctx.fillStyle = color;
  str.split('').forEach((ch, idx) => {
    const grid = PIXEL_DIGITS[ch] || PIXEL_DIGITS['0'];
    const ox = startX + idx * 4;
    grid.forEach((row, ry) => {
      for (let rx = 0; rx < 3; rx++) {
        if (row[rx] === '1') {
          ctx.fillRect(ox + rx, cy + ry, 1, 1);
        }
      }
    });
  });
}

/**
 * Creates a 4-column x 2-row sprite sheet (each cell 32x40 px -> 128x80 canvas)
 * Row 0: Back-facing 4-frame run cycle (running away from camera toward goal)
 * Row 1: Front-facing 4-frame run cycle (facing camera / defending / GK)
 */
export function createPlayerSpriteSheet(kit: PlayerKitSpec): THREE.CanvasTexture {
  const cellW = 32;
  const cellH = 40;
  const cols = 4;
  const rows = 2;

  const canvas = document.createElement('canvas');
  canvas.width = cellW * cols;
  canvas.height = cellH * rows;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const outline = '#090d16';

  const drawRectOutlined = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = outline;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  };

  for (let row = 0; row < rows; row++) {
    const isBack = row === 0;
    for (let frame = 0; frame < cols; frame++) {
      const ox = frame * cellW;
      const oy = row * cellH;

      // Bobbing & leg stride offsets per frame
      const bob = frame === 1 || frame === 3 ? -1 : 0;
      const leftLegY = frame === 0 ? 0 : frame === 1 ? -2 : frame === 2 ? 1 : 0;
      const rightLegY = frame === 0 ? 1 : frame === 1 ? 0 : frame === 2 ? -2 : 0;
      const leftArmY = frame === 0 ? -1 : frame === 2 ? 2 : 0;
      const rightArmY = frame === 0 ? 2 : frame === 2 ? -1 : 0;

      // 1. Legs + Socks + Cleats
      const drawLeg = (lx: number, offsetY: number) => {
        // Skin thigh
        drawRectOutlined(ox + lx, oy + 28 + bob + offsetY, 4, 4, kit.skin);
        // Sock
        drawRectOutlined(ox + lx, oy + 32 + bob + offsetY, 4, 4, kit.socks);
        // Cleat
        drawRectOutlined(ox + lx - (isBack ? 0 : 1), oy + 36 + bob + offsetY, 5, 2, kit.cleats);
      };

      drawLeg(10, leftLegY);
      drawLeg(18, rightLegY);

      // 2. Shorts
      drawRectOutlined(ox + 9, oy + 23 + bob, 14, 5, kit.shorts);
      // Shorts split line
      ctx.fillStyle = outline;
      ctx.fillRect(ox + 15, oy + 25 + bob, 2, 3);

      // 3. Arms + Sleeves
      const drawArm = (ax: number, offsetY: number) => {
        drawRectOutlined(ox + ax, oy + 14 + bob + offsetY, 3, 4, kit.jerseyPrimary);
        drawRectOutlined(ox + ax, oy + 18 + bob + offsetY, 3, 4, kit.skin);
      };
      drawArm(6, leftArmY);
      drawArm(23, rightArmY);

      // 4. Torso / Jersey
      drawRectOutlined(ox + 9, oy + 13 + bob, 14, 11, kit.jerseyPrimary);

      if (kit.striped) {
        ctx.fillStyle = kit.jerseySecondary;
        ctx.fillRect(ox + 11, oy + 13 + bob, 2, 11);
        ctx.fillRect(ox + 15, oy + 13 + bob, 2, 11);
        ctx.fillRect(ox + 19, oy + 13 + bob, 2, 11);
      } else {
        // Collar / shoulder trim
        ctx.fillStyle = kit.jerseySecondary;
        ctx.fillRect(ox + 12, oy + 13 + bob, 8, 2);
        ctx.fillRect(ox + 9, oy + 13 + bob, 2, 2);
        ctx.fillRect(ox + 21, oy + 13 + bob, 2, 2);
      }

      // Back jersey number when facing away (row 0)
      if (isBack) {
        drawPixelNumber(
          ctx,
          kit.number,
          ox + 16,
          oy + 16 + bob,
          '#ffffff',
          '#090d16',
        );
      } else {
        // Subtle crest dot on chest
        ctx.fillStyle = kit.jerseySecondary;
        ctx.fillRect(ox + 18, oy + 16 + bob, 2, 2);
      }

      // 5. Neck & Head (chibi expressive pixel proportions like ref 2)
      ctx.fillStyle = kit.skin;
      ctx.fillRect(ox + 14, oy + 11 + bob, 4, 2);

      drawRectOutlined(ox + 10, oy + 3 + bob, 12, 9, kit.skin);

      if (isBack) {
        // Full back-of-head hair
        ctx.fillStyle = kit.hair;
        ctx.fillRect(ox + 10, oy + 2 + bob, 12, 7);
        if (kit.hairStyle === 'curly') {
          ctx.fillRect(ox + 9, oy + 3 + bob, 14, 5);
        } else if (kit.hairStyle === 'fade') {
          ctx.fillRect(ox + 11, oy + 2 + bob, 10, 4);
        }
        // Ears
        ctx.fillStyle = kit.skin;
        ctx.fillRect(ox + 9, oy + 6 + bob, 1, 3);
        ctx.fillRect(ox + 22, oy + 6 + bob, 1, 3);
      } else {
        // Front face: hair top + pixel eyes + brow
        ctx.fillStyle = kit.hair;
        ctx.fillRect(ox + 10, oy + 2 + bob, 12, 3);
        if (kit.hairStyle === 'curly') {
          ctx.fillRect(ox + 9, oy + 3 + bob, 14, 2);
        } else if (kit.hairStyle === 'blonde') {
          ctx.fillRect(ox + 10, oy + 2 + bob, 12, 4);
        }
        // Eyes
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ox + 12, oy + 7 + bob, 2, 2);
        ctx.fillRect(ox + 18, oy + 7 + bob, 2, 2);
        // Eye highlights
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 12, oy + 7 + bob, 1, 1);
        ctx.fillRect(ox + 18, oy + 7 + bob, 1, 1);
      }
    }
  }

  return makePixelTexture(canvas);
}

/**
 * Generates crisp pixel-art football pitch texture (105m x 68m aspect -> 512x1024)
 * Note: Pitch length runs along Z (-52.5 to +52.5), width along X (-34 to +34)
 */
export function createPitchTexture(): THREE.CanvasTexture {
  const w = 544; // ~8 px per meter (68m)
  const h = 840; // ~8 px per meter (105m)
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Mowed grass stripes (18 bands across pitch length)
  const bands = 18;
  const bandH = h / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f723d' : '#268247';
    ctx.fillRect(0, Math.floor(i * bandH), w, Math.ceil(bandH));
  }

  // Baked stadium floodlight illumination (brighter across center & boxes, deeper edges)
  const lightGrad = ctx.createRadialGradient(w / 2, h / 2, h * 0.08, w / 2, h / 2, h * 0.62);
  lightGrad.addColorStop(0, 'rgba(187, 247, 208, 0.14)');
  lightGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  lightGrad.addColorStop(1, 'rgba(4, 16, 10, 0.28)');
  ctx.fillStyle = lightGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle pixel turf grain (4px block step for fast init & crisp voxel read)
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
      if (hash < 28) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        ctx.fillRect(x, y, 2, 2);
      } else if (hash > 230) {
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  // White crisp pitch lines (1m = 8px)
  const m = 8;
  const line = 2;
  ctx.fillStyle = '#e9f2eb';
  ctx.strokeStyle = '#e9f2eb';
  ctx.lineWidth = line;

  // Outer touchlines & goal lines (with small margin)
  const pad = 16;
  const pw = w - pad * 2;
  const ph = h - pad * 2;
  ctx.strokeRect(pad, pad, pw, ph);

  // Halfway line
  ctx.fillRect(pad, h / 2 - 1, pw, line);

  // Center circle (radius 9.15m)
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 9.15 * m, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.fillRect(w / 2 - 2, h / 2 - 2, 4, 4);

  // Draw Penalty Box, 6-yard box, penalty spot, and D arc for both ends
  const drawEndMarkings = (isTop: boolean) => {
    const boxW = 40.32 * m;
    const boxH = 16.5 * m;
    const sixW = 18.32 * m;
    const sixH = 5.5 * m;
    const boxX = (w - boxW) / 2;
    const sixX = (w - sixW) / 2;

    if (isTop) {
      ctx.strokeRect(boxX, pad, boxW, boxH);
      ctx.strokeRect(sixX, pad, sixW, sixH);
      const penY = pad + 11 * m;
      ctx.fillRect(w / 2 - 2, penY - 2, 4, 4);

      ctx.beginPath();
      ctx.arc(w / 2, penY, 9.15 * m, 0.21 * Math.PI, 0.79 * Math.PI);
      ctx.stroke();
    } else {
      ctx.strokeRect(boxX, h - pad - boxH, boxW, boxH);
      ctx.strokeRect(sixX, h - pad - sixH, sixW, sixH);
      const penY = h - pad - 11 * m;
      ctx.fillRect(w / 2 - 2, penY - 2, 4, 4);

      ctx.beginPath();
      ctx.arc(w / 2, penY, 9.15 * m, 1.21 * Math.PI, 1.79 * Math.PI);
      ctx.stroke();
    }
  };

  drawEndMarkings(true);
  drawEndMarkings(false);

  // Corner arcs
  const cr = 1.5 * m;
  [
    [pad, pad, 0, Math.PI / 2],
    [w - pad, pad, Math.PI / 2, Math.PI],
    [w - pad, h - pad, Math.PI, 1.5 * Math.PI],
    [pad, h - pad, 1.5 * Math.PI, Math.PI * 2],
  ].forEach(([cx, cy, a1, a2]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, a1, a2);
    ctx.stroke();
  });

  return makePixelTexture(canvas);
}

/**
 * Generates pixel-art stadium crowd texture with tiered steps & colorful spectators
 */
export function createCrowdTexture(frameOffset = 0): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Dark concrete tiered stand steps
  ctx.fillStyle = '#0e1726';
  ctx.fillRect(0, 0, w, h);

  const colors = ['#1d4ed8', '#38bdf8', '#e2e8f0', '#0f172a', '#eab308', '#f8fafc', '#1e3a8a'];
  const skinTones = ['#f2c59f', '#d49a6a', '#8c5a3c', '#f7d9c4'];

  const rowH = 8;
  for (let row = 0; row < h / rowH; row++) {
    const ry = row * rowH;
    // Step riser
    ctx.fillStyle = '#162238';
    ctx.fillRect(0, ry + rowH - 2, w, 2);

    for (let col = 0; col < w; col += 5) {
      const seed = (row * 37 + col * 19 + frameOffset * 7) & 1023;
      if (seed % 9 === 0) continue; // Occasional empty seat

      const bounce = ((seed + frameOffset) % 5 === 0) ? -1 : 0;
      const shirt = colors[seed % colors.length];
      const skin = skinTones[(seed >> 2) % skinTones.length];

      // Body
      ctx.fillStyle = shirt;
      ctx.fillRect(col, ry + 3 + bounce, 4, 4);
      // Head
      ctx.fillStyle = skin;
      ctx.fillRect(col + 1, ry + 1 + bounce, 2, 2);
      // Occasional raised scarf/flag
      if (seed % 11 === 0) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(col - 1, ry + bounce, 1, 3);
      }
    }
  }

  return makePixelTexture(canvas, true);
}

/**
 * Generates scrolling LED perimeter advertising board texture
 */
export function createLedBoardTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Alternating vibrant broadcast segments (UCL / Premier League vibe)
  const segments = [
    { bg: '#0c2340', fg: '#38bdf8', text: 'PIXEL PRO LEAGUE' },
    { bg: '#1e3a8a', fg: '#ffffff', text: 'MODO CARREIRA' },
    { bg: '#0f172a', fg: '#facc15', text: 'ESTADIO ARENA' },
    { bg: '#0284c7', fg: '#ffffff', text: 'COPA PIXEL 2026' },
  ];

  const segW = w / segments.length;
  segments.forEach((seg, i) => {
    const x = i * segW;
    ctx.fillStyle = seg.bg;
    ctx.fillRect(x, 0, segW, h);

    // Top/bottom pixel accent bars
    ctx.fillStyle = seg.fg;
    ctx.fillRect(x, 0, segW, 3);
    ctx.fillRect(x, h - 3, segW, 3);

    // 3 diagonal sporty stripes
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(x + 8 + s * 6, 8, 3, 16);
    }

    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(seg.text, x + 30, h / 2 + 1);
  });

  return makePixelTexture(canvas, true);
}

/**
 * Pixel-art club crest banner texture (like Ref 2 behind the goal)
 */
export function createClubCrestTexture(): THREE.CanvasTexture {
  const s = 64;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#091529';
  ctx.fillRect(0, 0, s, s);

  // Outer shield/circle
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f2957';
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.fill();

  // Pixel shield stripes inside
  ctx.fillStyle = '#facc15';
  ctx.fillRect(24, 24, 16, 14);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(26, 26, 4, 10);
  ctx.fillRect(34, 26, 4, 10);

  return makePixelTexture(canvas);
}

/**
 * Pixel-art football texture (32x32)
 */
export function createBallTexture(): THREE.CanvasTexture {
  const s = 32;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, s, s);

  // Pixel pentagons
  ctx.fillStyle = '#0f172a';
  const spots = [
    [13, 13, 6, 6],
    [3, 4, 5, 5],
    [24, 4, 5, 5],
    [3, 23, 5, 5],
    [24, 23, 5, 5],
    [14, 1, 4, 3],
    [14, 28, 4, 3],
  ];
  spots.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));

  // Seam lines
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(15, 4, 2, 9);
  ctx.fillRect(15, 19, 2, 9);
  ctx.fillRect(8, 15, 5, 2);
  ctx.fillRect(19, 15, 5, 2);

  return makePixelTexture(canvas);
}

/**
 * Pixel-art goal net texture with transparent openings
 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const s = 32;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = 'rgba(235, 244, 255, 0.72)';
  for (let i = 0; i < s; i += 4) {
    ctx.fillRect(i, 0, 1, s);
    ctx.fillRect(0, i, s, 1);
  }

  return makePixelTexture(canvas, true);
}

/**
 * Crisp pixel directional dribble/pass chevrons on grass (>>>)
 */
export function createTurfArrowTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  // 4 forward pointing pixel chevrons (like Screenshot 2)
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const cx = 8 + i * 14;
    ctx.fillRect(cx, 8, 3, 3);
    ctx.fillRect(cx + 2, 11, 3, 3);
    ctx.fillRect(cx + 4, 14, 3, 4);
    ctx.fillRect(cx + 2, 18, 3, 3);
    ctx.fillRect(cx, 21, 3, 3);
  }

  return makePixelTexture(canvas);
}

/**
 * Pixelated oval contact shadow texture
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 32;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = 'rgba(6, 12, 8, 0.55)';
  ctx.fillRect(6, 11, 20, 10);
  ctx.fillStyle = 'rgba(6, 12, 8, 0.75)';
  ctx.fillRect(9, 13, 14, 6);

  return makePixelTexture(canvas);
}

/**
 * Generates high-contrast sky dome gradient texture for Day or Night stadium modes
 */
export function createSkyGradientTexture(mode: 'night' | 'day'): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'night') {
    grad.addColorStop(0.0, '#020510');
    grad.addColorStop(0.28, '#061128');
    grad.addColorStop(0.45, '#0f2752');
    grad.addColorStop(0.54, '#1b4378');
    grad.addColorStop(0.65, '#0b182e');
    grad.addColorStop(1.0, '#050b16');
  } else {
    grad.addColorStop(0.0, '#1353b8');
    grad.addColorStop(0.28, '#3081e8');
    grad.addColorStop(0.46, '#7ac0ff');
    grad.addColorStop(0.55, '#dbeeff');
    grad.addColorStop(0.66, '#7cb0db');
    grad.addColorStop(1.0, '#183022');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (mode === 'night') {
    // Crisp sparse stars in upper night hemisphere
    for (let i = 0; i < 140; i++) {
      const sx = ((i * 197 + 31) % w);
      const sy = ((i * 89 + 13) % Math.floor(h * 0.42));
      const size = i % 7 === 0 ? 2 : 1;
      const alpha = 0.3 + ((i * 53) % 70) / 100;
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, size, size);
    }
  } else {
    // Stylized blocky voxel-art clouds near mid-horizon
    const clouds = [
      [34, 82, 48, 10],
      [140, 68, 66, 12],
      [258, 88, 52, 9],
      [372, 72, 74, 12],
      [458, 92, 42, 8],
    ];
    clouds.forEach(([cx, cy, cw, ch]) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillRect(cx + 8, cy - 6, cw - 18, 6);
      ctx.fillStyle = 'rgba(203, 229, 255, 0.65)';
      ctx.fillRect(cx + 2, cy + ch - 3, cw - 4, 3);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp multi-cell LED floodlight bank texture
 */
export function createFloodlightPanelTexture(lit: boolean): THREE.CanvasTexture {
  const w = 64;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  const cols = 4;
  const rows = 2;
  const pad = 2;
  const cellW = (w - pad * (cols + 1)) / cols;
  const cellH = (h - pad * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.round(pad + c * (cellW + pad));
      const y = Math.round(pad + r * (cellH + pad));
      const cw = Math.round(cellW);
      const ch = Math.round(cellH);

      if (lit) {
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(x, y, cw, ch);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, cw, ch);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      }
    }
  }

  return makePixelTexture(canvas);
}

