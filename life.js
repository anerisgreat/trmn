// life.js — Deterministic procedural life story generator.
// Same masterSeed → identical output on any platform (mulberry32 + splitmix32).

// ─── PRNG ─────────────────────────────────────────────────────────────────────

function splitmix32(h) {
  h = (h + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// Returns a mulberry32 RNG seeded from (masterSeed, day).
// Any day is independently reproducible — no need to simulate prior days.
export function makeRng(masterSeed, day) {
  let s = splitmix32((masterSeed >>> 0) ^ Math.imul(day | 0, 0x9e3779b9));
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── PACKED BUFFER LAYOUT ─────────────────────────────────────────────────────

export const DAYS   = 36501; // days 0–36500 (birth through age-100 cap)
export const FIELDS = 22;

export const F = Object.freeze({
  ALIVE: 0, HEALTH: 1, SICK: 2, DISABLED: 3, CHRONIC: 4,
  EDU: 5, IN_COLLEGE: 6, DROPOUT: 7,
  EMPLOYED: 8, JOB_TIER: 9, INCOME: 10, RETIRED: 11,
  IN_REL: 12, MARRIED: 13, EVER_DIV: 14, DIV_COUNT: 15, WIDOWED: 16,
  CHILDREN: 17, FRIENDS: 18, LONELY: 19, WEALTH: 20, DEBT: 21,
});

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function packState(buf, off, s) {
  buf[off + F.ALIVE]      = s.alive      ? 1 : 0;
  buf[off + F.HEALTH]     = s.health;
  buf[off + F.SICK]       = s.sick       ? 1 : 0;
  buf[off + F.DISABLED]   = s.disabled   ? 1 : 0;
  buf[off + F.CHRONIC]    = s.chronicDisease ? 1 : 0;
  buf[off + F.EDU]        = s.eduStage;
  buf[off + F.IN_COLLEGE] = s.inCollege  ? 1 : 0;
  buf[off + F.DROPOUT]    = s.collegeDropout ? 1 : 0;
  buf[off + F.EMPLOYED]   = s.employed   ? 1 : 0;
  buf[off + F.JOB_TIER]   = s.jobTier;
  buf[off + F.INCOME]     = s.incomeLevel;
  buf[off + F.RETIRED]    = s.retired    ? 1 : 0;
  buf[off + F.IN_REL]     = s.inRelationship ? 1 : 0;
  buf[off + F.MARRIED]    = s.married    ? 1 : 0;
  buf[off + F.EVER_DIV]   = s.everDivorced ? 1 : 0;
  buf[off + F.DIV_COUNT]  = s.divorceCount;
  buf[off + F.WIDOWED]    = s.widowed    ? 1 : 0;
  buf[off + F.CHILDREN]   = s.numChildren;
  buf[off + F.FRIENDS]    = s.friendCount;
  buf[off + F.LONELY]     = s.loneliness;
  buf[off + F.WEALTH]     = s.wealthLevel;
  buf[off + F.DEBT]       = s.debtLevel;
}

// Unpack a day from the typed-array buffer into a plain object.
export function getDay(buf, day) {
  const o = (day | 0) * FIELDS;
  return {
    alive:          buf[o + F.ALIVE]      === 1,
    health:         buf[o + F.HEALTH],
    sick:           buf[o + F.SICK]       === 1,
    disabled:       buf[o + F.DISABLED]   === 1,
    chronicDisease: buf[o + F.CHRONIC]    === 1,
    eduStage:       buf[o + F.EDU],
    inCollege:      buf[o + F.IN_COLLEGE] === 1,
    collegeDropout: buf[o + F.DROPOUT]    === 1,
    employed:       buf[o + F.EMPLOYED]   === 1,
    jobTier:        buf[o + F.JOB_TIER],
    incomeLevel:    buf[o + F.INCOME],
    retired:        buf[o + F.RETIRED]    === 1,
    inRelationship: buf[o + F.IN_REL]     === 1,
    married:        buf[o + F.MARRIED]    === 1,
    everDivorced:   buf[o + F.EVER_DIV]   === 1,
    divorceCount:   buf[o + F.DIV_COUNT],
    widowed:        buf[o + F.WIDOWED]    === 1,
    numChildren:    buf[o + F.CHILDREN],
    friendCount:    buf[o + F.FRIENDS],
    loneliness:     buf[o + F.LONELY],
    wealthLevel:    buf[o + F.WEALTH],
    debtLevel:      buf[o + F.DEBT],
  };
}

// ─── SCHEDULED EVENTS ─────────────────────────────────────────────────────────
// Deterministic — fire on exact day thresholds, no RNG.

const SCHEDULED = [
  {
    day: 0, id: 'birth',
    apply(s, t) { return { alive: true, health: 80 + t.baseHealth * 20, loneliness: 30 }; },
  },
  {
    day: 1826, id: 'kindergarten_start',   // ~age 5
    apply() { return { eduStage: 1 }; },
  },
  {
    day: 3652, id: 'primary_school_start', // ~age 10
    apply() { return { eduStage: 2 }; },
  },
  {
    day: 5113, id: 'middle_school_start',  // ~age 14
    apply() { return { eduStage: 3 }; },
  },
  {
    day: 6575, id: 'high_school_graduation', // ~age 18
    apply() { return { eduStage: 4 }; },
  },
  {
    day: 8036, id: 'college_graduation',   // ~age 22 (no-op if never enrolled)
    apply(s) {
      if (!s.inCollege) return {};
      return { eduStage: 6, inCollege: false };
    },
  },
  {
    day: 23725, id: 'mandatory_retirement', // ~age 65
    apply(s) {
      if (!s.employed) return {};
      return { employed: false, retired: true, incomeLevel: 0 };
    },
  },
  {
    day: 36500, id: 'death_cap',           // age 100 hard cap
    apply() { return { alive: false }; },
  },
];

// ─── RANDOM EVENT CATALOG ─────────────────────────────────────────────────────
// Ordered by priority: high-impact events first so they aren't crowded out by the
// 2-events-per-day cap.

const CATS = ['service', 'professional', 'trade', 'creative'];

const EVENTS = [

  // ── Death ────────────────────────────────────────────────────────────────────
  {
    id: 'premature_death', name: 'Premature Death', unique: true, category: 'death',
    prereqs(s)    { return s.alive && s.age >= 1; },
    weight(s, t) {
      // Gompertz-Makeham: near-zero until 40, sharp rise after 70.
      const af   = Math.max(0, (s.age - 40) / 60);
      const base = 0.000008 * Math.exp(af * 5);
      return Math.min(0.00003, base * (1 + (1 - s.health / 100) * 2) * (1 - t.resilience * 0.3));
    },
    apply() { return { alive: false }; },
  },

  // ── Disasters ────────────────────────────────────────────────────────────────
  {
    id: 'serious_accident', name: 'Serious Accident', unique: false, category: 'disaster',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.00005; },
    apply(s, t, rng) {
      return { health: Math.max(0, s.health - 35), disabled: s.disabled || rng() < 0.15 };
    },
  },
  {
    id: 'house_fire', name: 'House Fire', unique: false, category: 'disaster',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.00001; },
    apply(s)     { return { wealthLevel: Math.max(0, s.wealthLevel - 25) }; },
  },

  // ── Health ───────────────────────────────────────────────────────────────────
  {
    id: 'injury_serious', name: 'Serious Injury', unique: false, category: 'health',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.00008; },
    apply(s, t, rng) {
      return { health: Math.max(0, s.health - 25), disabled: s.disabled || rng() < 0.2 };
    },
  },
  {
    id: 'chronic_disease_onset', name: 'Chronic Disease', unique: true, category: 'health',
    prereqs(s)   { return s.alive && s.age >= 30; },
    weight(s)    { return 0.00003 * (s.age / 80); },
    apply(s)     { return { chronicDisease: true, health: Math.max(0, s.health - 15) }; },
  },
  {
    id: 'illness_acute', name: 'Acute Illness', unique: false, category: 'health',
    prereqs(s)   { return s.alive && !s.sick; },
    weight(s) {
      const doy    = s.day % 365;
      const winter = doy >= 300 || doy < 60;
      return 0.003 * (winter ? 1.5 : 1) * (s.age > 60 ? 1.3 : 1);
    },
    apply(s)     { return { sick: true, health: Math.max(0, s.health - 15) }; },
  },
  {
    id: 'illness_recovery', name: 'Recovery', unique: false, category: 'health',
    prereqs(s)   { return s.sick; },
    weight(s, t) { return 0.12 * (0.5 + t.resilience * 0.5); },
    apply(s)     { return { sick: false, health: Math.min(100, s.health + 8) }; },
  },
  {
    id: 'injury_minor', name: 'Minor Injury', unique: false, category: 'health',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.0005; },
    apply(s)     { return { health: Math.max(0, s.health - 8) }; },
  },
  {
    id: 'health_recovery_boost', name: 'Health Recovery', unique: false, category: 'health',
    prereqs(s)   { return s.alive && !s.sick && s.health < 70; },
    weight()     { return 0.002; },
    apply(s, t)  { return { health: Math.min(t.baseHealth * 100, s.health + 12) }; },
  },

  // ── Financial ────────────────────────────────────────────────────────────────
  {
    id: 'bankruptcy', name: 'Bankruptcy', unique: true, category: 'financial',
    prereqs(s)   { return s.alive && s.wealthLevel < 20 && s.debtLevel > 60; },
    weight()     { return 0.001; },
    apply()      { return { wealthLevel: 0, debtLevel: 80 }; },
  },
  {
    id: 'financial_windfall', name: 'Financial Windfall', unique: false, category: 'financial',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.0003; },
    apply(s)     { return { wealthLevel: Math.min(100, s.wealthLevel + 20) }; },
  },
  {
    id: 'financial_hardship', name: 'Financial Hardship', unique: false, category: 'financial',
    prereqs(s)   { return s.alive; },
    weight()     { return 0.0001; },
    apply(s) {
      return {
        wealthLevel: Math.max(0, s.wealthLevel - 20),
        debtLevel:   Math.min(100, s.debtLevel + 15),
      };
    },
  },

  // ── Relationships ────────────────────────────────────────────────────────────
  {
    id: 'partner_death', name: 'Partner Death', unique: true, category: 'relationship',
    prereqs(s)   { return s.alive && s.married && s.age >= 40; },
    weight(s)    { return 0.00002 * (s.age / 60); },
    apply(s) {
      return {
        widowed: true, married: false, inRelationship: false,
        loneliness: Math.min(100, s.loneliness + 40), health: Math.max(0, s.health - 10),
      };
    },
  },
  {
    id: 'divorce', name: 'Divorce', unique: false, category: 'relationship',
    prereqs(s)   { return s.alive && s.married; },
    weight(s)    { return 0.00001 + (s.everDivorced ? 0.00005 : 0); },
    apply(s) {
      return {
        married: false, inRelationship: false, everDivorced: true,
        divorceCount: s.divorceCount + 1,
        wealthLevel:  Math.max(0, s.wealthLevel - 15),
        loneliness:   Math.min(100, s.loneliness + 15),
      };
    },
  },
  {
    id: 'marry', name: 'Marriage', unique: false, category: 'relationship',
    prereqs(s)   { return s.alive && s.inRelationship && !s.married && s.age >= 18; },
    weight(s) {
      if (s.age < 20) return 0.0002;
      if (s.age < 30) return 0.0008;
      if (s.age < 45) return 0.0003;
      return 0.0001;
    },
    apply(s) { return { married: true, loneliness: Math.max(0, s.loneliness - 20) }; },
  },
  {
    id: 'meet_partner', name: 'Meet Partner', unique: false, category: 'relationship',
    prereqs(s)   { return s.alive && !s.inRelationship && !s.married && s.age >= 16; },
    weight(s, t) { return (1 - t.introversion) * 0.002; },
    apply(s)     { return { inRelationship: true, loneliness: Math.max(0, s.loneliness - 25) }; },
  },
  {
    id: 'breakup', name: 'Breakup', unique: false, category: 'relationship',
    prereqs(s)   { return s.alive && s.inRelationship && !s.married; },
    weight()     { return 0.0008; },
    apply(s)     { return { inRelationship: false, loneliness: Math.min(100, s.loneliness + 20) }; },
  },

  // ── Family ───────────────────────────────────────────────────────────────────
  {
    id: 'first_child', name: 'First Child', unique: true, category: 'family',
    prereqs(s)   { return s.alive && s.married && s.age >= 20 && s.age <= 42; },
    weight(s, t) { return 0.002 * (1 - t.introversion * 0.3); },
    apply(s) {
      return {
        numChildren: 1,
        wealthLevel: Math.max(0, s.wealthLevel - 8),
        loneliness:  Math.max(0, s.loneliness - 15),
      };
    },
  },
  {
    id: 'subsequent_child', name: 'Another Child', unique: false, category: 'family',
    prereqs(s)   { return s.alive && s.married && s.numChildren >= 1 && s.age <= 45; },
      weight(s)     { return 0.001 / (2 ** s.numChildren); },
    apply(s) {
      return { numChildren: s.numChildren + 1, wealthLevel: Math.max(0, s.wealthLevel - 5) };
    },
  },

  // ── Career ───────────────────────────────────────────────────────────────────
  {
    id: 'job_loss', name: 'Job Loss', unique: false, category: 'career',
    prereqs(s)   { return s.alive && s.employed && !s.retired; },
    weight()     { return 0.0003; },
    apply(s) {
      return { employed: false, incomeLevel: 0, loneliness: Math.min(100, s.loneliness + 15) };
    },
  },
  {
    id: 'college_enrollment', name: 'College Enrollment', unique: true, category: 'career',
    prereqs(s)   { return s.alive && s.age >= 17 && s.age <= 22 && s.eduStage === 4 && !s.inCollege; },
    weight(s, t) { return 0.3 + t.ambition * 0.4; },
    apply()      { return { inCollege: true, eduStage: 5, employed: false, incomeLevel: 0 }; },
  },
  {
    id: 'first_job', name: 'First Job', unique: true, category: 'career',
    prereqs(s)   { return s.alive && s.age >= 16 && s.eduStage >= 3 && !s.employed && !s.inCollege && !s.retired; },
    weight(s, t) { return 0.002 + t.ambition * 0.002; },
    apply(s, t, rng) {
      return {
        employed: true, jobTier: 1,
        jobCategory: CATS[Math.floor(rng() * CATS.length)],
        incomeLevel: 15 + rng() * 20,
      };
    },
  },
  {
    id: 'new_job', name: 'New Job', unique: false, category: 'career',
    prereqs(s)   { return s.alive && !s.employed && !s.retired && s.age >= 16 && s.age < 65; },
    weight(s, t) { return 0.001 + t.ambition * 0.001; },
    apply(s, t, rng) {
      const cat = s.jobCategory || CATS[Math.floor(rng() * CATS.length)];
      return {
        employed: true,
        jobTier: Math.max(1, s.jobTier - 1),
        jobCategory: cat,
        incomeLevel: Math.max(10, s.incomeLevel * 0.8 + rng() * 15),
      };
    },
  },
  {
    id: 'promotion', name: 'Promotion', unique: false, category: 'career',
    prereqs(s)   { return s.alive && s.employed && s.jobTier < 4; },
    weight(s, t) { return 0.0001 + t.ambition * 0.001; },
    apply(s) {
      return { jobTier: s.jobTier + 1, incomeLevel: Math.min(100, s.incomeLevel + 12) };
    },
  },
  {
    id: 'career_change', name: 'Career Change', unique: false, category: 'career',
    prereqs(s)   { return s.alive && s.employed && s.age <= 55; },
    weight()     { return 0.0002; },
    apply(s, t, rng) {
      return {
        jobCategory: CATS[Math.floor(rng() * CATS.length)],
        incomeLevel: Math.max(10, s.incomeLevel - 20),
        jobTier:     Math.max(1, s.jobTier - 1),
      };
    },
  },
  {
    id: 'business_success', name: 'Business Success', unique: true, category: 'career',
    prereqs(s, t){ return s.alive && s.employed && t.ambition > 0.7; },
    weight(s, t) { return t.ambition * 0.0001; },
    apply(s) {
      return {
        wealthLevel: Math.min(100, s.wealthLevel + 35),
        jobTier:     4,
        incomeLevel: Math.min(100, s.incomeLevel + 30),
      };
    },
  },

  // ── Social ───────────────────────────────────────────────────────────────────
  {
    id: 'gain_friend', name: 'New Friendship', unique: false, category: 'social',
    prereqs(s)   { return s.alive && s.friendCount < 30; },
    weight(s, t) { return (1 - t.introversion) * 0.003; },
    apply(s) {
      return { friendCount: s.friendCount + 1, loneliness: Math.max(0, s.loneliness - 5) };
    },
  },
  {
    id: 'lose_friend', name: 'Lost Friendship', unique: false, category: 'social',
    prereqs(s)   { return s.alive && s.friendCount > 0; },
    weight()     { return 0.001; },
    apply(s) {
      return { friendCount: s.friendCount - 1, loneliness: Math.min(100, s.loneliness + 5) };
    },
  },
  {
    id: 'move_city', name: 'Move to New City', unique: false, category: 'social',
    prereqs(s)   { return s.alive && s.age >= 18; },
    weight()     { return 0.0002; },
    apply(s) {
      return {
        friendCount: Math.max(0, s.friendCount - 5),
        loneliness:  Math.min(100, s.loneliness + 20),
      };
    },
  },
];

