import {
  computeBodyFatPercentile,
  computeFfmiPercentile,
  type BiologicalSex,
} from '../lib/populationNorms';

export type BenchmarkId =
  | 'casinoRoyale'
  | 'americanPsycho'
  | 'batmanBegins'
  | 'fightClub'
  | 'troyAchilles'
  | 'wolverineApex'
  | 'maverickPrime'
  | 'enterDragon'
  | 'kravitzLongevity'
  | 'warriorLean'
  | 'blackWidow'
  | 'hayekVitality'
  | 'bielAthletic'
  | 'berryPeak50'
  | 'anistonTone'
  | 'atomicBlonde';

export type FrameBand = 'compact' | 'medium' | 'tall';

export interface PhysiquePresetSpec {
  id: BenchmarkId;
  shortName: string;
  publicArchetypeName: string; // Trademark-safe commercial label if ever published on App Store
  label: string;
  actor: string;
  era: string;
  tagline: string;
  accent: string;
  refHeightM: number;
  frameBand: FrameBand;
  matureIcon?: boolean; // Inspiring 45-60+ proof-of-concept role model
  bfPct: number;
  targetFfmi: number;
  visceralFat: number;
  vo2max: number;
  sleepHours: number;
  deepHours: number;
  stepsDaily: number;
  signatureTraits: string[];
  trainingBias: string;
  genderHint: 'male' | 'female' | 'any';
}

export interface ComputedBenchmark extends PhysiquePresetSpec {
  heightM: number;
  weight: number;
  fatMass: number;
  muscleMass: number;
  ffm: number;
  ffmi: number;
  weeksEst: number;
}

export interface PresetFeasibilityEvaluation {
  preset: ComputedBenchmark;
  feasible: boolean;
  tier: 'highly_achievable' | 'ambitious' | 'stretch' | 'mismatch';
  badgeLabel: string;
  heightDiffCm: number;
  frameMatchLabel: string;
  reason: string;
  targetBfPercentile: number;
  targetFfmiPercentile: number;
  matchScore: number; // Higher = better physiological fit for sorting
}

