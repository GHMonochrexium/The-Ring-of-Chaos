import {
  ARENA_LEFT_BOUND,
  ARENA_RIGHT_BOUND,
  STAGE_WIDTH,
} from './types.ts';
import type {
  Camera2D,
  CombatCallout,
  ImpactFlash,
  ShockwaveRing,
  SlashEffect,
  VfxParticle,
} from './types.ts';

export const VIRTUAL_HEIGHT = 680;
export const FLOOR_VIRTUAL_Y = 552;

export function renderArenaBackground(
  ctx: CanvasRenderingContext2D,
  arenaImg: HTMLImageElement | null,
  arenaImgLoaded: boolean,
  camera: Camera2D,
  globalTime: number,
  viewWidth: number,
  viewHeight: number
): void {
  const baseScale = viewHeight / VIRTUAL_HEIGHT;
  const totalScale = baseScale * camera.zoom;

  ctx.save();
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
  skyGrad.addColorStop(0, '#090D16');
  skyGrad.addColorStop(0.55, '#161D2F');
  skyGrad.addColorStop(1, '#090D16');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  const worldLeftOnScreen = viewWidth / 2 - camera.x * totalScale + camera.shakeX;
  const stageScreenW = STAGE_WIDTH * totalScale;
  const stageScreenH = VIRTUAL_HEIGHT * totalScale;
  const stageScreenY =
    viewHeight / 2 - (VIRTUAL_HEIGHT / 2 + camera.y) * totalScale + camera.shakeY;

  const padX = 280 * totalScale;
  const bgX = worldLeftOnScreen - padX;
  const bgW = stageScreenW + padX * 2;

  if (arenaImg && arenaImgLoaded && arenaImg.naturalWidth > 0) {
    const parallax = (STAGE_WIDTH / 2 - camera.x) * 0.08 * totalScale;
    const imgTop = stageScreenY - 24 * totalScale;
    ctx.drawImage(
      arenaImg,
      bgX + parallax - 70 * totalScale,
      imgTop,
      bgW + 140 * totalScale,
      stageScreenH + 48 * totalScale
    );
    if (imgTop > 0) {
      const seamH = 72 * totalScale;
      const topBlend = ctx.createLinearGradient(0, imgTop - 4, 0, imgTop + seamH);
      topBlend.addColorStop(0, '#090D16');
      topBlend.addColorStop(1, 'rgba(9, 13, 22, 0)');
      ctx.fillStyle = topBlend;
      ctx.fillRect(0, Math.max(0, imgTop - 4), viewWidth, seamH + 4);
    }
  } else {
    drawProceduralBoxingArena(ctx, bgX, stageScreenY, bgW, stageScreenH, totalScale);
  }

  // High-altitude sky & clouds layer when fighters smash through the arena roof
  const skyBlend = Math.max(0, Math.min(1, (-camera.y - 120) / 220));
  const spaceBlend = Math.max(0, Math.min(1, (-camera.y - 520) / 380));
  if (skyBlend > 0.01) {
    ctx.save();
    ctx.globalAlpha = skyBlend;
    const highSky = ctx.createLinearGradient(0, 0, 0, viewHeight);
    highSky.addColorStop(0, '#071126');
    highSky.addColorStop(0.45, '#1D4ED8');
    highSky.addColorStop(0.82, '#38BDF8');
    highSky.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = highSky;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    ctx.restore();
  }

  // Deep starry outer space layer when launched toward the Moon
  if (spaceBlend > 0.01) {
    ctx.save();
    ctx.globalAlpha = spaceBlend;
    const spaceGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    spaceGrad.addColorStop(0, '#02040A');
    spaceGrad.addColorStop(0.55, '#070D1F');
    spaceGrad.addColorStop(1, '#0F1B3D');
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Subtle twinkling stars across viewport
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 239.7) % 100) / 100 * viewWidth;
      const sy = ((i * 173.3) % 100) / 100 * viewHeight;
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(globalTime * (1.8 + (i % 5) * 0.4) + i));
      ctx.fillStyle = i % 7 === 0 ? `rgba(147, 197, 253, ${twinkle})` : `rgba(248, 250, 252, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 1.8 : 1.1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Top contrast scrim for HUD readability
  const topScrim = ctx.createLinearGradient(0, 0, 0, viewHeight * 0.25);
  topScrim.addColorStop(0, 'rgba(6, 9, 17, 0.78)');
  topScrim.addColorStop(1, 'rgba(6, 9, 17, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, viewWidth, viewHeight * 0.25);

  // World-space animated arena atmosphere (spotlights, ring ropes & corner turnbuckles, plus high-altitude clouds, roof beams & Full Moon)
  ctx.save();
  ctx.translate(viewWidth / 2 + camera.shakeX, viewHeight / 2 + camera.shakeY);
  ctx.scale(totalScale, totalScale);
  ctx.translate(-camera.x, -(VIRTUAL_HEIGHT / 2 + camera.y));

  if (skyBlend > 0.01) {
    drawSkyCloudsAndRoof(ctx, skyBlend, globalTime, FLOOR_VIRTUAL_Y);
  }
  if (spaceBlend > 0.01) {
    drawLunarMoon(ctx, spaceBlend, camera.x, FLOOR_VIRTUAL_Y);
  }

  // Subtle overhead spotlight cones
  if (skyBlend < 0.85) {
    ctx.save();
    ctx.globalAlpha = 1 - skyBlend;
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? 480 : 960;
      const sway = Math.sin(globalTime * 1.1 + i * 2) * 35;
      const cone = ctx.createLinearGradient(sx, 0, sx + sway, FLOOR_VIRTUAL_Y);
      cone.addColorStop(0, 'rgba(254, 243, 199, 0.14)');
      cone.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(sx - 35, 0);
      ctx.lineTo(sx + 35, 0);
      ctx.lineTo(sx + sway + 170, FLOOR_VIRTUAL_Y);
      ctx.lineTo(sx + sway - 170, FLOOR_VIRTUAL_Y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Ring back ropes & boundary turnbuckle posts showing exact 2D ring bounds
  const postLeft = ARENA_LEFT_BOUND - 42;
  const postRight = ARENA_RIGHT_BOUND + 42;
  drawRingRopesAndPosts(ctx, postLeft, postRight, FLOOR_VIRTUAL_Y);

  ctx.restore();

  if (camera.cinematicDim > 0.01) {
    ctx.fillStyle = `rgba(3, 6, 14, ${0.72 * camera.cinematicDim})`;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    drawActionSpeedLines(ctx, viewWidth, viewHeight, camera.cinematicDim, globalTime);
  }

  ctx.restore();
}

function drawSkyCloudsAndRoof(
  ctx: CanvasRenderingContext2D,
  skyBlend: number,
  globalTime: number,
  floorY: number
): void {
  ctx.save();

  // Broken arena roof girders around altitude y = 430
  const roofWorldY = floorY - 430;
  ctx.globalAlpha = skyBlend * 0.9;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-100, roofWorldY - 18, 560, 26);
  ctx.fillRect(980, roofWorldY - 18, 560, 26);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(-100, roofWorldY - 18, 560, 26);
  ctx.strokeRect(980, roofWorldY - 18, 560, 26);

  // Volumetric drifting 2D clouds in the upper sky (y = 500..1120)
  const clouds = [
    { x: 240, y: 540, w: 220, h: 64, speed: 18 },
    { x: 640, y: 610, w: 270, h: 74, speed: -14 },
    { x: 1080, y: 575, w: 240, h: 66, speed: 22 },
    { x: 380, y: 760, w: 290, h: 82, speed: -19 },
    { x: 820, y: 810, w: 320, h: 88, speed: 15 },
    { x: 1180, y: 745, w: 250, h: 70, speed: -21 },
    { x: 520, y: 950, w: 310, h: 86, speed: 16 },
    { x: 940, y: 990, w: 280, h: 76, speed: -15 },
    { x: 720, y: 1120, w: 340, h: 92, speed: 12 },
  ];

  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const drift = ((c.x + globalTime * c.speed) % 1500 + 1500) % 1500 - 40;
    const cy = floorY - c.y;
    ctx.globalAlpha = skyBlend * (i % 2 === 0 ? 0.82 : 0.65);

    // Shadow base
    ctx.fillStyle = '#93C5FD';
    ctx.beginPath();
    ctx.ellipse(drift, cy + c.h * 0.14, c.w * 0.48, c.h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bright cloud puffs
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(drift - c.w * 0.24, cy + 4, c.w * 0.28, c.h * 0.36, 0, 0, Math.PI * 2);
    ctx.ellipse(drift, cy - c.h * 0.14, c.w * 0.32, c.h * 0.46, 0, 0, Math.PI * 2);
    ctx.ellipse(drift + c.w * 0.25, cy + 5, c.w * 0.26, c.h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawLunarMoon(
  ctx: CanvasRenderingContext2D,
  spaceBlend: number,
  cameraX: number,
  floorY: number
): void {
  ctx.save();
  ctx.globalAlpha = spaceBlend;
  const moonX = cameraX * 0.4 + 440;
  const moonY = floorY - 1380;
  const radius = 195;

  // Soft cosmic halo
  const halo = ctx.createRadialGradient(moonX, moonY, radius * 0.6, moonX, moonY, radius * 2.1);
  halo.addColorStop(0, 'rgba(191, 219, 254, 0.34)');
  halo.addColorStop(0.5, 'rgba(59, 130, 246, 0.14)');
  halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, radius * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Moon disc
  const moonGrad = ctx.createRadialGradient(
    moonX - radius * 0.28,
    moonY - radius * 0.25,
    radius * 0.12,
    moonX,
    moonY,
    radius
  );
  moonGrad.addColorStop(0, '#F8FAFC');
  moonGrad.addColorStop(0.65, '#CBD5E1');
  moonGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = moonGrad;
  ctx.beginPath();
  ctx.arc(moonX, moonY, radius, 0, Math.PI * 2);
  ctx.fill();

  // Lunar craters
  const craters = [
    { dx: -52, dy: -36, r: 34 },
    { dx: 48, dy: -56, r: 24 },
    { dx: 18, dy: 38, r: 42 },
    { dx: -74, dy: 46, r: 22 },
    { dx: 84, dy: 16, r: 26 },
  ];
  for (const c of craters) {
    ctx.fillStyle = 'rgba(71, 85, 105, 0.38)';
    ctx.beginPath();
    ctx.arc(moonX + c.dx, moonY + c.dy, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(moonX + c.dx, moonY + c.dy, c.r, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRingRopesAndPosts(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  floorY: number
): void {
  ctx.save();
  const ropeOffsets = [44, 82, 120];
  ropeOffsets.forEach((h, idx) => {
    ctx.beginPath();
    ctx.moveTo(leftX, floorY - h);
    ctx.lineTo(rightX, floorY - h);
    ctx.strokeStyle =
      idx === 0
        ? 'rgba(220, 38, 38, 0.55)'
        : idx === 1
        ? 'rgba(226, 232, 240, 0.45)'
        : 'rgba(37, 99, 235, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  // Left & Right Ring Corner Posts
  [leftX, rightX].forEach((px, i) => {
    ctx.fillStyle = i === 0 ? '#DC2626' : '#2563EB';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(px - 8, floorY - 134, 16, 136, 4);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function drawActionSpeedLines(
  ctx: CanvasRenderingContext2D,
  viewWidth: number,
  viewHeight: number,
  alpha: number,
  globalTime: number
): void {
  ctx.save();
  const cx = viewWidth / 2;
  const cy = viewHeight * 0.5;
  const count = 36;
  ctx.strokeStyle = `rgba(255, 247, 214, ${0.28 * alpha})`;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(globalTime * 15 + i) * 0.04;
    const inner = Math.min(viewWidth, viewHeight) * (0.28 + ((i * 29) % 10) * 0.015);
    const outer = Math.max(viewWidth, viewHeight) * 0.92;
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProceduralBoxingArena(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number
): void {
  ctx.save();
  const arenaGrad = ctx.createLinearGradient(0, y, 0, y + h);
  arenaGrad.addColorStop(0, '#0A0F1D');
  arenaGrad.addColorStop(0.68, '#172033');
  arenaGrad.addColorStop(1, '#0B101B');
  ctx.fillStyle = arenaGrad;
  ctx.fillRect(x, y, w, h);

  // Spectator tier silhouettes
  ctx.fillStyle = '#0F1627';
  ctx.fillRect(x, y + h * 0.35, w, h * 0.4);

  // Ring canvas mat
  const matTop = y + h * 0.72;
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x + w * 0.08, matTop, w * 0.84, h * 0.14);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x + w * 0.08, matTop + h * 0.14, w * 0.84, h * 0.14);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.strokeRect(x + w * 0.08, matTop, w * 0.84, h * 0.14);
  ctx.restore();
}

export function renderArenaVfx(
  ctx: CanvasRenderingContext2D,
  particles: VfxParticle[],
  shockwaves: ShockwaveRing[],
  slashes: SlashEffect[],
  flashes: ImpactFlash[],
  callouts: CombatCallout[],
  floorScreenY: number
): void {
  // 1. Shockwaves (including Knockout 2D air-distortion rings)
  for (const sw of shockwaves) {
    const t = 1 - sw.life / sw.maxLife;
    const alpha = Math.max(0, 1 - t);
    const r = sw.radius + (sw.maxRadius - sw.radius) * (1 - Math.pow(1 - t, 3));
    ctx.save();
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = sw.lineWidth * (1 - t * 0.55);
    ctx.beginPath();
    if (sw.orientation === 'ground') {
      ctx.ellipse(sw.x, floorScreenY - sw.y, r, r * 0.28, 0, 0, Math.PI * 2);
    } else if (sw.orientation === 'vertical') {
      ctx.ellipse(sw.x, floorScreenY - sw.y, r * 0.44, r, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(sw.x, floorScreenY - sw.y, r, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 2. Motion Slash Arcs (Knife Strike & Kicks)
  for (const sl of slashes) {
    const t = 1 - sl.life / sl.maxLife;
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.translate(sl.x, floorScreenY - sl.y);
    ctx.scale(sl.facing, 1);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = sl.lineWidth * (1 - t * 0.6);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius, sl.startAngle, sl.endAngle);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, sl.lineWidth * 0.35 * (1 - t));
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius - 2, sl.startAngle + 0.08, sl.endAngle - 0.08);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Impact Starburst Flashes
  for (const fl of flashes) {
    const t = 1 - fl.life / fl.maxLife;
    const alpha = Math.max(0, 1 - t);
    const sc = 0.65 + t * 0.78;
    ctx.save();
    ctx.translate(fl.x, floorScreenY - fl.y);
    ctx.rotate(fl.rotation);
    ctx.scale(sc, sc);
    ctx.globalAlpha = alpha;

    ctx.beginPath();
    const total = fl.spikes * 2;
    for (let i = 0; i < total; i++) {
      const r = i % 2 === 0 ? fl.radius : fl.radius * 0.34;
      const a = (i / total) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = fl.color;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, fl.radius * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }

  // 4. Particles (Hit sparks, dust, embers, smoke)
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    const px = p.x;
    const py = floorScreenY - p.y;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'spark' || p.kind === 'slice') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - p.vx * 0.032, py + p.vy * 0.032);
      ctx.stroke();
    } else if (p.kind === 'dust' || p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.size * (1.25 - alpha * 0.3), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Floating Callouts
  for (const c of callouts) {
    const t = 1 - c.life / c.maxLife;
    const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
    ctx.save();
    ctx.translate(c.x, floorScreenY - c.y);
    ctx.scale(c.scale, c.scale);
    ctx.globalAlpha = alpha;
    ctx.font = '800 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#070B14';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }
}

export function renderCinematicReplayOverlay(
  ctx: CanvasRenderingContext2D,
  viewWidth: number,
  viewHeight: number,
  intensity: number
): void {
  if (intensity <= 0.01) return;
  ctx.save();

  // Subtle radial focus vignette around the close-up finisher
  const cx = viewWidth / 2;
  const cy = viewHeight / 2;
  const rInner = Math.min(viewWidth, viewHeight) * 0.28;
  const rOuter = Math.max(viewWidth, viewHeight) * 0.72;
  const vig = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
  vig.addColorStop(0, 'rgba(3, 6, 14, 0)');
  vig.addColorStop(1, `rgba(3, 6, 14, ${0.58 * intensity})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  // Classic arcade 2D letterbox bars
  const barH = Math.round(Math.min(54, viewHeight * 0.085) * intensity);
  ctx.fillStyle = '#050810';
  ctx.fillRect(0, 0, viewWidth, barH);
  ctx.fillRect(0, viewHeight - barH, viewWidth, barH);

  ctx.strokeStyle = `rgba(245, 158, 11, ${0.32 * intensity})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(viewWidth, barH);
  ctx.moveTo(0, viewHeight - barH);
  ctx.lineTo(viewWidth, viewHeight - barH);
  ctx.stroke();

  ctx.restore();
}