// ─── STATE HELPERS ────────────────────────────────────────────────────────────

function defaultState() {
  return {
    day: 0, age: 0, alive: false,
    health: 0, sick: false, disabled: false, chronicDisease: false,
    eduStage: 0, inCollege: false, collegeDropout: false,
    employed: false, jobTier: 0, jobCategory: '', incomeLevel: 0, retired: false,
    inRelationship: false, married: false, everDivorced: false,
    divorceCount: 0, widowed: false, numChildren: 0,
    friendCount: 0, loneliness: 50, wealthLevel: 10, debtLevel: 0,
    firedUniqueEvents: new Set(),
  };
}

function applyDrift(s, traits) {
  // Health: chronic disease drains; natural slow recovery when healthy
  if (s.chronicDisease) s.health -= 0.01;
  if (!s.sick && !s.disabled) s.health = Math.min(traits.baseHealth * 100, s.health + 0.005);
  s.health = clamp(s.health, 0, 100);

  // Loneliness: drifts toward an equilibrium influenced by social factors
  const eq = traits.introversion * 30
    + (1 - Math.min(s.friendCount, 20) / 20) * 40
    - (s.married  ? 20 : 0)
    - (s.employed ? 10 : 0);
  s.loneliness += (eq - s.loneliness) * 0.002;
  s.loneliness = clamp(s.loneliness, 0, 100);

  // Wealth: income builds it; unemployment slowly drains it; retirement holds steady
  if (s.employed) {
    s.wealthLevel = Math.min(100, s.wealthLevel + s.incomeLevel * 0.0002);
  } else if (!s.retired) {
    s.wealthLevel = Math.max(0, s.wealthLevel - 0.02);
  }
}

