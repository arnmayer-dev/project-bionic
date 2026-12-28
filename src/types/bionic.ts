import demoDbRaw from '../data/demo_clients.json';
import { privateClient } from '@private-client';
import type { BenchmarkId, ComputedBenchmark } from '../data/presets';

export type { BenchmarkId, ComputedBenchmark as Benchmark };

export interface SegmentData {
  muscle: number;
  fat: number;
  ffm: number;
  bfPct: number;
}

export interface SegmentSnapshot {
  datetime: string;
  date: string;
  segments: {
    Torso: SegmentData;
    'Left Arm': SegmentData;
    'Right Arm': SegmentData;
    'Left leg': SegmentData;
    'Right leg': SegmentData;
  };
}

export interface PillarScore {
  pillar: string;
  current: number;
  peak: number;
  target: number;
  detail: string;
}

export interface DiagnosticItem {
  severity: 'critical' | 'warning' | 'clinical';
  title: string;
  metric: string;
  detail: string;
  action: string;
  targetTab: string;
}

export interface ClientDataset {
  clientId: string;
  isDemo: boolean;
  archetype: string;
  headline: string;
  narrative: string;
  defaultBenchmark: BenchmarkId;
  diagnostics: DiagnosticItem[];
  generatedAt: string;
  profile: {
    name: string;
    firstName: string;
    dob: string;
    age: number;
    gender: string;
    heightM: number;
    heightCm: number;
    dataSpan: string;
    totalWeighIns: number;
    totalSleepNights: number;
    totalActivities: number;
    totalStepDays: number;
  };
  snapshots: {
    current: {
      date: string;
      datetime: string;
      weight: number;
      fatMass: number;
      bfPct: number;
      muscleMass: number;
      boneMass: number;
      hydration: number;
      ffm: number;
      ffmi: number;
      visceralFat: number;
      metabolicAge: number;
      vascularAge: number;
      nerveHealth: number;
      nerveLeft: number;
      nerveRight: number;
      bmr: number;
      ecw: number;
      icw: number;
      pwv: number;
      bpSystolic: number;
      bpDiastolic: number;
      vo2max: number;
      vo2Date: string;
      sleepHours: number;
      deepHours: number;
      remHours: number;
      sleepHr: number;
      hrv: number;
      snoreMin: number;
      standingHr: number;
      lastStepDate: string;
      blackoutDays: number;
      bionicScore: number;
    };
    peak: {
      date: string;
      datetime: string;
      weight: number;
      fatMass: number;
      bfPct: number;
      muscleMass: number;
      ffm: number;
      ffmi: number;
      visceralFat: number;
      metabolicAge: number;
      vascularAge: number;
      nerveHealth: number;
      bmr: number;
      sleepHours: number;
      deepHours: number;
      remHours: number;
      sleepHr: number;
      stepsAvg: number;
      bionicScore: number;
    };
    allTime: {
      maxWeight: { date: string; weight: number };
      minWeight: { date: string; weight: number };
      maxMuscle: { date: string; muscleMass: number };
      avg2026Sleep: number;
      avg2026Deep: number;
      avg2026Hrv: number;
      afibReadings: Record<string, number>;
    };
  };
  pillars: PillarScore[];
  segmental: {
    current: SegmentSnapshot;
    peak: SegmentSnapshot;
    baseline: SegmentSnapshot;
  };
  series: {
    bodyCompMonthly: Array<{
      month: string;
      count: number;
      weight: number | null;
      minWeight: number;
      maxWeight: number;
      bfPct: number | null;
      fatMass: number | null;
      muscleMass: number | null;
      ffm: number | null;
      ffmi: number | null;
    }>;
    bodyCompRecentDaily: Array<{
      date: string;
      weight: number | null;
      bfPct: number | null;
      fatMass: number | null;
      muscleMass: number | null;
      ffm: number | null;
      ffmi: number | null;
    }>;
    biometricsMonthly: Array<{
      month: string;
      visceralFat: number | null;
      metabolicAge: number | null;
      vascularAge: number | null;
      nerveHealth: number | null;
      nerveLeft: number | null;
      nerveRight: number | null;
      bmr: number | null;
      ecw: number | null;
      icw: number | null;
      pwv: number | null;
      standingHr: number | null;
    }>;
    sleepMonthly: Array<{
      month: string;
      nights: number;
      total: number | null;
      deep: number | null;
      rem: number | null;
      light: number | null;
      awake: number | null;
      wakes: number | null;
      snoreMin: number | null;
      avgHr: number | null;
      efficiency: number | null;
      bedHour: number | null;
      hrv: number | null;
      respRate: number | null;
    }>;
    sleepRecent90: Array<{
      date: string;
      start: string;
      total: number;
      light: number;
      deep: number;
      rem: number;
      awake: number;
      wakes: number;
      snoreMin: number;
      avgHr: number | null;
      minHr: number | null;
      bedHour: number | null;
      efficiency: number | null;
      hrv: number | null;
    }>;
    bpMonthly: Array<{
      month: string;
      systolic: number | null;
      diastolic: number | null;
      count: number;
    }>;
    vo2Monthly: Array<{
      month: string;
      value: number | null;
    }>;
    stepsMonthly: Array<{
      month: string;
      avg: number;
      days: number;
      blackout?: boolean;
    }>;
    stepsYearly: Array<{
      year: string;
      avg: number;
      days: number;
    }>;
    activitiesYearly: Array<{
      year: string;
      walking: number;
      cycling: number;
      weights: number;
      running: number;
      other: number;
    }>;
    workoutsRecent: Array<{
      date: string;
      time: string;
      hour: number | null;
      type: string;
      durationMin: number;
      calories: number;
      hrAvg: number | null;
    }>;
    workoutHours: Array<{
      hour: number;
      count: number;
    }>;
  };
}

