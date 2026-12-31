import { supabase } from './supabase';
import type { ClientDataset, DiagnosticItem, SegmentSnapshot } from '../types/bionic';
import type { BenchmarkId } from '../data/presets';

function avg(arr: Array<number | null | undefined>): number | null {
  const vals = arr.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (vals.length === 0) return null;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

function defaultSegments(totalFat: number, totalMuscle: number, dateStr: string): SegmentSnapshot {
  const seg = (mShare: number, fShare: number) => {
    const m = Number((totalMuscle * mShare).toFixed(1));
    const f = Number((totalFat * fShare).toFixed(1));
    const ffm = Number((m * 1.05).toFixed(1));
    return {
      muscle: m,
      fat: f,
      ffm,
      bfPct: ffm + f > 0 ? Number(((f / (ffm + f)) * 100).toFixed(1)) : 0,
    };
  };
  return {
    datetime: dateStr,
    date: dateStr.slice(0, 10),
    segments: {
      Torso: seg(0.54, 0.61),
      'Left Arm': seg(0.062, 0.048),
      'Right Arm': seg(0.066, 0.047),
      'Left leg': seg(0.163, 0.15),
      'Right leg': seg(0.169, 0.145),
    },
  };
}

export async function loadLiveVaultClient(userId: string, userEmail: string): Promise<ClientDataset | null> {
  const [profRes, measRes, sleepRes, actRes, workRes] = await Promise.all([
    supabase.from('bionic_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('withings_measurements')
      .select('*')
      .eq('user_id', userId)
      .order('measured_at', { ascending: true })
      .limit(1500),
    supabase
      .from('withings_sleep')
      .select('*')
      .eq('user_id', userId)
      .order('started_at', { ascending: true })
      .limit(400),
    supabase
      .from('withings_daily_activity')
      .select('*')
      .eq('user_id', userId)
      .order('activity_date', { ascending: true })
      .limit(400),
    supabase
      .from('withings_workouts')
      .select('*')
      .eq('user_id', userId)
      .order('started_at', { ascending: true })
      .limit(200),
  ]);

  const prof = profRes.data;
  const meas = measRes.data ?? [];
  const sleeps = sleepRes.data ?? [];
  const acts = actRes.data ?? [];
  const works = workRes.data ?? [];

  const weightRows = meas.filter((m) => m.weight_kg !== null && Number(m.weight_kg) > 35);
  if (weightRows.length === 0 && sleeps.length === 0 && acts.length === 0) {
    return null;
  }

  const heightM = Number(prof?.height_m ?? 1.84);
  const dobStr = String(prof?.dob ?? '1980-01-01');
  const dobDate = new Date(dobStr);
  const now = new Date();
  let age = now.getFullYear() - dobDate.getFullYear();
  if (
    now.getMonth() < dobDate.getMonth() ||
    (now.getMonth() === dobDate.getMonth() && now.getDate() < dobDate.getDate())
  ) {
    age -= 1;
  }

  const displayName = String(prof?.display_name || userEmail.split('@')[0] || 'Private Vault');

  const parsedWeights = weightRows.map((r) => {
    const wt = Number(r.weight_kg);
    const fm = r.fat_mass_kg !== null ? Number(r.fat_mass_kg) : null;
    const bf =
      r.fat_ratio_pct !== null
        ? Number(r.fat_ratio_pct)
        : fm !== null && wt > 0
          ? Number(((fm / wt) * 100).toFixed(2))
          : null;
    const ffm = r.ffm_kg !== null ? Number(r.ffm_kg) : fm !== null ? Number((wt - fm).toFixed(2)) : null;
    const mm =
      r.muscle_mass_kg !== null
        ? Number(r.muscle_mass_kg)
        : ffm !== null
          ? Number((ffm * 0.95).toFixed(2))
          : null;
    const ffmi = ffm !== null ? Number((ffm / (heightM ** 2)).toFixed(2)) : null;
    return {
      date: String(r.measured_at).slice(0, 10),
      datetime: String(r.measured_at),
      weight: wt,
      fatMass: fm,
      bfPct: bf,
      muscleMass: mm,
      boneMass: r.bone_mass_kg !== null ? Number(r.bone_mass_kg) : 3.3,
      hydration: r.hydration_kg !== null ? Number(r.hydration_kg) : ffm ? Number((ffm * 0.71).toFixed(1)) : 46,
      ffm,
      ffmi,
    };
  });

  const fallbackWt = {
    date: new Date().toISOString().slice(0, 10),
    datetime: new Date().toISOString(),
    weight: 85.0,
    fatMass: 18.7,
    bfPct: 22.0,
    muscleMass: 63.0,
    boneMass: 3.3,
    hydration: 46.0,
    ffm: 66.3,
    ffmi: Number((66.3 / (heightM ** 2)).toFixed(2)),
  };
  const latestWt = parsedWeights[parsedWeights.length - 1] ?? fallbackWt;
  const latestWithBf = [...parsedWeights].reverse().find((w) => w.bfPct !== null) ?? latestWt;
  const peakWt =
    parsedWeights
      .filter((w) => w.bfPct !== null)
      .reduce((best, cur) => ((cur.bfPct ?? 99) < (best.bfPct ?? 99) ? cur : best), latestWithBf) ??
    latestWithBf;

  // Group weights by month
  const wtByMonth = new Map<string, typeof parsedWeights>();
  for (const w of parsedWeights) {
    const ym = w.date.slice(0, 7);
    const arr = wtByMonth.get(ym) ?? [];
    arr.push(w);
    wtByMonth.set(ym, arr);
  }
  const bodyCompMonthly = Array.from(wtByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      count: arr.length,
      weight: avg(arr.map((x) => x.weight)),
      minWeight: Math.min(...arr.map((x) => x.weight)),
      maxWeight: Math.max(...arr.map((x) => x.weight)),
      bfPct: avg(arr.map((x) => x.bfPct)),
      fatMass: avg(arr.map((x) => x.fatMass)),
      muscleMass: avg(arr.map((x) => x.muscleMass)),
      ffm: avg(arr.map((x) => x.ffm)),
      ffmi: avg(arr.map((x) => x.ffmi)),
    }));

  const bodyCompRecentDaily = parsedWeights.slice(-180).map((d) => ({
    date: d.date,
    weight: d.weight,
    bfPct: d.bfPct,
    fatMass: d.fatMass,
    muscleMass: d.muscleMass,
    ffm: d.ffm,
    ffmi: d.ffmi,
  }));

  // Biometrics monthly
  const bioByMonth = new Map<string, any[]>();
  for (const m of meas) {
    const ym = String(m.measured_at).slice(0, 7);
    const arr = bioByMonth.get(ym) ?? [];
    arr.push(m);
    bioByMonth.set(ym, arr);
  }
  const biometricsMonthly = Array.from(bioByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      visceralFat: avg(arr.map((x) => (x.visceral_fat !== null ? Number(x.visceral_fat) : null))),
      metabolicAge: avg(arr.map((x) => (x.metabolic_age !== null ? Number(x.metabolic_age) : null))),
      vascularAge: avg(arr.map((x) => (x.vascular_age !== null ? Number(x.vascular_age) : null))),
      nerveHealth: avg(arr.map((x) => (x.nerve_health_score !== null ? Number(x.nerve_health_score) : null))),
      nerveLeft: avg(arr.map((x) => (x.nerve_left !== null ? Number(x.nerve_left) : null))),
      nerveRight: avg(arr.map((x) => (x.nerve_right !== null ? Number(x.nerve_right) : null))),
      bmr: avg(arr.map((x) => (x.bmr_kcal !== null ? Number(x.bmr_kcal) : null))),
      ecw: avg(arr.map((x) => (x.ecw_kg !== null ? Number(x.ecw_kg) : null))),
      icw: avg(arr.map((x) => (x.icw_kg !== null ? Number(x.icw_kg) : null))),
      pwv: avg(arr.map((x) => (x.pwv_ms !== null ? Number(x.pwv_ms) : null))),
      standingHr: avg(arr.map((x) => (x.heart_rate_bpm !== null ? Number(x.heart_rate_bpm) : null))),
    }));

  const lastVal = (field: string, fallback: number): number => {
    for (let i = meas.length - 1; i >= 0; i--) {
      const v = (meas[i] as any)[field];
      if (v !== null && v !== undefined) return Number(v);
    }
    return fallback;
  };

  // Sleep mapping
  const sleepRecent90 = sleeps.slice(-90).map((s) => {
    const tot = Number(s.total_hours ?? 0);
    const aw = Number(s.awake_hours ?? 0);
    return {
      date: String(s.sleep_date),
      start: String(s.started_at),
      total: tot,
      light: Number(s.light_hours ?? 0),
      deep: Number(s.deep_hours ?? 0),
      rem: Number(s.rem_hours ?? 0),
      awake: aw,
      wakes: Number(s.wakeup_count ?? 0),
      snoreMin: Number(s.snoring_min ?? 0),
      avgHr: s.hr_avg !== null ? Number(s.hr_avg) : null,
      minHr: s.hr_min !== null ? Number(s.hr_min) : null,
      bedHour: null,
      efficiency: tot + aw > 0 ? Number(((tot / (tot + aw)) * 100).toFixed(1)) : null,
      hrv: s.hrv_rmssd !== null ? Number(s.hrv_rmssd) : null,
    };
  });

  const slByMonth = new Map<string, typeof sleepRecent90>();
  for (const n of sleepRecent90) {
    const ym = n.date.slice(0, 7);
    const arr = slByMonth.get(ym) ?? [];
    arr.push(n);
    slByMonth.set(ym, arr);
  }
  const sleepMonthly = Array.from(slByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      nights: arr.length,
      total: avg(arr.map((x) => x.total)),
      deep: avg(arr.map((x) => x.deep)),
      rem: avg(arr.map((x) => x.rem)),
      light: avg(arr.map((x) => x.light)),
      awake: avg(arr.map((x) => x.awake)),
      wakes: avg(arr.map((x) => x.wakes)),
      snoreMin: avg(arr.map((x) => x.snoreMin)),
      avgHr: avg(arr.map((x) => x.avgHr)),
      efficiency: avg(arr.map((x) => x.efficiency)),
      bedHour: null,
      hrv: avg(arr.map((x) => x.hrv)),
      respRate: null,
    }));

  // Steps monthly
  const stByMonth = new Map<string, number[]>();
  for (const a of acts) {
    const ym = String(a.activity_date).slice(0, 7);
    const arr = stByMonth.get(ym) ?? [];
    arr.push(Number(a.steps ?? 0));
    stByMonth.set(ym, arr);
  }
  const stepsMonthly = Array.from(stByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      avg: Math.round(arr.reduce((x, y) => x + y, 0) / arr.length),
      days: arr.length,
    }));

  const workoutsRecent = works
    .filter((w) => w.category_name !== 'Walking')
    .map((w) => {
      const startIso = String(w.started_at);
      const hr = new Date(startIso).getHours();
      return {
        date: startIso.slice(0, 10),
        time: startIso.slice(11, 16),
        hour: hr,
        type: String(w.category_name),
        durationMin: Number(w.duration_min ?? 0),
        calories: Number(w.calories ?? 0),
        hrAvg: w.hr_avg !== null ? Number(w.hr_avg) : null,
      };
    });

  const hourCounts: Record<number, number> = {};
  for (const w of workoutsRecent) {
    if (w.hour !== null) hourCounts[w.hour] = (hourCounts[w.hour] ?? 0) + 1;
  }

  const curBf = latestWithBf.bfPct ?? 22;
  const curFat = latestWithBf.fatMass ?? Number(((latestWt.weight * curBf) / 100).toFixed(2));
  const curMuscle = latestWithBf.muscleMass ?? Number(((latestWt.weight - curFat) * 0.95).toFixed(2));
  const curFfm = latestWithBf.ffm ?? Number((latestWt.weight - curFat).toFixed(2));
  const curFfmi = latestWithBf.ffmi ?? Number((curFfm / (heightM ** 2)).toFixed(2));

  const latestSleep = sleepMonthly[sleepMonthly.length - 1];
  const sleepHrs = latestSleep?.total ?? 6.2;
  const deepHrs = latestSleep?.deep ?? 0.85;
  const vo2 = lastVal('vo2max', 32);
  const bpSys = Math.round(lastVal('systolic_mmhg', 118));
  const bpDia = Math.round(lastVal('diastolic_mmhg', 78));
  const nerve = Math.round(lastVal('nerve_health_score', 55));
  const bmr = Math.round(lastVal('bmr_kcal', Math.round(370 + 21.6 * curFfm)));

  const scoreLean = Math.max(15, Math.min(98, Math.round(100 - (curBf - 10.5) * 4.5)));
  const scoreMus = Math.max(35, Math.min(98, Math.round(40 + (curFfmi - 18) * 15)));
  const scoreSlp = Math.max(20, Math.min(98, Math.round((sleepHrs / 7.5) * 60 + (deepHrs / 1.3) * 40)));
  const scoreCardio = Math.max(30, Math.min(98, Math.round((vo2 / 46) * 85)));
  const lastActDate = acts.length > 0 ? String(acts[acts.length - 1].activity_date) : latestWt.date;
  const blackoutDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(lastActDate).getTime()) / (86400 * 1000))
  );
  const scoreCons = blackoutDays > 30 ? 25 : blackoutDays > 7 ? 55 : 85;
  const bionicScore = Math.round((scoreLean + scoreMus + scoreSlp + scoreCardio + scoreCons) / 5);

  const pillars = [
    { pillar: 'Leanness', current: scoreLean, peak: Math.min(98, scoreLean + 18), target: 95, detail: `${curBf}% BF` },
    { pillar: 'Lean Muscle', current: scoreMus, peak: Math.min(98, scoreMus + 8), target: 95, detail: `FFMI ${curFfmi} (${curMuscle} kg)` },
    { pillar: 'Sleep & Deep', current: scoreSlp, peak: Math.min(98, scoreSlp + 15), target: 95, detail: `${sleepHrs}h / ${Math.round(deepHrs * 60)}m deep` },
    { pillar: 'Cardio & VO2', current: scoreCardio, peak: Math.min(98, scoreCardio + 10), target: 92, detail: `VO2max ${vo2}, BP ${bpSys}/${bpDia}` },
    { pillar: 'Consistency', current: scoreCons, peak: 85, target: 95, detail: blackoutDays > 7 ? `Last activity ${blackoutDays}d ago` : 'Live sync active' },
  ];

  // Segmental data (use real Withings segments if returned by API, else anatomical breakdown)
  const latestSegRow = [...meas].reverse().find((m) => m.segments && Object.keys(m.segments).length >= 5);
  const curSeg = latestSegRow?.segments
    ? {
        datetime: String(latestSegRow.measured_at),
        date: String(latestSegRow.measured_at).slice(0, 10),
        segments: {
          Torso: {
            muscle: latestSegRow.segments.Torso?.muscle ?? 35,
            fat: latestSegRow.segments.Torso?.fat ?? 10,
            ffm: latestSegRow.segments.Torso?.ffm ?? 36.5,
            bfPct: Number(
              (
                ((latestSegRow.segments.Torso?.fat ?? 10) /
                  ((latestSegRow.segments.Torso?.ffm ?? 36.5) + (latestSegRow.segments.Torso?.fat ?? 10))) *
                100
              ).toFixed(1)
            ),
          },
          'Left Arm': {
            muscle: latestSegRow.segments['Left Arm']?.muscle ?? 4,
            fat: latestSegRow.segments['Left Arm']?.fat ?? 1,
            ffm: latestSegRow.segments['Left Arm']?.ffm ?? 4.3,
            bfPct: 18.5,
          },
          'Right Arm': {
            muscle: latestSegRow.segments['Right Arm']?.muscle ?? 4.2,
            fat: latestSegRow.segments['Right Arm']?.fat ?? 0.9,
            ffm: latestSegRow.segments['Right Arm']?.ffm ?? 4.5,
            bfPct: 17.0,
          },
          'Left leg': {
            muscle: latestSegRow.segments['Left leg']?.muscle ?? 10.5,
            fat: latestSegRow.segments['Left leg']?.fat ?? 3.1,
            ffm: latestSegRow.segments['Left leg']?.ffm ?? 11.1,
            bfPct: 21.8,
          },
          'Right leg': {
            muscle: latestSegRow.segments['Right leg']?.muscle ?? 10.8,
            fat: latestSegRow.segments['Right leg']?.fat ?? 3.0,
            ffm: latestSegRow.segments['Right leg']?.ffm ?? 11.4,
            bfPct: 20.8,
          },
        },
      }
    : defaultSegments(curFat, curMuscle, latestWt.datetime);

  const peakSeg = defaultSegments(
    peakWt.fatMass ?? curFat * 0.85,
    peakWt.muscleMass ?? curMuscle,
    peakWt.datetime
  );

  const diagnostics: DiagnosticItem[] = [
    {
      severity: curBf > 20 ? 'critical' : 'warning',
      title: 'Live Withings Body Composition',
      metric: `${latestWt.weight} kg · ${curBf}% BF`,
      detail: `Synced live from Withings API (${meas.length} measurements). Lean muscle sits at ${curMuscle} kg (FFMI ${curFfmi}) with ${curFat} kg fat mass.`,
      action: 'Open Simulator',
      targetTab: 'body',
    },
    {
      severity: sleepHrs < 6.5 ? 'critical' : 'warning',
      title: 'Sleep & Deep Recovery Telemetry',
      metric: `${sleepHrs}h · ${Math.round(deepHrs * 60)}m Deep`,
      detail: `Synced ${sleeps.length} sleep nights directly from Withings Sleep API. Protecting 7.5h sleep and >75m deep sleep accelerates fat loss and muscle retention.`,
      action: 'Open Sleep Lab',
      targetTab: 'sleep',
    },
    {
      severity: nerve < 50 ? 'clinical' : 'warning',
      title: 'Cardio & Clinical Baseline',
      metric: `BP ${bpSys}/${bpDia} · Nerve ${nerve}`,
      detail: `Latest live readings: PWV ${lastVal('pwv_ms', 7.7)} m/s, Vascular Age ${Math.round(lastVal('vascular_age', age))}, VO2max ${vo2}.`,
      action: 'Cardio Telemetry',
      targetTab: 'cardio',
    },
  ];

  return {
    clientId: `live-vault-${userId}`,
    isDemo: false,
    archetype: 'Live Cloud Vault (Apple Health / Withings)',
    headline: `Live vault synced — ${latestWt.weight} kg at ${curBf}% BF.`,
    narrative: `Directly synced into your private RLS-protected Supabase Vault (${meas.length} body/vital logs, ${sleeps.length} sleep nights, ${acts.length} step days, ${works.length} workouts).`,
    defaultBenchmark: (prof?.default_benchmark as BenchmarkId) || 'casinoRoyale',
    diagnostics,
    generatedAt: String(prof?.last_synced_at ?? new Date().toISOString()).slice(0, 10),
    profile: {
      name: displayName,
      firstName: displayName.split(' ')[0],
      dob: dobStr,
      age,
      gender: String(prof?.gender ?? 'male'),
      heightM,
      heightCm: Math.round(heightM * 100),
      dataSpan: `${(parsedWeights[0]?.date ?? latestWt.date).slice(0, 4)}-${latestWt.date.slice(0, 4)}`,
      totalWeighIns: parsedWeights.length,
      totalSleepNights: sleeps.length,
      totalActivities: works.length,
      totalStepDays: acts.length,
    },
    snapshots: {
      current: {
        date: latestWt.date,
        datetime: latestWt.datetime,
        weight: latestWt.weight,
        fatMass: curFat,
        bfPct: curBf,
        muscleMass: curMuscle,
        boneMass: latestWt.boneMass,
        hydration: latestWt.hydration,
        ffm: curFfm,
        ffmi: curFfmi,
        visceralFat: lastVal('visceral_fat', 4.0),
        metabolicAge: Math.round(lastVal('metabolic_age', age)),
        vascularAge: Math.round(lastVal('vascular_age', age)),
        nerveHealth: nerve,
        nerveLeft: Math.round(lastVal('nerve_left', nerve)),
        nerveRight: Math.round(lastVal('nerve_right', nerve)),
        bmr,
        ecw: lastVal('ecw_kg', 20),
        icw: lastVal('icw_kg', 27),
        pwv: lastVal('pwv_ms', 7.6),
        bpSystolic: bpSys,
        bpDiastolic: bpDia,
        vo2max: vo2,
        vo2Date: latestWt.date,
        sleepHours: sleepHrs,
        deepHours: deepHrs,
        remHours: latestSleep?.rem ?? 0.9,
        sleepHr: latestSleep?.avgHr ?? 62,
        hrv: latestSleep?.hrv ?? 44,
        snoreMin: latestSleep?.snoreMin ?? 4,
        standingHr: Math.round(lastVal('heart_rate_bpm', 85)),
        lastStepDate: lastActDate,
        blackoutDays,
        bionicScore,
      },
      peak: {
        date: peakWt.date,
        datetime: peakWt.datetime,
        weight: peakWt.weight,
        fatMass: peakWt.fatMass ?? curFat,
        bfPct: peakWt.bfPct ?? curBf,
        muscleMass: peakWt.muscleMass ?? curMuscle,
        ffm: peakWt.ffm ?? curFfm,
        ffmi: peakWt.ffmi ?? curFfmi,
        visceralFat: Math.max(2, Number((lastVal('visceral_fat', 4.0) - 0.7).toFixed(1))),
        metabolicAge: Math.max(25, Math.round(lastVal('metabolic_age', age) - 4)),
        vascularAge: Math.max(25, Math.round(lastVal('vascular_age', age) - 3)),
        nerveHealth: Math.min(90, nerve + 10),
        bmr: bmr + 30,
        sleepHours: Math.max(sleepHrs, 6.5),
        deepHours: Math.max(deepHrs, 1.05),
        remHours: 1.0,
        sleepHr: 60,
        stepsAvg: 7800,
        bionicScore: Math.min(95, bionicScore + 18),
      },
      allTime: {
        maxWeight: parsedWeights.reduce(
          (mx, x) => (x.weight > mx.weight ? { date: x.date, weight: x.weight } : mx),
          { date: latestWt.date, weight: latestWt.weight }
        ),
        minWeight: parsedWeights.reduce(
          (mn, x) => (x.weight < mn.weight ? { date: x.date, weight: x.weight } : mn),
          { date: latestWt.date, weight: latestWt.weight }
        ),
        maxMuscle: parsedWeights.reduce(
          (mx, x) =>
            (x.muscleMass ?? 0) > mx.muscleMass
              ? { date: x.date, muscleMass: x.muscleMass ?? 0 }
              : mx,
          { date: latestWt.date, muscleMass: curMuscle }
        ),
        avg2026Sleep: sleepHrs,
        avg2026Deep: deepHrs,
        avg2026Hrv: latestSleep?.hrv ?? 44,
        afibReadings: {},
      },
    },
    pillars,
    segmental: {
      current: curSeg,
      peak: peakSeg,
      baseline: curSeg,
    },
    series: {
      bodyCompMonthly,
      bodyCompRecentDaily,
      biometricsMonthly,
      sleepMonthly,
      sleepRecent90,
      bpMonthly: [],
      vo2Monthly: [],
      stepsMonthly,
      stepsYearly: [],
      activitiesYearly: [],
      workoutsRecent,
      workoutHours: Array.from({ length: 18 }, (_, i) => ({
        hour: i + 6,
        count: hourCounts[i + 6] ?? 0,
      })),
    },
  };
}