// ─── SIMULATION ───────────────────────────────────────────────────────────────

/**
 * Simulate a full life from masterSeed.
 *
 * @param {number} masterSeed - uint32 integer
 * @returns {{
 *   traits:   { sex:number, introversion:number, ambition:number, resilience:number, baseHealth:number },
 *   buf:      Float32Array,   // DAYS * FIELDS packed state; read with getDay()
 *   eventLog: Map<number, string[]>,  // day -> list of event ids that fired
 * }}
 */
export function simulateLife(masterSeed) {
  // Fixed-at-birth traits generated from a dedicated sub-seed (day = -1)
  const traitRng = makeRng(masterSeed, -1);
  const traits = {
    sex:          traitRng() < 0.5 ? 0 : 1,  // 0=female 1=male
    introversion: traitRng(),
    ambition:     traitRng(),
    resilience:   traitRng(),
    baseHealth:   traitRng(),
  };

  const buf      = new Float32Array(DAYS * FIELDS); // ~3.2MB; zero-initialized
  const eventLog = new Map();

  const s       = defaultState();
  let schedIdx  = 0;

  for (let d = 0; d < DAYS; d++) {
    // 1. Scheduled deterministic events
    while (schedIdx < SCHEDULED.length && SCHEDULED[schedIdx].day === d) {
      Object.assign(s, SCHEDULED[schedIdx].apply(s, traits));
      schedIdx++;
    }

    // Stop as soon as dead (catches death_cap at day 36500 and any in-loop death)
    if (!s.alive) break;

    // 2. Derived fields
    s.day = d;
    s.age = Math.floor(d / 365.25) | 0;

    // 3. Passive daily drift (no RNG)
    applyDrift(s, traits);

    // 4. Random events — cap 2 per day, evaluated in priority order
    const rng = makeRng(masterSeed, d);
    let fired = 0;
    for (const ev of EVENTS) {
      if (fired >= 2) break;
      if (ev.unique && s.firedUniqueEvents.has(ev.id)) continue;
      if (!ev.prereqs(s, traits)) continue;
      const w = ev.weight(s, traits);
      if (w > 0 && rng() < w) {
        Object.assign(s, ev.apply(s, traits, rng));
        if (ev.unique) s.firedUniqueEvents.add(ev.id);
        if (!eventLog.has(d)) eventLog.set(d, []);
        eventLog.get(d).push(ev.id);
        fired++;
        if (!s.alive) break; // death ends the day immediately
      }
    }

    // 5. Pack state for this day
    packState(buf, d * FIELDS, s);
  }

  return { traits, buf, eventLog };
}
