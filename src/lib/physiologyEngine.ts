import type { ClientDataset, Benchmark } from '../types/bionic';

export interface DailyBodyCompWithTrend {
  date: string;
  weight: number | null;
  trendWeight: number | null;
  bfPct: number | null;
  trendBfPct: number | null;
  fatMass: number | null;
  muscleMass: number | null;
  ffm: number | null;
  ffmi: number | null;
}

export interface BodyCompTrendSummary {
  rawWeightKg: number;
  trendWeightKg: number;
  scaleNoiseKg: number; // raw - trend (+ = water/glycogen retention, - = dry low)
  trendBfPct: number;
  trendFatMassKg: number;
  trendFfmKg: number;
  trendMuscleMassKg: number;
  trendFfmi: number;
  weeklyWeightRateKg: number | null; // kg/week over recent 14-28d window
  weeklyFatRateKg: number | null;
  impliedDailyBalanceKcal: number | null; // negative = deficit, positive = surplus
  sampleDaysUsed: number;
  seriesWithTrend: DailyBodyCompWithTrend[];
}

export interface ReadinessSignal {
  label: string;
  currentText: string;
  baselineText: string;
  zScore: number | null;
  status: 'good' | 'neutral' | 'caution';
}

export interface DailyReadinessSummary {
  score: number; // 0-100
  tier: 'PRIME' | 'STEADY' | 'RECOVERY';
  headline: string;
  trainingDirective: string;
  signals: ReadinessSignal[];
  hrvBaseline30d: number | null;
  sleepBaseline30d: number | null;
  deepBaseline30d: number | null;
  rhrBaseline30d: number | null;
}

export interface HallForbesWeekPoint {
  week: number;
  label: string;
  weight: number;
  bfPct: number;
  fatMass: number;
  muscle: number;
  ffm: number;
  ffmi: number;
  tdee: number;
  dailyIntake: number;
}

export interface HallForbesSimulationResult {
  baselineTdee: number;
  initialDailyIntake: number;
  proteinPerKgFfm: number;
  projectedWeeklyFatLossKg: number;
  metabolicAdaptationKcal: number;
  etaWeek: number | null;
  week12: HallForbesWeekPoint;
  week26: HallForbesWeekPoint;
  week52: HallForbesWeekPoint;
  weeks: HallForbesWeekPoint[];
  kgDomain: [number, number];
}

export interface BottleneckLever {
  rank: number;
  category: 'nutrition' | 'training' | 'sleep' | 'cardio' | 'activity';
  title: string;
  impactScore: number; // 0-100 priority
  currentMetric: string;
  targetMetric: string;
  prescription: string;
  targetTab: 'overview' | 'body' | 'sleep' | 'cardio' | 'protocol';
}

/**
 * Clean, zero-PII physiological snapshot ready to feed an LLM Coach Edge Function
 * (Layer 2) without ever transmitting real names, emails, or DOBs.
 */
export interface AnonymizedCoachSummary {
  age: number;
  gender: string;
  heightM: number;
  presetId: string;
  presetTarget: {
    weightKg: number;
    bfPct: number;
    ffmi: number;
    stepsDaily: number;
    sleepHours: number;
    vo2max: number;
  };
  bodyComp: {
    rawWeightKg: number;
    trendWeightKg: number;
    scaleNoiseKg: number;
    trendBfPct: number;
    trendFfmi: number;
    weeklyWeightRateKg: number | null;
    impliedDailyBalanceKcal: number | null;
  };
  readiness: {
    score: number;
    tier: 'PRIME' | 'STEADY' | 'RECOVERY';
    hrvMs: number;
    hrvBaseline30d: number | null;
    sleepHours: number;
    deepHours: number;
    bpSystolic: number;
    bpDiastolic: number;
  };
  trajectory: {
    estimatedTdeeKcal: number;
    recommendedIntakeKcal: number;
    recommendedProteinG: number;
    etaWeeks: number | null;
  };
  topBottlenecks: Array<{
    category: string;
    title: string;
    currentMetric: string;
    targetMetric: string;
  }>;
}

export interface DailyNutritionPoint {
  date: string;
  calories: number;
  proteinG: number;
}

export interface AdaptiveTdeeCalibration {
  status: 'calibrated' | 'calibrating';
  validLoggedDays: number;
  requiredDays: number;
  avgLoggedCalories: number | null;
  predictedTdeeKcal: number;
  observedTdeeKcal: number | null;
  activeTdeeKcal: number;
  deltaVsModelKcal: number | null;
  blendWeight: number; // 0..1 (reaches 1.0 at 14+ valid logged days)
}

export interface PhysiologyAnalysis {
  trends: BodyCompTrendSummary;
  readiness: DailyReadinessSummary;
  defaultTrajectory: HallForbesSimulationResult;
  adaptiveTdee: AdaptiveTdeeCalibration;
  bottlenecks: BottleneckLever[];
  coachSummary: AnonymizedCoachSummary;
}

