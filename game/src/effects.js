// World-anchored particles: dust kicked up in the sand and on drifts,
// sparks when bodywork trades paint. Each particle sits at a track
// distance and lateral offset so the renderer can project it with the road.

const MAX_PARTICLES = 420;

export function createEffects() {
  return { particles: [] };
}

function push(fx, particle) {
  if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift();
  fx.particles.push(particle);
}

export function spawnDust(fx, dist, x, count) {
  for (let n = 0; n < count; n++) {
    push(fx, {
      type: 'dust',
      dist: dist - Math.random() * 60,
      x: x + (Math.random() - 0.5) * 0.22,
      height: Math.random() * 26,
      drift: (Math.random() - 0.5) * 0.12,
      rise: 26 + Math.random() * 40,
      size: 9 + Math.random() * 20,
      life: 0,
      ttl: 0.55 + Math.random() * 0.5,
    });
  }
}

export function spawnSparks(fx, dist, x, count) {
  for (let n = 0; n < count; n++) {
    push(fx, {
      type: 'spark',
      dist: dist + (Math.random() - 0.5) * 90,
      x: x + (Math.random() - 0.5) * 0.3,
      height: 8 + Math.random() * 30,
      drift: (Math.random() - 0.5) * 0.5,
      rise: -30 - Math.random() * 60,
      size: 2 + Math.random() * 3,
      life: 0,
      ttl: 0.3 + Math.random() * 0.3,
    });
  }
}

export function updateEffects(fx, dt) {
  const kept = [];
  for (const particle of fx.particles) {
    particle.life += dt;
    if (particle.life >= particle.ttl) continue;
    particle.height += particle.rise * dt;
    particle.x += particle.drift * dt;
    if (particle.type === 'dust') particle.size += 26 * dt;
    kept.push(particle);
  }
  fx.particles = kept;
}

export function clearEffects(fx) {
  fx.particles = [];
}