export const PHYSIQUE_PRESETS: PhysiquePresetSpec[] = [
  // ======================== MALE CATALOG ========================
  {
    id: 'casinoRoyale',
    shortName: '007 Casino Royale',
    publicArchetypeName: 'Coastal Power',
    label: 'Casino Royale (2006) — Beach Scene',
    actor: 'Daniel Craig · James Bond',
    era: '2006 · Age 38',
    tagline: 'Thick upper traps, barrel chest, rugged arms & functional power',
    accent: 'sky',
    refHeightM: 1.78,
    frameBand: 'medium',
    bfPct: 11.0,
    targetFfmi: 22.8,
    visceralFat: 2.3,
    vo2max: 45,
    sleepHours: 7.5,
    deepHours: 1.35,
    stepsDaily: 10000,
    signatureTraits: ['Upper Chest & Traps', 'Thick Forearms & Arms', 'Athletic Power Core'],
    trainingBias: 'Heavy compounds (incline press, weighted dips, trap-bar pulls, farmer carries) + explosive intervals',
    genderHint: 'male',
  },
  {
    id: 'americanPsycho',
    shortName: 'American Psycho',
    publicArchetypeName: 'Razor Cut',
    label: 'American Psycho (2000)',
    actor: 'Christian Bale · Patrick Bateman',
    era: '2000 · Razor-Sharp Cut',
    tagline: 'Crisp abs, lean waist, symmetrical arms & surgical definition',
    accent: 'cyan',
    refHeightM: 1.83,
    frameBand: 'medium',
    bfPct: 10.5,
    targetFfmi: 21.4,
    visceralFat: 2.1,
    vo2max: 42,
    sleepHours: 7.5,
    deepHours: 1.3,
    stepsDaily: 10000,
    signatureTraits: ['Tight Waist & Abs', 'Balanced V-Taper', 'Lean Vascularity'],
    trainingBias: 'High-precision upper/lower hypertrophy, lateral delts, core conditioning & strict calorie control',
    genderHint: 'male',
  },
  {
    id: 'batmanBegins',
    shortName: 'Batman Begins',
    publicArchetypeName: 'Dense Athletic Power',
    label: 'Batman Begins (2005)',
    actor: 'Christian Bale · Bruce Wayne',
    era: '2005 · Dense Athletic Bulk',
    tagline: 'Broad shoulders, thick lats & commanding combat-ready presence',
    accent: 'emerald',
    refHeightM: 1.83,
    frameBand: 'tall',
    bfPct: 11.5,
    targetFfmi: 22.4,
    visceralFat: 2.4,
    vo2max: 44,
    sleepHours: 7.75,
    deepHours: 1.4,
    stepsDaily: 10000,
    signatureTraits: ['Wide Delts & Lats', 'Dense Chest & Back', 'Strong Posterior Chain'],
    trainingBias: 'Progressive overload 4-day split, heavy rows/pull-ups, trap bar deadlifts & lean recomp',
    genderHint: 'male',
  },
  {
    id: 'fightClub',
    shortName: 'Fight Club',
    publicArchetypeName: 'Ultra-Lean Wiry',
    label: 'Fight Club (1999)',
    actor: 'Brad Pitt · Tyler Durden',
    era: '1999 · Ultra-Shredded Wiry',
    tagline: 'Sub-9% body fat, razor obliques, lean athletic mobility',
    accent: 'amber',
    refHeightM: 1.80,
    frameBand: 'medium',
    bfPct: 8.5,
    targetFfmi: 20.3,
    visceralFat: 1.8,
    vo2max: 48,
    sleepHours: 7.5,
    deepHours: 1.3,
    stepsDaily: 12000,
    signatureTraits: ['Deep Oblique Cuts', 'Wiry Vascular Arms', 'High Conditioning'],
    trainingBias: 'Sustained caloric precision, high NEAT (12k steps), calisthenics + moderate hypertrophy',
    genderHint: 'male',
  },
  {
    id: 'troyAchilles',
    shortName: 'Troy · Achilles',
    publicArchetypeName: 'Classical Warrior',
    label: 'Troy (2004) — Achilles',
    actor: 'Brad Pitt · Age 40',
    era: '2004 · Greek Statue Proportions',
    tagline: 'Capped shoulders, chiseled chest, athletic legs & speed-strength',
    accent: 'orange',
    refHeightM: 1.80,
    frameBand: 'medium',
    bfPct: 10.0,
    targetFfmi: 21.9,
    visceralFat: 2.0,
    vo2max: 47,
    sleepHours: 7.5,
    deepHours: 1.35,
    stepsDaily: 11000,
    signatureTraits: ['3D Capped Delts', 'Classical Symmetry', 'Explosive Legs'],
    trainingBias: 'Athletic hypertrophy (incline press, pull-ups, split squats, lateral raises) + 4x4 conditioning',
    genderHint: 'male',
  },
  {
    id: 'wolverineApex',
    shortName: 'Wolverine Apex',
    publicArchetypeName: 'Ageless 45+ Density',
    label: 'The Wolverine (2013) — Longevity',
    actor: 'Hugh Jackman · Age 45–55',
    era: '2013+ · Ageless Power',
    tagline: 'Proof that peak density & vascularity are built in your 40s–50s',
    accent: 'violet',
    refHeightM: 1.88,
    frameBand: 'tall',
    matureIcon: true,
    bfPct: 9.5,
    targetFfmi: 22.6,
    visceralFat: 2.0,
    vo2max: 46,
    sleepHours: 8.0,
    deepHours: 1.45,
    stepsDaily: 10500,
    signatureTraits: ['Age-Defying Muscle', 'Forearm & Shoulder Density', 'Elite Recovery'],
    trainingBias: 'Joint-smart heavy lifting (RIR 1–2), strict 8h sleep discipline, high protein + Norwegian 4x4',
    genderHint: 'male',
  },
  {
    id: 'maverickPrime',
    shortName: 'Top Gun · Maverick',
    publicArchetypeName: 'Compact 50+ Vitality',
    label: 'Top Gun: Maverick (2022) — Age 59',
    actor: 'Tom Cruise · Age 59',
    era: '2022 · Compact Athletic',
    tagline: 'Compact athletic frame, strong shoulders & relentless stamina at ~60',
    accent: 'sky',
    refHeightM: 1.70,
    frameBand: 'compact',
    matureIcon: true,
    bfPct: 11.5,
    targetFfmi: 21.0,
    visceralFat: 2.2,
    vo2max: 46,
    sleepHours: 7.5,
    deepHours: 1.3,
    stepsDaily: 10500,
    signatureTraits: ['Compact Proportions', 'High Cardio Stamina', 'Sustainable Year-Round'],
    trainingBias: 'Balanced 3–4× full-body/upper-lower strength, outdoor sprints/cycling & steady lean nutrition',
    genderHint: 'male',
  },
  {
    id: 'enterDragon',
    shortName: 'Enter the Dragon',
    publicArchetypeName: 'Compact Speed & Cut',
    label: 'Enter the Dragon (1973)',
    actor: 'Bruce Lee · Martial Artist',
    era: '1973 · Compact Lean Power',
    tagline: 'Ultra-defined lats, forearms & pound-for-pound explosive athleticism',
    accent: 'amber',
    refHeightM: 1.72,
    frameBand: 'compact',
    bfPct: 8.5,
    targetFfmi: 20.6,
    visceralFat: 1.7,
    vo2max: 52,
    sleepHours: 7.5,
    deepHours: 1.35,
    stepsDaily: 11500,
    signatureTraits: ['Razor Lat Spread', 'Pound-for-Pound Strength', 'Elite VO2max'],
    trainingBias: 'Weighted pull-ups, dips, core conditioning, explosive cardio & clean caloric discipline',
    genderHint: 'male',
  },
  {
    id: 'kravitzLongevity',
    shortName: 'Ageless Lean 60+',
    publicArchetypeName: 'Silver Fox Lean',
    label: 'Ageless Vitality (Age 60)',
    actor: 'Lenny Kravitz · Age 60',
    era: '2024+ · Longevity Icon',
    tagline: 'Lean, sculpted, energetic physique proving 55–65 can look sharper than 30',
    accent: 'emerald',
    refHeightM: 1.75,
    frameBand: 'compact',
    matureIcon: true,
    bfPct: 11.0,
    targetFfmi: 21.1,
    visceralFat: 2.0,
    vo2max: 45,
    sleepHours: 7.75,
    deepHours: 1.35,
    stepsDaily: 10000,
    signatureTraits: ['Defined Midsection', 'Joint-Friendly Strength', 'High Energy & Posture'],
    trainingBias: 'Consistent 4× dumbbell/cable strength, high-protein whole foods & disciplined sleep',
    genderHint: 'male',
  },

  // ======================== FEMALE CATALOG ========================
  {
    id: 'warriorLean',
    shortName: 'T2 · Warrior Lean',
    publicArchetypeName: 'Sculpted Athletic Armor',
    label: 'Terminator 2 (1991) — Warrior Lean',
    actor: 'Linda Hamilton · Sarah Connor',
    era: '1991 · Athletic Strength',
    tagline: 'Defined shoulders & arms, elite VO2max, strong bone density',
    accent: 'rose',
    refHeightM: 1.68,
    frameBand: 'medium',
    bfPct: 18.0,
    targetFfmi: 17.8,
    visceralFat: 1.7,
    vo2max: 50,
    sleepHours: 7.75,
    deepHours: 1.4,
    stepsDaily: 11000,
    signatureTraits: ['Sculpted Delts & Arms', 'High Bone Density', 'Elite Aerobic Engine'],
    trainingBias: 'Pull-ups, incline presses, Romanian deadlifts, 2.0g/kg protein & Zone 2 endurance base',
    genderHint: 'female',
  },
  {
    id: 'blackWidow',
    shortName: 'Black Widow',
    publicArchetypeName: 'Compact Strong & Agile',
    label: 'Black Widow — Tactical Athletic',
    actor: 'Scarlett Johansson · Compact Power',
    era: '2012–2021 · Compact Athletic',
    tagline: 'Balanced hourglass strength, toned arms & athletic lower-body power',
    accent: 'rose',
    refHeightM: 1.60,
    frameBand: 'compact',
    bfPct: 19.5,
    targetFfmi: 17.3,
    visceralFat: 1.8,
    vo2max: 44,
    sleepHours: 7.75,
    deepHours: 1.35,
    stepsDaily: 10000,
    signatureTraits: ['Compact Athletic Proportions', 'Glute & Hamstring Strength', 'Sustainable Year-Round'],
    trainingBias: 'Hip thrusts, Romanian deadlifts, upper-body toning (rows/presses) & high-protein recomp',
    genderHint: 'female',
  },
  {
    id: 'hayekVitality',
    shortName: 'Compact Radiant 50+',
    publicArchetypeName: 'Compact Radiant Vitality',
    label: 'Compact Radiant Vitality (Age 55+)',
    actor: 'Salma Hayek · Petite Strength',
    era: '50+ · Natural Compact Curves',
    tagline: 'Strong, vibrant, healthy feminine proportions built for petite frames',
    accent: 'amber',
    refHeightM: 1.57,
    frameBand: 'compact',
    matureIcon: true,
    bfPct: 21.5,
    targetFfmi: 16.8,
    visceralFat: 1.9,
    vo2max: 41,
    sleepHours: 7.75,
    deepHours: 1.35,
    stepsDaily: 9500,
    signatureTraits: ['Petite-Frame Realistic', 'Bone & Joint Longevity', 'Zero Crash Dieting'],
    trainingBias: '3× progressive full-body strength, daily brisk walks, 1.8g/kg protein & deep sleep focus',
    genderHint: 'female',
  },
  {
    id: 'bielAthletic',
    shortName: 'Blade · Athletic',
    publicArchetypeName: 'High-Output Athlete',
    label: 'Blade: Trinity — Athletic Power',
    actor: 'Jessica Biel · Sculpted Athlete',
    era: '2004+ · Athletic Muscle',
    tagline: 'Crisp shoulder caps, athletic legs & high functional work capacity',
    accent: 'cyan',
    refHeightM: 1.70,
    frameBand: 'medium',
    bfPct: 17.5,
    targetFfmi: 18.0,
    visceralFat: 1.6,
    vo2max: 48,
    sleepHours: 7.75,
    deepHours: 1.4,
    stepsDaily: 11000,
    signatureTraits: ['Athletic Shoulders & Back', 'Strong Legs', 'High Metabolic Output'],
    trainingBias: '4× compound lifting (squats, RDLs, overhead press, rows) + 1× weekly sprint/4x4 conditioning',
    genderHint: 'female',
  },
  {
    id: 'berryPeak50',
    shortName: 'Ageless Fit 50+',
    publicArchetypeName: 'Ageless Lean 50+',
    label: 'Ageless Fitness Peak (Age 55+)',
    actor: 'Halle Berry · Age 55+',
    era: '50+ · Metabolic Mastery',
    tagline: 'Lean core, crisp muscle tone & high metabolic flexibility past 50',
    accent: 'violet',
    refHeightM: 1.65,
    frameBand: 'medium',
    matureIcon: true,
    bfPct: 19.0,
    targetFfmi: 17.1,
    visceralFat: 1.7,
    vo2max: 45,
    sleepHours: 8.0,
    deepHours: 1.4,
    stepsDaily: 10000,
    signatureTraits: ['Tight Midsection Past 50', 'High Protein & Fiber', 'Combat-Cardio Stamina'],
    trainingBias: 'Strength circuits + heavy lower/upper staples, boxing/Zone 2 cardio & blood-sugar stability',
    genderHint: 'female',
  },
  {
    id: 'anistonTone',
    shortName: 'Timeless Lean Tone',
    publicArchetypeName: 'Timeless Lean & Toned',
    label: 'Timeless Lean & Toned (Age 50+)',
    actor: 'Jennifer Aniston · Longevity Tone',
    era: '50+ · Sustainable Lean',
    tagline: 'Effortlessly lean, posture-strong, toned arms & lifelong sustainability',
    accent: 'emerald',
    refHeightM: 1.64,
    frameBand: 'compact',
    matureIcon: true,
    bfPct: 20.0,
    targetFfmi: 16.5,
    visceralFat: 1.8,
    vo2max: 42,
    sleepHours: 7.75,
    deepHours: 1.35,
    stepsDaily: 10000,
    signatureTraits: ['Toned Arms & Posture', 'Low-Stress Sustainable', 'High Longevity Balance'],
    trainingBias: '3× strength + Pilates/core stability, 10k daily steps & steady high-protein whole foods',
    genderHint: 'female',
  },
  {
    id: 'atomicBlonde',
    shortName: 'Atomic Blonde',
    publicArchetypeName: 'Tall Sculpted Lean',
    label: 'Atomic Blonde (2017) — Tall Lean',
    actor: 'Charlize Theron · Tall Combat Lean',
    era: '2017 · Tall Frame Athletic',
    tagline: 'Long, lean, sculpted athletic silhouette tailored for taller frames',
    accent: 'sky',
    refHeightM: 1.77,
    frameBand: 'tall',
    matureIcon: true,
    bfPct: 18.5,
    targetFfmi: 17.0,
    visceralFat: 1.7,
    vo2max: 46,
    sleepHours: 7.75,
    deepHours: 1.35,
    stepsDaily: 10500,
    signatureTraits: ['Tall-Frame Proportions', 'Sculpted Back & Shoulders', 'Agile Conditioning'],
    trainingBias: 'Full-range strength (pull-ups, lunges, RDLs, rows), Zone 2 endurance & 2.0g/kg protein',
    genderHint: 'female',
  },
];