function round(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function daysBetween(isoA: string, isoB: string): number {
  const tA = new Date(isoA).getTime();
  const tB = new Date(isoB).getTime();
  if (Number.isNaN(tA) || Number.isNaN(tB)) return 1;
  return Math.max(0.25, (tB - tA) / (86400 * 1000));
}

function meanAndStd(values: number[]): { mean: number; std: number } | null {
  if (values.length === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (values.length < 3) return { mean, std: 0 };
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Computes time-aware Exponential Moving Averages (tau = 7 days) over irregular
 * weigh-in schedules so daily water/glycogen swings (+/- 1.5 kg) are separated
 * from true body-tissue velocity.
 */
export function computeBodyCompTrends(
  client: ClientDataset,
  latestOverride?: { weight: number; bfPct: number; muscleMass: number; date: string } | null
): BodyCompTrendSummary {
  const cur = client.snapshots.current;
  const heightM = client.profile.heightM || 1.84;

  const baseSeries = [...client.series.bodyCompRecentDaily].filter((d) => d.weight !== null);
  if (latestOverride) {
    const ovFat = round((latestOverride.weight * latestOverride.bfPct) / 100, 2);
    const ovFfm = round(latestOverride.weight - ovFat, 2);
    const ovFfmi = round(ovFfm / heightM ** 2, 2);
    const existingIdx = baseSeries.findIndex((d) => d.date === latestOverride.date);
    const point = {
      date: latestOverride.date,
      weight: latestOverride.weight,
      bfPct: latestOverride.bfPct,
      fatMass: ovFat,
      muscleMass: latestOverride.muscleMass,
      ffm: ovFfm,
      ffmi: ovFfmi,
    };
    if (existingIdx >= 0) {
      baseSeries[existingIdx] = point;
    } else {
      baseSeries.push(point);
      baseSeries.sort((a, b) => a.date.localeCompare(b.date));
    }
  }

  // Fallback if no daily series is available
  if (baseSeries.length === 0) {
    const rawW = latestOverride?.weight ?? cur.weight;
    const rawBf = latestOverride?.bfPct ?? cur.bfPct;
    const rawFat = round((rawW * rawBf) / 100, 2);
    const rawFfm = round(rawW - rawFat, 2);
    return {
      rawWeightKg: rawW,
      trendWeightKg: rawW,
      scaleNoiseKg: 0,
      trendBfPct: rawBf,
      trendFatMassKg: rawFat,
      trendFfmKg: rawFfm,
      trendMuscleMassKg: latestOverride?.muscleMass ?? cur.muscleMass,
      trendFfmi: round(rawFfm / heightM ** 2, 2),
      weeklyWeightRateKg: null,
      weeklyFatRateKg: null,
      impliedDailyBalanceKcal: null,
      sampleDaysUsed: 1,
      seriesWithTrend: [],
    };
  }

  const tauWeightDays = 7.0;
  const tauBfDays = 10.0; // BIA body fat% has higher day-to-day hydration variance

  let emaWeight = baseSeries[0].weight as number;
  let emaBf: number | null = baseSeries[0].bfPct;
  let prevDate = baseSeries[0].date;

  const seriesWithTrend: DailyBodyCompWithTrend[] = baseSeries.map((pt, idx) => {
    const w = pt.weight as number;
    if (idx > 0) {
      const dt = Math.min(30, daysBetween(prevDate, pt.date));
      const alphaW = 1 - Math.exp(-dt / tauWeightDays);
      emaWeight = emaWeight + alphaW * (w - emaWeight);

      if (pt.bfPct !== null) {
        if (emaBf === null) {
          emaBf = pt.bfPct;
        } else {
          const alphaBf = 1 - Math.exp(-dt / tauBfDays);
          emaBf = emaBf + alphaBf * (pt.bfPct - emaBf);
        }
      }
      prevDate = pt.date;
    }

    return {
      ...pt,
      trendWeight: round(emaWeight, 2),
      trendBfPct: emaBf !== null ? round(emaBf, 2) : null,
    };
  });

  const latest = seriesWithTrend[seriesWithTrend.length - 1];
  const rawWeightKg = latest.weight ?? cur.weight;
  const trendWeightKg = latest.trendWeight ?? rawWeightKg;
  const scaleNoiseKg = round(rawWeightKg - trendWeightKg, 2);
  const trendBfPct = latest.trendBfPct ?? latestOverride?.bfPct ?? cur.bfPct;
  const trendFatMassKg = round((trendWeightKg * trendBfPct) / 100, 2);
  const trendFfmKg = round(trendWeightKg - trendFatMassKg, 2);
  const trendMuscleMassKg = round(trendFfmKg * 0.952, 2);
  const trendFfmi = round(trendFfmKg / heightM ** 2, 2);

  // Calculate weekly trend velocity over the closest reference point 10..35 days prior
  let weeklyWeightRateKg: number | null = null;
  let weeklyFatRateKg: number | null = null;
  let impliedDailyBalanceKcal: number | null = null;

  let refPoint: DailyBodyCompWithTrend | null = null;
  for (let i = seriesWithTrend.length - 2; i >= 0; i--) {
    const dGap = daysBetween(seriesWithTrend[i].date, latest.date);
    if (dGap >= 10) {
      refPoint = seriesWithTrend[i];
      if (dGap >= 14) break;
    }
  }

  if (refPoint && refPoint.trendWeight !== null) {
    const dGap = daysBetween(refPoint.date, latest.date);
    if (dGap <= 45) {
      const weeks = dGap / 7;
      weeklyWeightRateKg = round((trendWeightKg - refPoint.trendWeight) / weeks, 2);

      if (refPoint.trendBfPct !== null) {
        const refFat = (refPoint.trendWeight * refPoint.trendBfPct) / 100;
        weeklyFatRateKg = round((trendFatMassKg - refFat) / weeks, 2);
        const refFfm = refPoint.trendWeight - refFat;
        const deltaFat = trendFatMassKg - refFat;
        const deltaFfm = trendFfmKg - refFfm;
        // NIH Hall tissue energy densities: ~9440 kcal/kg fat, ~1800 kcal/kg FFM
        impliedDailyBalanceKcal = Math.round((deltaFat * 9440 + deltaFfm * 1800) / dGap);
      } else {
        impliedDailyBalanceKcal = Math.round(((trendWeightKg - refPoint.trendWeight) * 7700) / dGap);
      }
    }
  }

  return {
    rawWeightKg: round(rawWeightKg, 1),
    trendWeightKg: round(trendWeightKg, 1),
    scaleNoiseKg,
    trendBfPct: round(trendBfPct, 1),
    trendFatMassKg: round(trendFatMassKg, 1),
    trendFfmKg: round(trendFfmKg, 1),
    trendMuscleMassKg: round(trendMuscleMassKg, 1),
    trendFfmi: round(trendFfmi, 2),
    weeklyWeightRateKg,
    weeklyFatRateKg,
    impliedDailyBalanceKcal,
    sampleDaysUsed: seriesWithTrend.length,
    seriesWithTrend,
  };
}

/**
 * Computes a personalized Daily Readiness Score (0-100) using the user's own
 * 30-day rolling baseline z-scores for HRV, Sleep Duration, Deep Sleep, Resting HR,
 * plus Blood Pressure (Hilo / Withings).
 */
export function computeDailyReadiness(client: ClientDataset): DailyReadinessSummary {
  const cur = client.snapshots.current;
  const recentNights = client.series.sleepRecent90.slice(-30);
  const recent3 = recentNights.slice(-3);

  const hrvPool = recentNights.map((n) => n.hrv).filter((v): v is number => v !== null && v > 5);
  const sleepPool = recentNights.map((n) => n.total).filter((v) => v > 1);
  const deepPool = recentNights.map((n) => n.deep).filter((v) => v >= 0);
  const rhrPool = recentNights.map((n) => n.avgHr).filter((v): v is number => v !== null && v > 30);

  const hrvStats = meanAndStd(hrvPool);
  const sleepStats = meanAndStd(sleepPool);
  const deepStats = meanAndStd(deepPool);
  const rhrStats = meanAndStd(rhrPool);

  // Recent 3-night average smooths single-night sensor glitches while staying responsive
  const latestHrvVals = recent3.map((n) => n.hrv).filter((v): v is number => v !== null && v > 5);
  const curHrv = latestHrvVals.length > 0 ? latestHrvVals.reduce((a, b) => a + b, 0) / latestHrvVals.length : cur.hrv;

  const curSleep =
    recent3.length > 0 ? recent3.reduce((a, b) => a + b.total, 0) / recent3.length : cur.sleepHours;
  const curDeep =
    recent3.length > 0 ? recent3.reduce((a, b) => a + b.deep, 0) / recent3.length : cur.deepHours;

  const latestRhrVals = recent3.map((n) => n.avgHr).filter((v): v is number => v !== null && v > 30);
  const curRhr = latestRhrVals.length > 0 ? latestRhrVals.reduce((a, b) => a + b, 0) / latestRhrVals.length : cur.sleepHr;

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const safeZ = (val: number, stats: { mean: number; std: number } | null, minStd: number) => {
    if (!stats) return null;
    const denom = Math.max(stats.std, minStd);
    return round(clamp((val - stats.mean) / denom, -2.5, 2.5), 2);
  };

  const zHrv = safeZ(curHrv, hrvStats, 4.0);
  const zSleep = safeZ(curSleep, sleepStats, 0.5);
  const zDeep = safeZ(curDeep, deepStats, 0.25);
  const zRhr = safeZ(curRhr, rhrStats, 2.5);

  // Combine absolute physiological floor + personal baseline z-score
  const hrvScore = clamp(68 + (zHrv ?? 0) * 14 + (curHrv >= 45 ? 10 : curHrv < 30 ? -12 : 0), 20, 100);
  const sleepScore = clamp((curSleep / 7.5) * 78 + (zSleep ?? 0) * 10 + (curDeep >= 1.1 ? 12 : curDeep < 0.65 ? -10 : 0), 15, 100);
  const rhrScore = clamp(78 - (zRhr ?? 0) * 14 + (curRhr <= 58 ? 8 : curRhr >= 70 ? -10 : 0), 25, 100);
  const bpScore =
    cur.bpSystolic <= 122 && cur.bpDiastolic <= 80
      ? 92
      : cur.bpSystolic <= 132 && cur.bpDiastolic <= 85
        ? 76
        : 55;

  let score = Math.round(hrvScore * 0.30 + sleepScore * 0.38 + rhrScore * 0.17 + bpScore * 0.15);
  // Sleep debt guardrail: short sleep or very low deep sleep cannot report PRIME readiness
  if (curSleep < 5.5) {
    score = Math.min(score, 55);
  } else if (curSleep < 6.3 || curDeep < 0.75) {
    score = Math.min(score, 74);
  }
  const tier: DailyReadinessSummary['tier'] = score >= 78 ? 'PRIME' : score >= 58 ? 'STEADY' : 'RECOVERY';

  const signals: ReadinessSignal[] = [
    {
      label: 'HRV (3d vs 30d)',
      currentText: `${Math.round(curHrv)} ms`,
      baselineText: hrvStats ? `30d avg ${Math.round(hrvStats.mean)} ms` : 'Baseline building',
      zScore: zHrv,
      status: zHrv !== null && zHrv >= -0.3 && curHrv >= 35 ? 'good' : curHrv < 30 || (zHrv ?? 0) < -1.0 ? 'caution' : 'neutral',
    },
    {
      label: 'Sleep & Deep',
      currentText: `${round(curSleep, 1)}h (${Math.round(curDeep * 60)}m deep)`,
      baselineText: sleepStats ? `30d avg ${round(sleepStats.mean, 1)}h` : 'Target 7.5h',
      zScore: zSleep,
      status: curSleep >= 7.0 && curDeep >= 1.0 ? 'good' : curSleep < 6.2 || curDeep < 0.65 ? 'caution' : 'neutral',
    },
    {
      label: 'Resting HR',
      currentText: `${Math.round(curRhr)} bpm`,
      baselineText: rhrStats ? `30d avg ${Math.round(rhrStats.mean)} bpm` : 'Baseline building',
      zScore: zRhr,
      status: (zRhr ?? 0) <= 0.4 ? 'good' : (zRhr ?? 0) >= 1.1 ? 'caution' : 'neutral',
    },
    {
      label: 'Blood Pressure',
      currentText: `${cur.bpSystolic}/${cur.bpDiastolic}`,
      baselineText: 'Optimal <120/80',
      zScore: null,
      status: cur.bpSystolic <= 125 && cur.bpDiastolic <= 82 ? 'good' : cur.bpSystolic >= 135 || cur.bpDiastolic >= 88 ? 'caution' : 'neutral',
    },
  ];

  const headline =
    tier === 'PRIME'
      ? 'Parasympathetic recovery is strong — green light for peak load.'
      : tier === 'STEADY'
        ? 'Recovery is balanced — execute planned training with clean form.'
        : 'Elevated recovery debt — shift focus to Zone 2, steps & early sleep.';

  const trainingDirective =
    tier === 'PRIME'
      ? 'Push progressive overload on heavy compounds or Norwegian 4×4 intervals today (finish before 19:00).'
      : tier === 'STEADY'
        ? 'Hit scheduled lifting volume at RIR 1–2, prioritize protein target, and protect a 7.5h sleep window tonight.'
        : 'Drop lifting volume by 25–30% or swap to 45m Zone 2 + 10k steps. Avoid late caffeine and aim for lights out 45m earlier.';

  return {
    score,
    tier,
    headline,
    trainingDirective,
    signals,
    hrvBaseline30d: hrvStats ? round(hrvStats.mean, 1) : null,
    sleepBaseline30d: sleepStats ? round(sleepStats.mean, 2) : null,
    deepBaseline30d: deepStats ? round(deepStats.mean, 2) : null,
    rhrBaseline30d: rhrStats ? round(rhrStats.mean, 1) : null,
  };
}

/**
 * Hall / Forbes Dynamic Energy-Partitioning Body Composition Simulator.
 *
 * Models:
 * - Dynamic Katch-McArdle BMR recalculation as FFM & fat mass evolve
 * - Step-driven NEAT + lifting expenditure + protein Thermic Effect of Food (TEF)
 * - Metabolic adaptation during prolonged caloric deficits
 * - Forbes-Hall fat/lean partitioning modulated by protein (g/kg FFM),
 *   resistance training frequency, sleep duration (Nedeltcheva 2010), and muscle memory
 */
export function simulateHallForbesTrajectory(params: {
  heightM: number;
  startFatKg: number;
  startMuscleKg: number;
  startWeightKg: number;
  peakMuscleKg: number;
  benchmark: Benchmark;
  deficitKcal: number;
  liftDays: number;
  proteinGrams: number;
  sleepHrs: number;
  stepsDaily?: number;
}): HallForbesSimulationResult {
  const {
    heightM,
    startFatKg,
    startMuscleKg,
    startWeightKg,
    peakMuscleKg,
    benchmark,
    deficitKcal,
    liftDays,
    proteinGrams,
    sleepHrs,
    stepsDaily = benchmark.stepsDaily,
  } = params;

  const boneAndOther = Math.max(2.0, startWeightKg - startFatKg - startMuscleKg);
  const startFfm = startMuscleKg + boneAndOther;
  const proteinPerKgFfm = round(proteinGrams / Math.max(35, startFfm), 2);

  // Compute realistic dynamic TDEE at any body composition state
  const calcTdee = (ffmKg: number, fatKg: number, adaptedDeficitFrac: number) => {
    // Dynamic resting metabolic rate (~21.6 kcal/kg FFM + ~4.5 kcal/kg fat + 370)
    const rmr = 370 + 21.6 * ffmKg + 4.5 * fatKg;
    // Baseline sedentary NEAT (1.15x) + explicit step NEAT (~0.04 kcal/step above 3000)
    const stepNeat = Math.max(0, stepsDaily - 3000) * 0.042;
    // Resistance + conditioning session energy averaged per day (~280 kcal/session)
    const exerciseAvg = (liftDays * 280) / 7;
    // Thermic Effect of Food: protein ~25%, non-protein ~8%
    const tefProteinBonus = Math.min(180, proteinGrams * 0.65);
    const rawTdee = rmr * 1.16 + stepNeat + exerciseAvg + tefProteinBonus;
    // Adaptive thermogenesis during sustained cut (~up to 7% suppression)
    const adaptation = rawTdee * Math.min(0.07, adaptedDeficitFrac * 0.055);
    return { tdee: Math.round(rawTdee - adaptation), adaptation: Math.round(adaptation) };
  };

  const baselineInfo = calcTdee(startFfm, startFatKg, 0);
  const baselineTdee = baselineInfo.tdee;
  const initialDailyIntake = Math.max(1350, baselineTdee - deficitKcal);

  // Anabolic & lean-sparing modifiers
  const sleepFactor = sleepHrs >= 7.3 ? 1.0 : sleepHrs >= 6.5 ? 0.74 : 0.45;
  const proteinFactor =
    proteinPerKgFfm >= 2.2 ? 1.0 : proteinPerKgFfm >= 1.85 ? 0.85 : proteinPerKgFfm >= 1.5 ? 0.65 : 0.4;
  const liftFactor = Math.min(1.0, liftDays / 4);
  const anabolicIndex = liftFactor * sleepFactor * proteinFactor;

  let fatKg = startFatKg;
  let muscleKg = startMuscleKg;
  let etaWeek: number | null = null;
  let maxAdaptation = 0;

  const weeks: HallForbesWeekPoint[] = [];

  for (let w = 0; w <= 52; w++) {
    const ffmKg = muscleKg + boneAndOther;
    const wt = fatKg + ffmKg;
    const bf = (fatKg / wt) * 100;
    const ffmi = ffmKg / heightM ** 2;

    const cutProgress = startFatKg > benchmark.fatMass ? Math.max(0, Math.min(1, (startFatKg - fatKg) / Math.max(1, startFatKg - benchmark.fatMass))) : 0;
    const isCutting = bf > benchmark.bfPct + 0.35 && deficitKcal > 0;
    const { tdee, adaptation } = calcTdee(ffmKg, fatKg, isCutting ? cutProgress : 0);
    maxAdaptation = Math.max(maxAdaptation, adaptation);

    const activeDeficit = isCutting ? deficitKcal : 0;
    const dailyIntake = Math.max(1350, tdee - activeDeficit);

    weeks.push({
      week: w,
      label: `W${w}`,
      weight: round(wt, 1),
      bfPct: round(bf, 1),
      fatMass: round(fatKg, 1),
      muscle: round(muscleKg, 1),
      ffm: round(ffmKg, 1),
      ffmi: round(ffmi, 2),
      tdee,
      dailyIntake,
    });

    if (etaWeek === null && bf <= benchmark.bfPct + 0.5 && ffmi >= benchmark.ffmi - 0.6) {
      etaWeek = w;
    }

    if (isCutting) {
      // Forbes natural lean-loss ratio: C / (C + F), reduced strongly by high protein + lifting + sleep
      const forbesC = 10.4;
      const basePRatio = forbesC / (forbesC + Math.max(5, fatKg));
      // Resistance training + >=2.2g/kg FFM protein spares ~85-95% of Forbes lean loss
      const leanSparing = Math.min(0.95, anabolicIndex * 0.96);
      const effectiveLeanLossFrac = basePRatio * (1 - leanSparing);

      // Weekly energy deficit (kcal)
      const weeklyDeficitKcal = activeDeficit * 7;
      // Partition energy across fat (9440 kcal/kg) and lean (1800 kcal/kg)
      const denom = (1 - effectiveLeanLossFrac) * 9440 + effectiveLeanLossFrac * 1800;
      const totalMassDelta = weeklyDeficitKcal / denom;

      // Short sleep shifts energy loss away from fat (Nedeltcheva 2010)
      const fatFractionEfficiency = sleepHrs >= 7.0 ? 1.0 : sleepHrs >= 6.2 ? 0.88 : 0.72;
      const weeklyFatLoss = totalMassDelta * (1 - effectiveLeanLossFrac) * fatFractionEfficiency;
      const weeklyLeanLossFromDeficit = totalMassDelta * effectiveLeanLossFrac;

      // Recomp / muscle-memory anabolic offset when protein + sleep + lifting are dialed in
      const memoryBonus = muscleKg < peakMuscleKg ? 0.085 : 0.032;
      const deepDeficitPenalty = activeDeficit > 650 ? (activeDeficit - 650) * 0.00045 : 0;
      const weeklyMuscleNet =
        memoryBonus * anabolicIndex - weeklyLeanLossFromDeficit - deepDeficitPenalty;

      fatKg = Math.max(benchmark.fatMass - 0.4, fatKg - weeklyFatLoss);
      muscleKg = Math.min(benchmark.muscleMass + 0.8, Math.max(30, muscleKg + weeklyMuscleNet));
    } else {
      // Lean maintenance / hypertrophy phase once target BF% is reached
      const memoryMult = muscleKg < peakMuscleKg ? 1.35 : 1.0;
      const weeklyMuscleGain = 0.08 * anabolicIndex * memoryMult;
      muscleKg = Math.min(benchmark.muscleMass + 1.0, muscleKg + weeklyMuscleGain);
      fatKg = Math.max(benchmark.fatMass - 0.3, Math.min(benchmark.fatMass + 0.35, fatKg + 0.008));
    }
  }

  // Fallback ETA if BF reached target even if muscle still slightly trailing
  if (etaWeek === null) {
    const bfReached = weeks.find((pt) => pt.bfPct <= benchmark.bfPct + 0.5);
    etaWeek = bfReached ? bfReached.week : null;
  }

  const projectedWeeklyFatLossKg =
    weeks.length > 4 ? round((weeks[0].fatMass - weeks[4].fatMass) / 4, 2) : 0;

  const kgVals = weeks.flatMap((x) => [x.weight, x.muscle]);
  const kgMin = Math.max(25, Math.floor((Math.min(...kgVals) - 4) / 5) * 5);
  const kgMax = Math.ceil((Math.max(...kgVals) + 4) / 5) * 5;

  return {
    baselineTdee,
    initialDailyIntake,
    proteinPerKgFfm,
    projectedWeeklyFatLossKg,
    metabolicAdaptationKcal: maxAdaptation,
    etaWeek,
    week12: weeks[12],
    week26: weeks[26],
    week52: weeks[52],
    weeks,
    kgDomain: [kgMin, kgMax],
  };
}

/**
 * Ranks the top actionable physiological bottlenecks between the user's current
 * smoothed state and their chosen Physique Preset.
 */
export function computeBottlenecks(
  client: ClientDataset,
  benchmark: Benchmark,
  trends: BodyCompTrendSummary,
  readiness: DailyReadinessSummary,
  sim: HallForbesSimulationResult
): BottleneckLever[] {
  const cur = client.snapshots.current;
  const levers: BottleneckLever[] = [];

  // 1. Body Fat / Caloric Deficit Gap
  const fatGap = round(Math.max(0, trends.trendFatMassKg - benchmark.fatMass), 1);
  if (fatGap > 1.0) {
    const onPace = trends.weeklyWeightRateKg !== null && trends.weeklyWeightRateKg <= -0.25;
    levers.push({
      rank: 0,
      category: 'nutrition',
      title: onPace ? 'Maintain Fat-Loss Velocity' : 'Close Fat Mass Gap',
      impactScore: Math.min(98, Math.round(52 + fatGap * 4.5 + (onPace ? -12 : 10))),
      currentMetric: `${trends.trendBfPct}% BF (${trends.trendFatMassKg} kg fat)`,
      targetMetric: `${benchmark.bfPct}% BF (${benchmark.fatMass} kg)`,
      prescription: `Target ~${sim.initialDailyIntake} kcal/day with ${Math.round(benchmark.weight * 2.05)}g protein (${sim.proteinPerKgFfm} g/kg FFM) for ~${sim.projectedWeeklyFatLossKg} kg/wk fat loss.`,
      targetTab: 'body',
    });
  }

  // 2. Sleep & Deep Sleep Bottleneck
  const sleepGap = Math.max(0, benchmark.sleepHours - cur.sleepHours);
  const deepGap = Math.max(0, benchmark.deepHours - cur.deepHours);
  if (sleepGap > 0.4 || deepGap > 0.25) {
    levers.push({
      rank: 0,
      category: 'sleep',
      title: deepGap > 0.4 ? 'Deep Sleep Recovery Deficit' : 'Extend Sleep Window',
      impactScore: Math.min(96, Math.round(48 + sleepGap * 22 + deepGap * 32)),
      currentMetric: `${round(cur.sleepHours, 1)}h · ${Math.round(cur.deepHours * 60)}m deep`,
      targetMetric: `${benchmark.sleepHours}h · ${Math.round(benchmark.deepHours * 60)}m deep`,
      prescription: `Short sleep cuts fat-loss partitioning efficiency by ~25%. Finish lifting before 19:00 and protect a consistent wind-down window.`,
      targetTab: 'sleep',
    });
  }

  // 3. Lean Muscle / FFMI Gap & Segmental Symmetry
  const muscleGap = round(Math.max(0, benchmark.muscleMass - trends.trendMuscleMassKg), 1);
  if (muscleGap > 0.5) {
    levers.push({
      rank: 0,
      category: 'training',
      title: `Build ${benchmark.shortName} Lean Density`,
      impactScore: Math.min(92, Math.round(44 + muscleGap * 8)),
      currentMetric: `FFMI ${trends.trendFfmi} (${trends.trendMuscleMassKg} kg)`,
      targetMetric: `FFMI ${benchmark.ffmi} (${benchmark.muscleMass} kg)`,
      prescription: `${benchmark.trainingBias}. Keep protein ≥ 2.0 g/kg target weight to maximize muscle retention & recomposition.`,
      targetTab: 'protocol',
    });
  }

  // 4. Aerobic Engine (VO2max)
  const vo2Gap = Math.max(0, benchmark.vo2max - cur.vo2max);
  if (vo2Gap > 3) {
    levers.push({
      rank: 0,
      category: 'cardio',
      title: 'Raise VO2max Aerobic Ceiling',
      impactScore: Math.min(88, Math.round(40 + vo2Gap * 3.1)),
      currentMetric: `VO2max ${cur.vo2max} · BP ${cur.bpSystolic}/${cur.bpDiastolic}`,
      targetMetric: `VO2max ${benchmark.vo2max}+`,
      prescription: `Combine 2× 45 min Zone 2 sessions with 1× weekly Norwegian 4×4 interval block to expand stroke volume and fat oxidation.`,
      targetTab: 'cardio',
    });
  }

  // 5. Daily Steps / NEAT Floor
  const recentStepMonth = [...client.series.stepsMonthly].reverse().find((m) => !m.blackout && m.avg > 0);
  const currentSteps = recentStepMonth?.avg ?? 0;
  if (cur.blackoutDays > 5 || currentSteps < benchmark.stepsDaily - 1500) {
    const stepDeficit = Math.max(0, benchmark.stepsDaily - currentSteps);
    levers.push({
      rank: 0,
      category: 'activity',
      title: 'Lift Daily NEAT Step Floor',
      impactScore: Math.min(85, Math.round(42 + (stepDeficit / 1000) * 7 + (cur.blackoutDays > 7 ? 15 : 0))),
      currentMetric: cur.blackoutDays > 7 ? `${cur.blackoutDays}d tracking gap` : `${currentSteps.toLocaleString()} steps/day`,
      targetMetric: `${benchmark.stepsDaily.toLocaleString()} steps/day`,
      prescription: `Adding +2,500 daily steps burns ~105 extra kcal/day without increasing hunger or cortisol.`,
      targetTab: 'cardio',
    });
  }

  // Ensure readiness recovery is surfaced if in RECOVERY tier
  if (readiness.tier === 'RECOVERY' && levers.every((l) => l.category !== 'sleep')) {
    levers.push({
      rank: 0,
      category: 'sleep',
      title: 'Prioritize Parasympathetic Recovery',
      impactScore: 86,
      currentMetric: `Readiness ${readiness.score}/100`,
      targetMetric: 'Readiness 78+',
      prescription: readiness.trainingDirective,
      targetTab: 'sleep',
    });
  }

  return levers
    .sort((a, b) => b.impactScore - a.impactScore)
    .slice(0, 3)
    .map((l, idx) => ({ ...l, rank: idx + 1 }));
}

/**
 * Closed-Loop Adaptive TDEE Calibration:
 * Compares recent logged daily calories (>= 700 kcal/day) against the user's
 * 7-day EMA weight/fat implied energy balance.
 *
 * Because any consistent +/-10% estimation bias in photo/voice logging shifts
 * BOTH avgLoggedCalories and observedTdeeKcal in the same direction, targeting
 * (activeTdeeKcal - deficit) mathematically cancels systematic logging bias.
 */
export function computeAdaptiveTdee(params: {
  predictedTdeeKcal: number;
  bmrKcal: number;
  trends: BodyCompTrendSummary;
  dailyNutrition?: DailyNutritionPoint[];
}): AdaptiveTdeeCalibration {
  const { predictedTdeeKcal, bmrKcal, trends, dailyNutrition = [] } = params;
  const requiredDays = 7;

  // Consider valid logged days in the last 28 days (ignore partial <700 kcal days)
  const cutoffIso = new Date(Date.now() - 28 * 86400 * 1000).toISOString().slice(0, 10);
  const validDays = dailyNutrition.filter((d) => d.date >= cutoffIso && d.calories >= 700);
  const validLoggedDays = validDays.length;

  const avgLoggedCalories =
    validLoggedDays > 0
      ? Math.round(validDays.reduce((s, d) => s + d.calories, 0) / validLoggedDays)
      : null;

  if (
    validLoggedDays < requiredDays ||
    avgLoggedCalories === null ||
    trends.impliedDailyBalanceKcal === null
  ) {
    return {
      status: 'calibrating',
      validLoggedDays,
      requiredDays,
      avgLoggedCalories,
      predictedTdeeKcal,
      observedTdeeKcal: null,
      activeTdeeKcal: predictedTdeeKcal,
      deltaVsModelKcal: null,
      blendWeight: 0,
    };
  }

  // Observed TDEE = Average Intake - Implied Energy Balance
  // (e.g. ate 2300 kcal, lost -500 kcal/day in tissue -> TDEE = 2800 kcal)
  const rawObserved = avgLoggedCalories - trends.impliedDailyBalanceKcal;
  const minSane = Math.round(Math.max(1300, bmrKcal * 1.12));
  const maxSane = Math.round(Math.min(4800, bmrKcal * 2.25));
  const observedTdeeKcal = Math.max(minSane, Math.min(maxSane, Math.round(rawObserved)));

  // Smoothly ramp confidence from 50% at 7 logged days to 100% at 14+ logged days
  const blendWeight = round(Math.min(1.0, 0.5 + ((validLoggedDays - requiredDays) / 7) * 0.5), 2);
  const activeTdeeKcal = Math.round(
    predictedTdeeKcal * (1 - blendWeight) + observedTdeeKcal * blendWeight
  );
  const deltaVsModelKcal = activeTdeeKcal - predictedTdeeKcal;

  return {
    status: 'calibrated',
    validLoggedDays,
    requiredDays,
    avgLoggedCalories,
    predictedTdeeKcal,
    observedTdeeKcal,
    activeTdeeKcal,
    deltaVsModelKcal,
    blendWeight,
  };
}

/**
 * Master entry point: runs the complete deterministic Layer-1 Physiology Engine
 * for a client + selected target physique preset + optional recent nutrition logs.
 */
export function runPhysiologyEngine(
  client: ClientDataset,
  benchmark: Benchmark,
  latestOverride?: { weight: number; bfPct: number; muscleMass: number; date: string } | null,
  dailyNutrition?: DailyNutritionPoint[]
): PhysiologyAnalysis {
  const trends = computeBodyCompTrends(client, latestOverride);
  const readiness = computeDailyReadiness(client);

  const recommendedProteinG = Math.round(benchmark.weight * 2.05);
  const defaultTrajectory = simulateHallForbesTrajectory({
    heightM: client.profile.heightM,
    startFatKg: trends.trendFatMassKg,
    startMuscleKg: trends.trendMuscleMassKg,
    startWeightKg: trends.trendWeightKg,
    peakMuscleKg: client.snapshots.peak.muscleMass,
    benchmark,
    deficitKcal: 450,
    liftDays: 4,
    proteinGrams: recommendedProteinG,
    sleepHrs: Math.max(6.0, Math.min(8.5, client.snapshots.current.sleepHours || 7.5)),
    stepsDaily: benchmark.stepsDaily,
  });

  const adaptiveTdee = computeAdaptiveTdee({
    predictedTdeeKcal: defaultTrajectory.baselineTdee,
    bmrKcal: client.snapshots.current.bmr || 1750,
    trends,
    dailyNutrition,
  });

  const calibratedIntakeKcal = Math.max(1350, adaptiveTdee.activeTdeeKcal - 450);
  const effectiveTrajectory: HallForbesSimulationResult = {
    ...defaultTrajectory,
    baselineTdee: adaptiveTdee.activeTdeeKcal,
    initialDailyIntake: calibratedIntakeKcal,
  };

  const bottlenecks = computeBottlenecks(client, benchmark, trends, readiness, effectiveTrajectory);

  const coachSummary: AnonymizedCoachSummary = {
    age: client.profile.age,
    gender: client.profile.gender,
    heightM: client.profile.heightM,
    presetId: benchmark.id,
    presetTarget: {
      weightKg: benchmark.weight,
      bfPct: benchmark.bfPct,
      ffmi: benchmark.ffmi,
      stepsDaily: benchmark.stepsDaily,
      sleepHours: benchmark.sleepHours,
      vo2max: benchmark.vo2max,
    },
    bodyComp: {
      rawWeightKg: trends.rawWeightKg,
      trendWeightKg: trends.trendWeightKg,
      scaleNoiseKg: trends.scaleNoiseKg,
      trendBfPct: trends.trendBfPct,
      trendFfmi: trends.trendFfmi,
      weeklyWeightRateKg: trends.weeklyWeightRateKg,
      impliedDailyBalanceKcal: trends.impliedDailyBalanceKcal,
    },
    readiness: {
      score: readiness.score,
      tier: readiness.tier,
      hrvMs: client.snapshots.current.hrv,
      hrvBaseline30d: readiness.hrvBaseline30d,
      sleepHours: client.snapshots.current.sleepHours,
      deepHours: client.snapshots.current.deepHours,
      bpSystolic: client.snapshots.current.bpSystolic,
      bpDiastolic: client.snapshots.current.bpDiastolic,
    },
    trajectory: {
      estimatedTdeeKcal: adaptiveTdee.activeTdeeKcal,
      recommendedIntakeKcal: calibratedIntakeKcal,
      recommendedProteinG,
      etaWeeks: effectiveTrajectory.etaWeek,
    },
    topBottlenecks: bottlenecks.map((b) => ({
      category: b.category,
      title: b.title,
      currentMetric: b.currentMetric,
      targetMetric: b.targetMetric,
    })),
  };

  return {
    trends,
    readiness,
    defaultTrajectory: effectiveTrajectory,
    adaptiveTdee,
    bottlenecks,
    coachSummary,
  };
}
