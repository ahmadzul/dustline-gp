// All drawing: the sunset canyon backdrop, the pseudo-3D road, roadside
// scenery, the cars, particles, the HUD and the title / countdown /
// results screens. Everything is canvas 2D vector work — no image assets —
// and everything the player needs to read is drawn on the canvas itself,
// so a screenshot of the canvas is a screenshot of the whole game.

import {
  SEGMENT_LENGTH, ROAD_WIDTH, DRAW_DISTANCE, CAMERA_HEIGHT, CAMERA_DEPTH,
  PLAYER_Z, CAR_WORLD_WIDTH, MAX_SPEED, DISPLAY_TOP_SPEED, RACE_LAPS, COLORS,
} from './config.js';
import { clamp, lerp, makeRng } from './random.js';
import { segmentAt, segmentAtIndex, roadYAt, sectionNameAt } from './track.js';
import { standings, finalStandings } from './cars.js';

// ---- small canvas helpers ----------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function quad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0 || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

// ---- backdrop: sky, sun, two mesa layers -------------------------------------

const mesaLayers = (() => {
  const rng = makeRng(777);
  const make = (count, minH, maxH) => {
    const mesas = [];
    let x = 0;
    for (let i = 0; i < count; i++) {
      const w = rng.range(180, 460);
      mesas.push({ x, w, h: rng.range(minH, maxH), top: rng.range(0.55, 0.8) });
      x += w + rng.range(30, 130);
    }
    return { mesas, width: x };
  };
  return [
    { ...make(9, 40, 95), color: COLORS.mesaFar, parallax: 0.004 },
    { ...make(8, 70, 150), color: COLORS.mesaNear, parallax: 0.011 },
  ];
})();

function drawMesaLayer(ctx, layer, horizonY, width, dist) {
  const offset = -((dist * layer.parallax) % layer.width);
  ctx.fillStyle = layer.color;
  for (let wrap = 0; wrap < 2; wrap++) {
    for (const mesa of layer.mesas) {
      const x = offset + wrap * layer.width + mesa.x;
      if (x + mesa.w < 0 || x > width) continue;
      const topW = mesa.w * mesa.top;
      const inset = (mesa.w - topW) / 2;
      ctx.beginPath();
      ctx.moveTo(x, horizonY);
      ctx.lineTo(x + inset, horizonY - mesa.h);
      ctx.lineTo(x + inset + topW, horizonY - mesa.h);
      ctx.lineTo(x + mesa.w, horizonY);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawBackdrop(ctx, state, width, height) {
  const horizonY = height * 0.44;
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY * 1.25);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.55, COLORS.skyMid);
  sky.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY * 1.25);

  // The low sun, drifting gently against the car's progress.
  const sunX = width * 0.76 - ((state.player.dist * 0.002) % 60);
  const sunY = horizonY - height * 0.16;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255,217,138,0.85)');
  glow.addColorStop(1, 'rgba(255,217,138,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = COLORS.sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fill();

  drawMesaLayer(ctx, mesaLayers[0], horizonY, width, state.player.dist);
  drawMesaLayer(ctx, mesaLayers[1], horizonY, width, state.player.dist);

  // Sand all the way to the horizon; the road pass overdraws its strip.
  const sand = ctx.createLinearGradient(0, horizonY, 0, height);
  sand.addColorStop(0, COLORS.sandDark);
  sand.addColorStop(1, COLORS.sand);
  ctx.fillStyle = sand;
  ctx.fillRect(0, horizonY, width, height - horizonY);
}

// ---- projection ----------------------------------------------------------------

function projectPoint(worldX, worldY, worldZ, cameraX, cameraY, cameraZ, width, height) {
  const dz = Math.max(1, worldZ - cameraZ);
  const scale = CAMERA_DEPTH / dz;
  return {
    scale,
    x: width / 2 + (scale * (worldX - cameraX) * width) / 2,
    y: height / 2 - (scale * (worldY - cameraY) * height) / 2,
    w: (scale * ROAD_WIDTH * width) / 2,
  };
}