/**
 * Scales any physique preset to the active client's exact height (m)
 * using physiological FFMI and target body fat percentage.
 */
export function computeBenchmarkForClient(
  presetId: BenchmarkId,
  clientHeightM: number,
  currentFatMass: number,
  currentMuscleMass: number,
  age = 40
): ComputedBenchmark {
  const spec = PHYSIQUE_PRESETS.find((p) => p.id === presetId) ?? PHYSIQUE_PRESETS[0];
  const ffm = Number((spec.targetFfmi * clientHeightM ** 2).toFixed(1));
  const weight = Number((ffm / (1 - spec.bfPct / 100)).toFixed(1));
  const fatMass = Number((weight - ffm).toFixed(1));
  const muscleMass = Number((ffm * 0.952).toFixed(1));

  const fatDelta = Math.max(0, currentFatMass - fatMass);
  const muscleDelta = Math.max(0, muscleMass - currentMuscleMass);
  // Age acts ONLY as a gentle recovery/timeline modifier — never a hard lockout
  const ageRateFactor = age >= 55 ? 0.85 : age >= 45 ? 0.92 : 1.0;
  const weeksForFat = fatDelta / (0.42 * (age >= 55 ? 0.92 : 1.0));
  const weeksForMuscle = muscleDelta / (0.095 * ageRateFactor);
  const weeksEst = Math.max(8, Math.min(78, Math.round(Math.max(weeksForFat, weeksForMuscle * 0.9))));

  return {
    ...spec,
    heightM: clientHeightM,
    weight,
    fatMass,
    muscleMass,
    ffm,
    ffmi: spec.targetFfmi,
    weeksEst,
  };
}

