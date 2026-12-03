// The circuit: Serpent's Pass, a lap of Ember Canyon built from named
// sections (straights, sweepers, a hairpin, S-curves and a hill climb).
// The road is a list of segments; each carries a curve value, a height and
// at most one piece of roadside scenery.

import { SEGMENT_LENGTH, RUMBLE_LENGTH, TRACK_SEED } from './config.js';
import { makeRng, easeIn, easeInOut } from './random.js';

function makeSegment(index, curve, y) {
  return {
    index,
    curve,
    y,
    shade: Math.floor(index / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
    scenery: null,
    startLine: index === 0,
  };
}

class TrackBuilder {
  constructor() {
    this.segments = [];
    this.sections = [];
    this.lastY = 0;
  }

  addSegment(curve, y) {
    this.segments.push(makeSegment(this.segments.length, curve, y));
    this.lastY = y;
  }

  // One road section: curvature and height ease in, hold, then ease out,
  // so the car is never snapped sideways by a kink in the road.
  addRoad(enter, hold, leave, curve, dy, name) {
    const from = this.segments.length;
    const startY = this.lastY;
    const endY = startY + dy;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      this.addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n++) {
      this.addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n++) {
      this.addSegment(easeIn(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
    if (name) this.sections.push({ name, from, to: this.segments.length - 1 });
  }

  addStraight(length, name) {
    this.addRoad(length, length, length, 0, 0, name);
  }

  addHill(length, dy, name) {
    this.addRoad(length, length, length, 0, dy, name);
  }
}

// The named sections of Serpent's Pass, in driving order. Corner strength
// runs 0 (flat out) to 5 (the Widow's Hairpin: brake or visit the sand).
function laySections(builder) {
  builder.addStraight(22, 'Home Straight');
  builder.addRoad(30, 26, 30, 2, 0, 'Sunrise Sweep');
  builder.addRoad(12, 12, 12, 0, 0, null);
  builder.addRoad(34, 26, 34, -5, 14, "Widow's Hairpin");
  builder.addRoad(10, 10, 10, 0, 0, null);
  builder.addRoad(26, 18, 26, 3, 0, 'Twin Fangs');
  builder.addRoad(26, 18, 26, -3, 8, 'Twin Fangs');
  builder.addHill(34, 58, 'Mesa Climb');
  builder.addRoad(30, 22, 30, 2, -18, 'Crest Sweeper');
  builder.addRoad(30, 18, 30, -2, -66, 'Coyote Drop');
  builder.addStraight(30, 'Ember Straight');
  builder.addRoad(30, 22, 30, 4, 0, 'Dustline Bend');
  builder.addRoad(12, 12, 12, 0, 0, null);
}

// Roadside dressing: cacti, rocks, dead trees and corner boards, scattered
// with the track seed so every player races the same canyon. The grid area
// stays clear; the start gantry is implied by the start line itself.
function dressCanyon(segments) {
  const rng = makeRng(TRACK_SEED);
  for (let i = 8; i < segments.length; i++) {
    const segment = segments[i];
    const roll = rng.next();
    if (roll < 0.34) {
      const side = rng.chance(0.5) ? -1 : 1;
      const type = rng.pick(['cactus', 'cactus', 'rock', 'tree', 'rock']);
      segment.scenery = { type, offset: side * rng.range(2.1, 5.4) };
    } else if (roll < 0.40) {
      const side = rng.chance(0.5) ? -1 : 1;
      segment.scenery = { type: 'sign', offset: side * rng.range(1.7, 2.1) };
    }
  }
}

export function buildTrack() {
  const builder = new TrackBuilder();
  laySections(builder);
  dressCanyon(builder.segments);
  const segments = builder.segments;
  return {
    segments,
    totalSegments: segments.length,
    length: segments.length * SEGMENT_LENGTH,
    sections: builder.sections,
  };
}

export function segmentAt(track, position) {
  const wrapped = ((position % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / SEGMENT_LENGTH) % track.totalSegments];
}

export function segmentAtIndex(track, index) {
  const n = track.totalSegments;
  return track.segments[((index % n) + n) % n];
}

// Road height at an absolute distance, interpolated between segment joints.
export function roadYAt(track, position) {
  const segment = segmentAt(track, position);
  const next = segmentAtIndex(track, segment.index + 1);
  const frac = (((position % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  return segment.y + (next.y - segment.y) * frac;
}

// The strongest signed curve within the next `count` segments — what a
// driver (human or AI) is braking for.
export function sharpestCurveAhead(track, position, count) {
  const start = segmentAt(track, position).index;
  let sharpest = 0;
  for (let n = 0; n < count; n++) {
    const curve = segmentAtIndex(track, start + n).curve;
    if (Math.abs(curve) > Math.abs(sharpest)) sharpest = curve;
  }
  return sharpest;
}

// The name of the section a distance falls in, for the HUD's corner callouts.
export function sectionNameAt(track, position) {
  const index = segmentAt(track, position).index;
  for (const section of track.sections) {
    if (index >= section.from && index <= section.to) return section.name;
  }
  return null;
}