export const demoClients: ClientDataset[] = (demoDbRaw as unknown as { clients: ClientDataset[] }).clients;

export const initialClients: ClientDataset[] = privateClient
  ? [privateClient, ...demoClients]
  : demoClients;

export const isPrivateBuild: boolean = Boolean(privateClient);

/**
 * Generates a full synthetic client profile in-browser when a user adds a new client to the sham DB.
 */
export function synthesizeNewClient(input: {
  name: string;
  age: number;
  gender: 'male' | 'female';
  heightM: number;
  weight: number;
  bfPct: number;
  sleepHours: number;
  vo2max: number;
  defaultBenchmark: BenchmarkId;
}): ClientDataset {
  // Clone Marcus Vance as structural template and recalibrate every curve & segment
  const base = JSON.parse(JSON.stringify(demoClients[0])) as ClientDataset;
  const fatMass = Number(((input.weight * input.bfPct) / 100).toFixed(2));
  const ffm = Number((input.weight - fatMass).toFixed(2));
  const muscleMass = Number((ffm * 0.95).toFixed(2));
  const ffmi = Number((ffm / (input.heightM ** 2)).toFixed(2));
  const bmr = Math.round(370 + 21.6 * ffm);
  const deepHours = Number(Math.max(0.45, Math.min(1.5, input.sleepHours * 0.14)).toFixed(2));
  const scoreLean = Math.max(20, Math.min(95, Math.round(100 - (input.bfPct - 11) * 4.1)));
  const scoreMus = Math.max(40, Math.min(96, Math.round(45 + (ffmi - 17.5) * 12)));
  const scoreSlp = Math.max(30, Math.min(96, Math.round((input.sleepHours / 7.5) * 90)));
  const scoreCardio = Math.max(35, Math.min(96, Math.round((input.vo2max / 48) * 90)));
  const bionicScore = Math.round((scoreLean + scoreMus + scoreSlp + scoreCardio + 55) / 5);

  const id = `custom-${Date.now()}`;
  const wtDelta = input.weight - base.snapshots.current.weight;
  const bfDelta = input.bfPct - base.snapshots.current.bfPct;
  const musDelta = muscleMass - base.snapshots.current.muscleMass;

  base.clientId = id;
  base.isDemo = true;
  base.archetype = 'Custom Roster Profile';
  base.defaultBenchmark = input.defaultBenchmark;
  base.headline = `Custom biometric profile initialized — ${input.weight} kg at ${input.bfPct}% BF.`;
  base.narrative = `Calibrated for ${input.name} (${input.age}${input.gender[0].toUpperCase()} · ${input.heightM}m) with measured FFMI ${ffmi} and estimated BMR ${bmr} kcal/day. Adjust Target Physique presets above to simulate custom timelines.`;

  base.profile = {
    ...base.profile,
    name: input.name,
    firstName: input.name.split(' ')[0],
    age: input.age,
    gender: input.gender,
    heightM: input.heightM,
    heightCm: Math.round(input.heightM * 100),
    totalWeighIns: 142,
    totalSleepNights: 210,
    totalActivities: 185,
  };

  base.snapshots.current = {
    ...base.snapshots.current,
    weight: input.weight,
    fatMass,
    bfPct: input.bfPct,
    muscleMass,
    ffm,
    ffmi,
    bmr,
    vo2max: input.vo2max,
    sleepHours: input.sleepHours,
    deepHours,
    metabolicAge: Math.max(20, input.age + (input.bfPct > 22 ? 3 : -2)),
    vascularAge: Math.max(20, input.age + (input.vo2max < 36 ? 2 : -3)),
    nerveHealth: 72,
    nerveLeft: 73,
    nerveRight: 71,
    blackoutDays: 0,
    bionicScore,
  };

  base.snapshots.peak = {
    ...base.snapshots.peak,
    weight: Number((input.weight - 3.2).toFixed(1)),
    bfPct: Number(Math.max(10, input.bfPct - 3.5).toFixed(1)),
    muscleMass: Number((muscleMass + 1.1).toFixed(1)),
    bionicScore: Math.min(95, bionicScore + 14),
  };

  base.pillars = [
    { pillar: 'Leanness', current: scoreLean, peak: Math.min(95, scoreLean + 16), target: 95, detail: `${input.bfPct}% BF` },
    { pillar: 'Lean Muscle', current: scoreMus, peak: Math.min(96, scoreMus + 8), target: 95, detail: `FFMI ${ffmi} (${muscleMass} kg)` },
    { pillar: 'Sleep & Deep', current: scoreSlp, peak: Math.min(96, scoreSlp + 12), target: 95, detail: `${input.sleepHours}h / ${Math.round(deepHours * 60)}m deep` },
    { pillar: 'Cardio & VO2', current: scoreCardio, peak: Math.min(96, scoreCardio + 10), target: 92, detail: `VO2max ${input.vo2max}` },
    { pillar: 'Consistency', current: 55, peak: 82, target: 95, detail: 'Active onboarding baseline' },
  ];

  // Shift body comp curves cleanly to match new client's weight/bf/muscle
  base.series.bodyCompMonthly = base.series.bodyCompMonthly.map((m) => ({
    ...m,
    weight: m.weight !== null ? Number((m.weight + wtDelta).toFixed(1)) : null,
    bfPct: m.bfPct !== null ? Number(Math.max(7, m.bfPct + bfDelta).toFixed(1)) : null,
    muscleMass: m.muscleMass !== null ? Number(Math.max(25, m.muscleMass + musDelta).toFixed(1)) : null,
  }));
  base.series.bodyCompRecentDaily = base.series.bodyCompRecentDaily.map((d) => ({
    ...d,
    weight: d.weight !== null ? Number((d.weight + wtDelta).toFixed(1)) : null,
    bfPct: d.bfPct !== null ? Number(Math.max(7, d.bfPct + bfDelta).toFixed(1)) : null,
    muscleMass: d.muscleMass !== null ? Number(Math.max(25, d.muscleMass + musDelta).toFixed(1)) : null,
  }));

  // Recalibrate segmental scan
  const scaleSeg = (mShare: number, fShare: number) => {
    const m = Number((muscleMass * mShare).toFixed(1));
    const f = Number((fatMass * fShare).toFixed(1));
    const sFfm = Number((m * 1.05).toFixed(1));
    return { muscle: m, fat: f, ffm: sFfm, bfPct: Number(((f / (sFfm + f)) * 100).toFixed(1)) };
  };
  base.segmental.current.segments = {
    Torso: scaleSeg(0.54, 0.61),
    'Left Arm': scaleSeg(0.062, 0.048),
    'Right Arm': scaleSeg(0.066, 0.047),
    'Left leg': scaleSeg(0.163, 0.15),
    'Right leg': scaleSeg(0.169, 0.145),
  };

  base.diagnostics = [
    {
      severity: input.bfPct > 20 ? 'critical' : 'warning',
      title: 'Body Composition Baseline',
      metric: `${input.weight} kg · ${input.bfPct}% BF`,
      detail: `Current fat mass sits at ${fatMass} kg with ${muscleMass} kg lean muscle (FFMI ${ffmi}). Use the Body Scan Simulator to map your exact weekly deficit.`,
      action: 'Open Simulator',
      targetTab: 'body',
    },
    {
      severity: input.sleepHours < 6.5 ? 'critical' : 'warning',
      title: 'Recovery & Deep Sleep Window',
      metric: `${input.sleepHours}h / night`,
      detail: `Estimated ${Math.round(deepHours * 60)} min deep sleep. Protecting 7.5h sleep is the highest-ROI lever for muscle retention during a cut.`,
      action: 'Open Sleep Lab',
      targetTab: 'sleep',
    },
    {
      severity: input.vo2max < 36 ? 'warning' : 'clinical',
      title: 'Aerobic Engine Baseline',
      metric: `VO2max ${input.vo2max}`,
      detail: `Pair 2x Zone 2 sessions with 1x weekly Norwegian 4×4 interval block to drive VO2max into the top longevity decile.`,
      action: 'Cardio Telemetry',
      targetTab: 'cardio',
    },
  ];

  return base;
}