/**
 * Evaluates every physique preset for biological realism & frame compatibility
 * for a given user — filtering out frustrating height/skeletal mismatches while
 * keeping age as a soft timeline modifier rather than a hard wall.
 */
export function evaluatePresetsForUser(input: {
  sex: BiologicalSex;
  age: number;
  heightM: number;
  currentFatMassKg: number;
  currentMuscleMassKg: number;
  currentFfmi: number;
  includeOtherSex?: boolean;
}): PresetFeasibilityEvaluation[] {
  const { sex, age, heightM, currentFatMassKg, currentMuscleMassKg, currentFfmi, includeOtherSex = false } = input;
  const naturalCeiling = sex === 'female' ? 19.5 : 24.2;

  const pool = includeOtherSex
    ? PHYSIQUE_PRESETS
    : PHYSIQUE_PRESETS.filter((p) => p.genderHint === sex || p.genderHint === 'any');

  return pool
    .map((spec) => {
      const computed = computeBenchmarkForClient(
        spec.id,
        heightM,
        currentFatMassKg,
        currentMuscleMassKg,
        age
      );
      const heightDiffCm = Math.round(Math.abs(heightM - spec.refHeightM) * 100);
      const ffmiDelta = Number((spec.targetFfmi - currentFfmi).toFixed(2));
      const targetBfPercentile = computeBodyFatPercentile(sex, age, spec.bfPct);
      const targetFfmiPercentile = computeFfmiPercentile(sex, age, spec.targetFfmi);

      // Determine frame compatibility & feasibility tier
      let tier: PresetFeasibilityEvaluation['tier'] = 'highly_achievable';
      let feasible = true;
      let badgeLabel = 'Highly Achievable';
      let frameMatchLabel =
        heightDiffCm <= 8
          ? 'Exact Frame Match'
          : heightDiffCm <= 14
            ? 'Strong Frame Match'
            : heightDiffCm <= 18
              ? 'Height-Scaled Fit'
              : 'Different Height Frame';

      let reason = `Scales cleanly to ${Math.round(heightM * 100)} cm — realistic natural target in ~${computed.weeksEst} weeks.`;

      if (heightDiffCm > 18) {
        tier = 'mismatch';
        feasible = false;
        badgeLabel = 'Frame Mismatch';
        reason = `Reference frame is ${Math.round(spec.refHeightM * 100)} cm (${heightDiffCm} cm difference) — proportions won't match naturally.`;
      } else if (spec.targetFfmi > naturalCeiling || ffmiDelta > 2.8) {
        tier = 'stretch';
        feasible = true;
        badgeLabel = 'Multi-Year Project';
        reason = `Requires +${Math.max(0, ffmiDelta).toFixed(1)} FFMI lean gain (multi-year natural commitment).`;
      } else if (ffmiDelta > 1.3 || computed.weeksEst > 38) {
        tier = 'ambitious';
        feasible = true;
        badgeLabel = 'Ambitious (9–16 mo)';
        reason = `Very doable naturally with steady fat loss${ffmiDelta > 0.4 ? ` + ${Math.max(0, computed.muscleMass - currentMuscleMassKg).toFixed(1)} kg lean muscle` : ''}.`;
      }

      // Compute sorting fit score (best height match + achievable FFMI + bonus for 45+ icons if user is 45+)
      let matchScore = 100 - heightDiffCm * 2.2 - Math.max(0, ffmiDelta) * 14 - (tier === 'mismatch' ? 60 : 0);
      if (age >= 45 && spec.matureIcon) matchScore += 6;

      return {
        preset: computed,
        feasible,
        tier,
        badgeLabel,
        heightDiffCm,
        frameMatchLabel,
        reason,
        targetBfPercentile,
        targetFfmiPercentile,
        matchScore,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}