// ---- roadside scenery ------------------------------------------------------------

function drawScenery(ctx, type, cx, groundY, unit) {
  // `unit` is the on-screen width of one road half-width at this depth;
  // scenery is sized as a fraction of it so it shrinks with distance.
  if (type === 'cactus') {
    const w = unit * 0.24;
    const h = unit * 0.66;
    ctx.strokeStyle = '#2f6b2f';
    ctx.fillStyle = '#3a7d3a';
    ctx.lineCap = 'round';
    rr(ctx, cx - w * 0.16, groundY - h, w * 0.32, h, w * 0.14);
    ctx.fill();
    ctx.lineWidth = w * 0.17;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.16, groundY - h * 0.55);
    ctx.quadraticCurveTo(cx - w * 0.62, groundY - h * 0.55, cx - w * 0.58, groundY - h * 0.82);
    ctx.moveTo(cx + w * 0.16, groundY - h * 0.68);
    ctx.quadraticCurveTo(cx + w * 0.66, groundY - h * 0.68, cx + w * 0.60, groundY - h * 0.95);
    ctx.stroke();
  } else if (type === 'rock') {
    const w = unit * 0.55;
    const h = unit * 0.34;
    ctx.fillStyle = '#8a6a52';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, groundY);
    ctx.lineTo(cx - w * 0.22, groundY - h);
    ctx.lineTo(cx + w * 0.18, groundY - h * 0.78);
    ctx.lineTo(cx + w / 2, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#755741';
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.02, groundY);
    ctx.lineTo(cx + w * 0.18, groundY - h * 0.78);
    ctx.lineTo(cx + w / 2, groundY);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'tree') {
    const h = unit * 0.82;
    ctx.strokeStyle = '#5d4230';
    ctx.lineCap = 'round';
    ctx.lineWidth = unit * 0.05;
    ctx.beginPath();
    ctx.moveTo(cx, groundY);
    ctx.quadraticCurveTo(cx + unit * 0.03, groundY - h * 0.5, cx - unit * 0.02, groundY - h * 0.78);
    ctx.moveTo(cx - unit * 0.02, groundY - h * 0.72);
    ctx.lineTo(cx - unit * 0.26, groundY - h * 0.94);
    ctx.moveTo(cx - unit * 0.01, groundY - h * 0.78);
    ctx.lineTo(cx + unit * 0.22, groundY - h);
    ctx.moveTo(cx + unit * 0.05, groundY - h * 0.55);
    ctx.lineTo(cx + unit * 0.28, groundY - h * 0.66);
    ctx.stroke();
  } else if (type === 'sign') {
    const w = unit * 0.42;
    const h = unit * 0.42;
    const top = groundY - unit * 0.78;
    ctx.fillStyle = '#6b5138';
    ctx.fillRect(cx - unit * 0.025, top + h, unit * 0.05, unit * 0.78 - h);
    ctx.fillStyle = '#f3e9d2';
    rr(ctx, cx - w / 2, top, w, h, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.rumbleRed;
    const cw = w / 3;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      const bx = cx - w / 2 + 5 + i * cw;
      ctx.moveTo(bx, top + 6);
      ctx.lineTo(bx + cw - 8, top + h / 2);
      ctx.lineTo(bx, top + h - 6);
      ctx.lineTo(bx + 7, top + h / 2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// The start gantry over segment 0: two posts and the banner a lap runs under.
function drawGantry(ctx, proj, width, height) {
  const { x, y, w, scale } = proj;
  const postH = (scale * 2500 * height) / 2;
  const postW = Math.max(2, w * 0.05);
  ctx.fillStyle = '#3a2e35';
  ctx.fillRect(x - w * 1.28 - postW / 2, y - postH, postW, postH);
  ctx.fillRect(x + w * 1.28 - postW / 2, y - postH, postW, postH);
  const bannerH = postH * 0.30;
  ctx.fillStyle = '#241a2e';
  ctx.fillRect(x - w * 1.28 - postW, y - postH, w * 2.56 + postW * 2, bannerH);
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = `bold ${Math.max(6, bannerH * 0.52)}px 'Arial Black', Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DUSTLINE GP', x, y - postH + bannerH * 0.54);
  // Chequered trim along the banner's lower edge.
  const sq = bannerH * 0.22;
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 ? '#f5f0e6' : '#241a2e';
    ctx.fillRect(x - w * 1.28 + i * ((w * 2.56) / 24), y - postH + bannerH - sq, (w * 2.56) / 24, sq);
  }
}

// ---- cars ----------------------------------------------------------------------

// A car seen from behind: wide haunches, canopy or open cockpit, tail
// lights, and a silhouette per style — wing, fin or open — so the field
// reads as eight different machines, not eight recolours.
export function drawCar(ctx, car, cx, baseY, w, opts = {}) {
  const h = w * 0.46;
  const tilt = opts.tilt || 0;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(tilt);
  ctx.translate(-cx, -baseY);

  // Ground shadow and tyres.
  ctx.fillStyle = 'rgba(20,8,4,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h * 0.02, w * 0.52, h * 0.10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#17131a';
  rr(ctx, cx - w * 0.50, baseY - h * 0.30, w * 0.15, h * 0.30, w * 0.04);
  ctx.fill();
  rr(ctx, cx + w * 0.35, baseY - h * 0.30, w * 0.15, h * 0.30, w * 0.04);
  ctx.fill();

  // Main body: a rounded wedge, darker valance below.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.46, baseY - h * 0.06);
  ctx.quadraticCurveTo(cx - w * 0.50, baseY - h * 0.52, cx - w * 0.30, baseY - h * 0.60);
  ctx.quadraticCurveTo(cx, baseY - h * 0.72, cx + w * 0.30, baseY - h * 0.60);
  ctx.quadraticCurveTo(cx + w * 0.50, baseY - h * 0.52, cx + w * 0.46, baseY - h * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.dark;
  rr(ctx, cx - w * 0.40, baseY - h * 0.20, w * 0.80, h * 0.15, w * 0.05);
  ctx.fill();

  // Cockpit treatment per silhouette.
  if (car.style === 'open') {
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = w * 0.045;
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.60, w * 0.135, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = car.accent; // helmet
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.60, w * 0.085, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#1d1626';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.21, baseY - h * 0.58);
    ctx.quadraticCurveTo(cx, baseY - h * 0.94, cx + w * 0.21, baseY - h * 0.58);
    ctx.quadraticCurveTo(cx, baseY - h * 0.50, cx - w * 0.21, baseY - h * 0.58);
    ctx.closePath();
    ctx.fill();
    if (car.style === 'fin') {
      ctx.fillStyle = car.dark;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.035, baseY - h * 0.90);
      ctx.lineTo(cx + w * 0.035, baseY - h * 0.90);
      ctx.lineTo(cx + w * 0.02, baseY - h * 0.34);
      ctx.lineTo(cx - w * 0.02, baseY - h * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear wing on struts for the wing cars.
  if (car.style === 'wing') {
    ctx.fillStyle = car.dark;
    ctx.fillRect(cx - w * 0.30, baseY - h * 0.86, w * 0.05, h * 0.26);
    ctx.fillRect(cx + w * 0.25, baseY - h * 0.86, w * 0.05, h * 0.26);
    rr(ctx, cx - w * 0.52, baseY - h * 1.0, w * 1.04, h * 0.15, w * 0.04);
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.fillRect(cx - w * 0.52, baseY - h * 1.0, w * 0.07, h * 0.15);
    ctx.fillRect(cx + w * 0.45, baseY - h * 1.0, w * 0.07, h * 0.15);
  }

  // Tail lights, lit brighter under braking; number roundel in the middle.
  const light = opts.brake ? '#ff5a3c' : '#c22e22';
  ctx.fillStyle = light;
  rr(ctx, cx - w * 0.40, baseY - h * 0.44, w * 0.17, h * 0.10, w * 0.03);
  ctx.fill();
  rr(ctx, cx + w * 0.23, baseY - h * 0.44, w * 0.17, h * 0.10, w * 0.03);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.beginPath();
  ctx.arc(cx, baseY - h * 0.38, w * 0.115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a2e';
  ctx.font = `bold ${w * 0.15}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), cx, baseY - h * 0.375);

  // Boost flame: a flickering tongue from each exhaust.
  if (opts.boost) {
    const flicker = 0.75 + Math.random() * 0.5;
    for (const side of [-1, 1]) {
      const ex = cx + side * w * 0.16;
      const ey = baseY - h * 0.10;
      ctx.fillStyle = '#57e6ff';
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.035, ey);
      ctx.lineTo(ex + w * 0.035, ey);
      ctx.lineTo(ex, ey + h * 0.30 * flicker);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.02, ey);
      ctx.lineTo(ex + w * 0.02, ey);
      ctx.lineTo(ex, ey + h * 0.17 * flicker);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---- the road pass --------------------------------------------------------------

function drawRoadQuad(ctx, seg, p1, p2, width) {
  const light = seg.shade === 'light';
  // Sand shoulder first, full width, then rumble strip, then tarmac.
  ctx.fillStyle = light ? COLORS.sand : COLORS.sandDark;
  ctx.fillRect(0, p2.y, width, p1.y - p2.y + 1);
  const rumble = Math.floor(seg.index / 3) % 2 === 0 ? COLORS.rumbleRed : COLORS.rumbleWhite;
  quad(ctx, p1.x - p1.w * 1.16, p1.y, p1.x + p1.w * 1.16, p1.y,
    p2.x + p2.w * 1.16, p2.y, p2.x - p2.w * 1.16, p2.y, rumble);
  quad(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y,
    p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, light ? COLORS.road : COLORS.roadDark);
  // Edge lines and a dashed centre line.
  quad(ctx, p1.x - p1.w * 0.99, p1.y, p1.x - p1.w * 0.94, p1.y,
    p2.x - p2.w * 0.94, p2.y, p2.x - p2.w * 0.99, p2.y, COLORS.laneLine);
  quad(ctx, p1.x + p1.w * 0.94, p1.y, p1.x + p1.w * 0.99, p1.y,
    p2.x + p2.w * 0.99, p2.y, p2.x + p2.w * 0.94, p2.y, COLORS.laneLine);
  if (seg.index % 8 < 4) {
    quad(ctx, p1.x - p1.w * 0.022, p1.y, p1.x + p1.w * 0.022, p1.y,
      p2.x + p2.w * 0.022, p2.y, p2.x - p2.w * 0.022, p2.y, COLORS.laneLine);
  }
  // The chequered start/finish band.
  if (seg.startLine) {
    const cols = 10;
    const rows = 2;
    for (let rI = 0; rI < rows; rI++) {
      const t1 = rI / rows;
      const t2 = (rI + 1) / rows;
      const y1 = lerp(p1.y, p2.y, t1);
      const y2 = lerp(p1.y, p2.y, t2);
      const xa1 = lerp(p1.x - p1.w, p2.x - p2.w, t1);
      const xa2 = lerp(p1.x - p1.w, p2.x - p2.w, t2);
      const xb1 = lerp(p1.x + p1.w, p2.x + p2.w, t1);
      const xb2 = lerp(p1.x + p1.w, p2.x + p2.w, t2);
      for (let cI = 0; cI < cols; cI++) {
        const s1 = cI / cols;
        const s2 = (cI + 1) / cols;
        ctx.fillStyle = (cI + rI) % 2 ? '#241a2e' : COLORS.startLine;
        ctx.beginPath();
        ctx.moveTo(lerp(xa1, xb1, s1), y1);
        ctx.lineTo(lerp(xa1, xb1, s2), y1);
        ctx.lineTo(lerp(xa2, xb2, s2), y2);
        ctx.lineTo(lerp(xa2, xb2, s1), y2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

// Renders the whole 3D scene (road, scenery, rivals, particles, player)
// and returns nothing; HUD and screens are drawn by renderGame on top.
function drawScene(ctx, state, width, height) {
  const { track, player } = state;
  drawBackdrop(ctx, state, width, height);

  // Work in the absolute, unwrapped frame: the camera sits PLAYER_Z behind
  // the car on an endless line of segments, and each segment's world z is
  // its absolute start on that line (the track wraps by index, not by z).
  const cameraPos = player.dist - PLAYER_Z;
  const baseIndexAbs = Math.floor(cameraPos / SEGMENT_LENGTH);
  const baseSegment = segmentAtIndex(track, baseIndexAbs);
  const basePercent = (cameraPos - baseIndexAbs * SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const cameraY = CAMERA_HEIGHT + roadYAt(track, player.dist);
  let maxY = height;
  let xAcc = 0;
  let dxAcc = -(baseSegment.curve * basePercent);
  const drawn = new Map();

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const segAbs = baseIndexAbs + n;
    const seg = segmentAtIndex(track, segAbs);
    const next = segmentAtIndex(track, segAbs + 1);
    const cameraX = player.x * ROAD_WIDTH - xAcc;
    const z1 = segAbs * SEGMENT_LENGTH;
    const p1 = projectPoint(0, seg.y, z1, cameraX, cameraY, cameraPos, width, height);
    const p2 = projectPoint(0, next.y, z1 + SEGMENT_LENGTH, cameraX, cameraY, cameraPos, width, height);
    xAcc += dxAcc;
    dxAcc += seg.curve;
    if (z1 - cameraPos <= 1 || p2.y >= p1.y || p2.y >= maxY) continue;
    drawRoadQuad(ctx, seg, p1, p2, width);
    drawn.set(seg.index, { p1, p2, clip: maxY });
    maxY = p1.y;
  }

  // Far to near: scenery, rivals and particles, clipped by the hill crest
  // that hid their segment (the stored clip).
  const spriteAt = (dist, lateral) => {
    const seg = segmentAt(track, dist);
    const cell = drawn.get(seg.index);
    if (!cell) return null;
    const frac = (((dist % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const scale = lerp(cell.p1.scale, cell.p2.scale, frac);
    return {
      scale,
      x: lerp(cell.p1.x, cell.p2.x, frac) + (scale * lateral * ROAD_WIDTH * width) / 2,
      y: lerp(cell.p1.y, cell.p2.y, frac),
      w: (scale * ROAD_WIDTH * width) / 2,
      clip: cell.clip,
    };
  };

  for (let n = DRAW_DISTANCE - 1; n >= 0; n--) {
    const seg = segmentAtIndex(track, baseSegment.index + n);
    const cell = drawn.get(seg.index);
    if (!cell) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, cell.clip);
    ctx.clip();
    if (seg.scenery) {
      const spot = spriteAt(seg.index * SEGMENT_LENGTH + SEGMENT_LENGTH / 2, seg.scenery.offset);
      if (spot) drawScenery(ctx, seg.scenery.type, spot.x, spot.y, spot.w);
    }
    if (seg.startLine) drawGantry(ctx, cell.p1, width, height);
    for (const rival of state.rivals) {
      if (segmentAt(track, rival.dist).index !== seg.index) continue;
      const spot = spriteAt(rival.dist, rival.x);
      if (!spot) continue;
      const carW = spot.w * (CAR_WORLD_WIDTH / ROAD_WIDTH);
      drawCar(ctx, rival, spot.x, spot.y, carW, { brake: rival.braking });
    }
    ctx.restore();
  }

  // Particles ride the same projection.
  for (const particle of state.fx.particles) {
    const spot = spriteAt(particle.dist, particle.x);
    if (!spot) continue;
    const alpha = 1 - particle.life / particle.ttl;
    const r = (particle.size / 200) * spot.w * 0.5 + 1;
    ctx.fillStyle = particle.type === 'dust'
      ? `rgba(217,160,95,${0.35 * alpha})`
      : `rgba(255,210,62,${0.9 * alpha})`;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y - (particle.height / 200) * spot.w * 0.5, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // The player's own car, low in the frame, leaning with the wheel — sized
  // by the same world width and projection as every rival.
  const speedPercent = player.speed / MAX_SPEED;
  const bounce = Math.sin(state.raceTime * 31) * speedPercent * 2.2;
  const carW = (CAMERA_DEPTH / PLAYER_Z) * CAR_WORLD_WIDTH * (width / 2);
  const carX = width / 2 + state.steerVisual * width * 0.045;
  const carY = height - height * 0.015 + bounce;
  drawCar(ctx, player, carX, carY, carW, {
    tilt: state.steerVisual * 0.045 + (player.drifting ? state.steerVisual * 0.05 : 0),
    brake: state.braking,
    boost: player.boosting || player.burstTime > 0,
  });
  if (player.inSand || player.drifting) {
    // Dust boiling off the player's own tyres.
    ctx.fillStyle = 'rgba(217,160,95,0.20)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(carX + side * carW * 0.42, carY - 6, carW * 0.20, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- HUD -------------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, state, width, height) {
  const { player } = state;
  const order = standings(state.field);
  const position = order.indexOf(player) + 1;
  ctx.textBaseline = 'alphabetic';

  // Lap and times, top left.
  panel(ctx, 18, 16, 218, 96);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'left';
  ctx.font = "bold 30px 'Arial Black', Arial, sans-serif";
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 34, 54);
  ctx.font = '15px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText(`TIME ${formatTime(state.raceTime)}`, 34, 78);
  ctx.fillText(`BEST ${formatTime(state.bestLap)}`, 34, 98);

  // Position, top right, with the gap to the car ahead.
  panel(ctx, width - 196, 16, 178, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = "bold 34px 'Arial Black', Arial, sans-serif";
  ctx.fillText(`P${position}`, width - 70, 58);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText(`/ ${state.field.length}`, width - 34, 58);
  ctx.font = '15px Arial, sans-serif';
  const ahead = order[position - 2];
  if (ahead && player.speed > 60) {
    const gap = (ahead.dist - player.dist) / player.speed;
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText(`${ahead.short} +${gap.toFixed(gap < 2 ? 2 : 1)}s`, width - 34, 84);
  } else if (position === 1) {
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText('LEADING', width - 34, 84);
  }

  // Speed and boost, bottom right.
  const speedKmh = Math.round((player.speed / MAX_SPEED) * DISPLAY_TOP_SPEED);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = "bold 64px 'Arial Black', Arial, sans-serif";
  ctx.shadowColor = 'rgba(24, 8, 28, 0.6)';
  ctx.shadowBlur = 8;
  ctx.fillText(String(speedKmh), width - 96, height - 66);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('km/h', width - 34, height - 66);
  const barX = width - 254;
  const barY = height - 44;
  ctx.fillStyle = 'rgba(10,8,18,0.65)';
  rr(ctx, barX, barY, 220, 13, 6);
  ctx.fill();
  ctx.fillStyle = player.boost > 25 ? COLORS.hudBoost : '#e2543e';
  if (player.boost > 0.5) {
    rr(ctx, barX + 2, barY + 2, (216 * player.boost) / 100, 9, 4);
    ctx.fill();
  }
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'right';
  ctx.fillText(player.drifting ? 'DRIFT! CHARGING BOOST' : 'BOOST · SHIFT', width - 34, barY - 6);

  // Race progress strip, bottom left: every car's march to the line.
  const stripW = 380;
  const stripX = 30;
  const stripY = height - 34;
  ctx.fillStyle = 'rgba(10,8,18,0.55)';
  rr(ctx, stripX - 12, stripY - 12, stripW + 24, 26, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,238,218,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stripX, stripY);
  ctx.lineTo(stripX + stripW, stripY);
  ctx.stroke();
  for (let lap = 1; lap < RACE_LAPS; lap++) {
    const tickX = stripX + (stripW * lap) / RACE_LAPS;
    ctx.beginPath();
    ctx.moveTo(tickX, stripY - 5);
    ctx.lineTo(tickX, stripY + 5);
    ctx.stroke();
  }
  const raceLength = state.track.length * RACE_LAPS;
  for (const car of order) {
    const frac = clamp(car.dist / raceLength, 0, 1);
    ctx.fillStyle = car.isPlayer ? '#ff7a1a' : 'rgba(245,240,230,0.75)';
    ctx.beginPath();
    ctx.arc(stripX + stripW * frac, stripY, car.isPlayer ? 5.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Corner callout, top centre, when the road actually bends.
  const name = sectionNameAt(state.track, player.dist + MAX_SPEED * 0.6);
  const here = sectionNameAt(state.track, player.dist);
  const callout = here || name;
  if (callout && state.mode === 'race') {
    ctx.textAlign = 'center';
    ctx.font = "bold 19px 'Arial Black', Arial, sans-serif";
    ctx.fillStyle = 'rgba(255,179,71,0.92)';
    ctx.fillText(`— ${callout.toUpperCase()} —`, width / 2, 42);
  }
}

// Centre announcements: countdown, GO, FINAL LAP, drift bonuses.
function drawMessage(ctx, state, width, height) {
  if (state.mode === 'countdown') {
    const n = Math.ceil(state.countdownT);
    const frac = state.countdownT - Math.floor(state.countdownT);
    for (let i = 0; i < 3; i++) {
      const lit = state.countdownT > 0 && i < 3 - n + 1 && n >= 1;
      ctx.fillStyle = lit || n === 0 ? '#e23b2e' : 'rgba(20,10,16,0.55)';
      ctx.beginPath();
      ctx.arc(width / 2 + (i - 1) * 74, 120, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,238,218,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = "bold 44px 'Arial Black', Arial, sans-serif";
    const scale = 1 + frac * 0.12;
    ctx.save();
    ctx.translate(width / 2, 210);
    ctx.scale(scale, scale);
    ctx.fillText(n >= 1 ? String(n) : 'GO!', 0, 0);
    ctx.restore();
    return;
  }
  if (state.goFlashT > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7ee787';
    ctx.font = "bold 72px 'Arial Black', Arial, sans-serif";
    ctx.fillText('GO!', width / 2, 210);
  }
  if (state.message && state.messageT > 0) {
    ctx.textAlign = 'center';
    const alpha = clamp(state.messageT / 0.6, 0, 1);
    ctx.fillStyle = `rgba(255,179,71,${alpha})`;
    ctx.font = "bold 40px 'Arial Black', Arial, sans-serif";
    ctx.fillText(state.message, width / 2, height * 0.30);
  }
}

// ---- screens ------------------------------------------------------------------------

function drawTitle(ctx, state, width, height) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(20,8,28,0.55)');
  grad.addColorStop(0.55, 'rgba(20,8,28,0.18)');
  grad.addColorStop(1, 'rgba(20,8,28,0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = "bold 26px 'Arial Black', Arial, sans-serif";
  ctx.fillText('E M B E R   C A N Y O N   G R A N D   P R I X', width / 2, 92);
  // One measured line, two colours: cream for DUSTLINE, red for GP.
  ctx.font = "bold 118px 'Arial Black', Arial, sans-serif";
  const nameW = ctx.measureText('DUSTLINE ').width;
  const gpW = ctx.measureText('GP').width;
  const titleX = width / 2 - (nameW + gpW) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffeeda';
  ctx.fillText('DUSTLINE ', titleX, 208);
  ctx.fillStyle = COLORS.rumbleRed;
  ctx.fillText('GP', titleX + nameW, 208);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText("SERPENT'S PASS · 3 LAPS · 8 CARS · ONE WINNER", width / 2, 258);
  if (Math.floor(state.menuTime * 1.6) % 2 === 0) {
    ctx.fillStyle = '#7ee787';
    ctx.font = "bold 30px 'Arial Black', Arial, sans-serif";
    ctx.fillText('PRESS ENTER TO RACE', width / 2, 392);
  }

  panel(ctx, width / 2 - 305, height - 218, 610, 118);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('↑ / W  accelerate        ↓ / S  brake        ← → / A D  steer', width / 2, height - 178);
  ctx.fillText('SPACE  drift to charge boost        SHIFT  burn boost', width / 2, height - 146);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('Brake before the Widow\'s Hairpin. The sand is slow and the walls are air.', width / 2, height - 118);
}

function drawResults(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(14,7,20,0.55)';
  ctx.fillRect(0, 0, width, height);
  const order = finalStandings(state.field);
  const playerPos = order.indexOf(state.player) + 1;
  const pw = 560;
  const ph = 396;
  const px = (width - pw) / 2;
  const py = 92;
  ctx.fillStyle = 'rgba(16,10,24,0.88)';
  rr(ctx, px, py, pw, ph, 14);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudAccent;
  ctx.lineWidth = 2;
  rr(ctx, px, py, pw, ph, 14);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = playerPos === 1 ? '#7ee787' : COLORS.hudText;
  ctx.font = "bold 44px 'Arial Black', Arial, sans-serif";
  ctx.fillText(playerPos === 1 ? 'VICTORY!' : `FINISH — ${ordinal(playerPos).toUpperCase()}`, width / 2, py + 58);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText(`Best lap ${formatTime(state.bestLap)} · Total ${formatTime(state.player.finishTime || state.raceTime)}`, width / 2, py + 86);

  ctx.font = 'bold 17px Arial, sans-serif';
  order.forEach((car, i) => {
    const y = py + 122 + i * 29;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,122,26,0.28)';
      rr(ctx, px + 14, y - 19, pw - 28, 25, 6);
      ctx.fill();
    }
    ctx.fillStyle = car.color;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, px + 30, y);
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText(`#${car.number}  ${car.driver}`, px + 66, y);
    ctx.textAlign = 'right';
    const label = car.finished
      ? (i === 0 ? formatTime(car.finishTime) : `+${(car.finishTime - order[0].finishTime).toFixed(1)}s`)
      : `${Math.round((car.dist / (state.track.length * RACE_LAPS)) * 100)}%`;
    ctx.fillText(label, px + pw - 30, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ee787';
  ctx.font = "bold 20px 'Arial Black', Arial, sans-serif";
  if (Math.floor(state.menuTime * 1.6) % 2 === 0) {
    ctx.fillText('ENTER — RACE AGAIN', width / 2, py + ph + 42);
  }
}

// ---- main entry ------------------------------------------------------------------------

export function renderGame(ctx, state, width, height) {
  drawScene(ctx, state, width, height);
  if (state.mode === 'title') {
    drawTitle(ctx, state, width, height);
    return;
  }
  drawHud(ctx, state, width, height);
  drawMessage(ctx, state, width, height);
  if (state.mode === 'finished') drawResults(ctx, state, width, height);
  if (state.mode === 'paused') {
    ctx.fillStyle = 'rgba(14,7,20,0.5)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = "bold 52px 'Arial Black', Arial, sans-serif";
    ctx.fillText('PAUSED', width / 2, height / 2);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('P — RESUME', width / 2, height / 2 + 44);
  }
  if (state.boosting) {
    // Speed lines streaking past while the boost burns.
    ctx.strokeStyle = 'rgba(255,238,218,0.28)';
    ctx.lineWidth = 2;
    const rng = makeRng(Math.floor(state.raceTime * 24));
    for (let i = 0; i < 10; i++) {
      const side = rng.chance(0.5) ? 0 : 1;
      const y = rng.range(60, height - 120);
      const len = rng.range(50, 150);
      const x = side === 0 ? rng.range(0, 130) : width - rng.range(0, 130) - len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
  }
}
