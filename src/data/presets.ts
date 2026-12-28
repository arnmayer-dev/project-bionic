export type BenchmarkId =
  | 'casinoRoyale'
  | 'americanPsycho'
  | 'batmanBegins'
  | 'fightClub'
  | 'troyAchilles'
  | 'wolverineApex'
  | 'warriorLean';

export interface PhysiquePresetSpec {
  id: BenchmarkId;
  shortName: string;
  label: string;
  actor: string;
  era: string;
  tagline: string;
  accent: string; // tailwind accent key
  refHeightM: number;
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

export const PHYSIQUE_PRESETS: PhysiquePresetSpec[] = [
  {
    id: 'casinoRoyale',
    shortName: '007 Casino Royale',
    label: 'Casino Royale (2006) — Beach Scene',
    actor: 'Daniel Craig · James Bond',
    era: '2006 · Bahamas Emergence',
    tagline: 'Thick upper traps, barrel chest, rugged arms & functional power',
    accent: 'sky',
    refHeightM: 1.78,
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
    label: 'American Psycho (2000)',
    actor: 'Christian Bale · Patrick Bateman',
    era: '2000 · Razor-Sharp Cut',
    tagline: 'Crisp abs, lean waist, symmetrical arms & surgical definition',
    accent: 'cyan',
    refHeightM: 1.83,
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
    label: 'Batman Begins (2005)',
    actor: 'Christian Bale · Bruce Wayne',
    era: '2005 · Dense Athletic Bulk',
    tagline: 'Broad shoulders, thick lats & commanding combat-ready presence',
    accent: 'emerald',
    refHeightM: 1.83,
    bfPct: 11.5,
    targetFfmi: 22.4,
    visceralFat: 2.4,
    vo2max: 44,
    sleepHours: 7.75,
    deepHours: 1.4,
    stepsDaily: 10000,
    signatureTraits: ['Wide Delts & Lats', 'Dense Chest & Back', 'Strong Posterior Chain'],
    trainingBias: 'Progressive overload 4-day split, heavy rows/pull-ups, trap bar deadlifts & lean recomp surplus',
    genderHint: 'male',
  },
  {
    id: 'fightClub',
    shortName: 'Fight Club',
    label: 'Fight Club (1999)',
    actor: 'Brad Pitt · Tyler Durden',
    era: '1999 · Ultra-Shredded Wiry',
    tagline: 'Sub-9% body fat, razor obliques, lean athletic mobility',
    accent: 'amber',
    refHeightM: 1.80,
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
    label: 'Troy (2004) — Achilles',
    actor: 'Brad Pitt · Classical Warrior',
    era: '2004 · Greek Statue Proportions',
    tagline: 'Capped shoulders, chiseled chest, athletic legs & speed-strength',
    accent: 'orange',
    refHeightM: 1.80,
    bfPct: 10.0,
    targetFfmi: 21.9,
    visceralFat: 2.0,
    vo2max: 47,
    sleepHours: 7.5,
    deepHours: 1.35,
    stepsDaily: 11000,
    signatureTraits: ['3D Capped Delts', 'Classical Symmetry', 'Explosive Legs'],
    trainingBias: 'Athletic hypertrophy (incline press, pull-ups, split squats, lateral raises) + sprint/4x4 conditioning',
    genderHint: 'male',
  },
  {
    id: 'wolverineApex',
    shortName: 'Wolverine Apex',
    label: 'The Wolverine (2013) — Longevity',
    actor: 'Hugh Jackman · Age 45+ Peak',
    era: '2013 · Ageless Power',
    tagline: 'Proof that peak density & vascularity are built in your 40s–50s',
    accent: 'violet',
    refHeightM: 1.88,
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
    id: 'warriorLean',
    shortName: 'T2 · Warrior Lean',
    label: 'Terminator 2 (1991) — Warrior Lean',
    actor: 'Linda Hamilton · Sarah Connor',
    era: '1991 · Sculpted Athletic Armor',
    tagline: 'Defined shoulders & arms, elite VO2max, strong bone density',
    accent: 'rose',
    refHeightM: 1.68,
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
];

/**
 * Scales any iconic physique preset to the active client's exact height (m)
 * using physiological FFMI and target body fat percentage.
 */
export function computeBenchmarkForClient(
  presetId: BenchmarkId,
  clientHeightM: number,
  currentFatMass: number,
  currentMuscleMass: number
): ComputedBenchmark {
  const spec = PHYSIQUE_PRESETS.find((p) => p.id === presetId) ?? PHYSIQUE_PRESETS[0];
  const ffm = Number((spec.targetFfmi * (clientHeightM ** 2)).toFixed(1));
  const weight = Number((ffm / (1 - spec.bfPct / 100)).toFixed(1));
  const fatMass = Number((weight - ffm).toFixed(1));
  // Bone + non-muscle lean mass is ~4.7% of FFM on Withings Body Scan
  const muscleMass = Number((ffm * 0.952).toFixed(1));

  // Realistic timeline estimate (weeks) based on fat to lose + muscle to build
  const fatDelta = Math.max(0, currentFatMass - fatMass);
  const muscleDelta = Math.max(0, muscleMass - currentMuscleMass);
  const weeksForFat = fatDelta / 0.42; // ~0.42 kg/wk sustainable cut
  const weeksForMuscle = muscleDelta / 0.095; // lean recomp/hypertrophy rate
  const weeksEst = Math.max(8, Math.min(64, Math.round(Math.max(weeksForFat, weeksForMuscle * 0.85))));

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
