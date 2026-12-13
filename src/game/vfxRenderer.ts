import {
  ARENA_LEFT_BOUND,
  ARENA_RIGHT_BOUND,
  Camera2D,
  CombatCallout,
  ImpactFlash,
  STAGE_WIDTH,
  ShockwaveRing,
  SlashEffect,
  VfxParticle,
} from './types';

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
    ctx.drawImage(
      arenaImg,
      bgX + parallax - 70 * totalScale,
      stageScreenY - 24 * totalScale,
      bgW + 140 * totalScale,
      stageScreenH + 48 * totalScale
    );
  } else {
    drawProceduralBoxingArena(ctx, bgX, stageScreenY, bgW, stageScreenH, totalScale);
  }

  // Top contrast scrim for HUD readability
  const topScrim = ctx.createLinearGradient(0, 0, 0, viewHeight * 0.25);
  topScrim.addColorStop(0, 'rgba(6, 9, 17, 0.78)');
  topScrim.addColorStop(1, 'rgba(6, 9, 17, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, viewWidth, viewHeight * 0.25);

  // World-space animated arena atmosphere (spotlights, ring ropes & corner turnbuckles)
  ctx.save();
  ctx.translate(viewWidth / 2 + camera.shakeX, viewHeight / 2 + camera.shakeY);
  ctx.scale(totalScale, totalScale);
  ctx.translate(-camera.x, -(VIRTUAL_HEIGHT / 2 + camera.y));

  // Subtle overhead spotlight cones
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
