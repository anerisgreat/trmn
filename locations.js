// locations.js — Deterministic per-location appearance properties.
// generateLocationProps(locationId, masterSeed, playerState, eventLog?)
//   → { wallColor: number, floorColor: number, conditionalMeshes: Set<string> }
//
// playerState fields: { age, wealthLevel, numChildren, jobTier, inCollege, retired, currentDay }
// conditionalMeshes: set of IF_<NAME> mesh names that should be visible in the loaded GLB scene.

import { makeRng } from './life.js';

const WALL_PALETTES = {
  home:       [0xd4c5a9, 0xb8c4d0, 0xc9d4b8, 0xe8d5c4, 0xd0c8d8],
  office:     [0xc8d0d8, 0xd8d0c8, 0xe0e0e0],
  school:     [0xd8e8d0, 0xe8d8c0, 0xd0d8e8],
  university: [0xd4ccc0, 0xc8d0cc, 0xe0d8cc],
  dorm:       [0xd8d0c8, 0xc8ccd8, 0xd0d8c8],
  default:    [0xd0d0d0, 0xc8ccc8, 0xd4d0cc],
};

const FLOOR_PALETTES = {
  home:       [0x8b6f47, 0x9e8a6a, 0xa09070, 0x7a7060],
  office:     [0x808080, 0x909090, 0x6a7a6a],
  school:     [0x707878, 0x6a7a70, 0x787070],
  university: [0x686060, 0x70686a, 0x787068],
  default:    [0x787878, 0x707070, 0x686868],
};

function palettePick(rng, map, locationId) {
  const category = locationId.split('/')[0];
  const palette = map[category] || map.default;
  return palette[(rng() * palette.length) | 0];
}

function countMoves(eventLog, upToDay) {
  let n = 0;
  for (const [day, evs] of eventLog) {
    if (day > upToDay) continue;
    for (const e of evs) if (e.id === 'move_city') n++;
  }
  return n;
}

// Stable per-location PRNG offset, well outside life (0–36500) and schedule (50000+) ranges.
function rngOffset(locationId, masterSeed, playerState, eventLog) {
  if (locationId.startsWith('home')) {
    const moves = eventLog ? countMoves(eventLog, playerState.currentDay ?? 0) : 0;
    return 200000 + moves;
  }
  if (locationId.startsWith('office'))     return 300000;
  if (locationId.startsWith('school'))     return 301000;
  if (locationId.startsWith('university') || locationId.startsWith('dorm')) return 302000;
  // Hash remaining location IDs into 303000–399999
  let h = 0;
  for (let i = 0; i < locationId.length; i++) h = (Math.imul(h, 31) + locationId.charCodeAt(i)) | 0;
  return 303000 + (Math.abs(h) % 97000);
}

// Returns the set of IF_<NAME> mesh names that should be visible.
function resolveConditionalMeshes(locationId, { age, numChildren, wealthLevel, jobTier }) {
  const v = new Set();

  if (locationId === 'home/bedroom') {
    if (age < 3)              v.add('IF_CRIB');
    else if (age < 13)        v.add('IF_CHILD_BED');
    else                      v.add('IF_ADULT_BED');
    v.add(wealthLevel > 70 ? 'IF_TV_LARGE' : 'IF_TV_SMALL');
  }

  if (locationId === 'home/children_room') {
    if (numChildren > 0)  { v.add('IF_CRIB'); v.add('IF_CHILD_TOYS'); }
  }

  if (locationId === 'home/living_room') {
    v.add(wealthLevel > 70 ? 'IF_TV_LARGE' : 'IF_TV_SMALL');
    v.add(wealthLevel > 50 ? 'IF_SOFA_NICE' : 'IF_SOFA_BASIC');
  }

  if (locationId === 'office' || locationId === 'office/conference') {
    v.add(jobTier >= 3 ? 'IF_EXEC_DESK' : 'IF_BASIC_DESK');
  }

  if (locationId === 'dorm/room') {
    v.add('IF_DORM_BED');
    v.add('IF_STUDY_LAMP');
  }

  return v;
}

export function generateLocationProps(locationId, masterSeed, playerState, eventLog) {
  const rng = makeRng(masterSeed, rngOffset(locationId, masterSeed, playerState, eventLog));
  return {
    wallColor:         palettePick(rng, WALL_PALETTES, locationId),
    floorColor:        palettePick(rng, FLOOR_PALETTES, locationId),
    conditionalMeshes: resolveConditionalMeshes(locationId, playerState),
  };
}
