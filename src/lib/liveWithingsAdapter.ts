import { supabase } from './supabase';
import type { ClientDataset, DiagnosticItem, SegmentSnapshot } from '../types/bionic';
import type { BenchmarkId } from '../data/presets';

function avg(arr: Array<number | null | undefined>): number | null {
  const vals = arr.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (vals.length === 0) return null;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

async function fetchAllPages<T = any>(
  table: string,
  userId: string,
  orderCol: string,
  maxRows = 50000
): Promise<T[]> {
  const pageSize = 1000;
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order(orderCol, { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    out.push(...(data as T[]));
    if (data.length < pageSize) break;
  }
  return out;
}

function normalizeSegmentSnapshot(rawSegs: any, dateStr: string): SegmentSnapshot {
  const get = (name: string, fallbackM: number, fallbackF: number) => {
    const s = rawSegs?.[name] ?? {};
    const m = Number(s.muscle ?? fallbackM);
    const f = Number(s.fat ?? fallbackF);
    const ffm = Number(s.ffm ?? Number((m * 1.05).toFixed(1)));
    const tot = ffm + f;
    return {
      muscle: Number(m.toFixed(1)),
      fat: Number(f.toFixed(1)),
      ffm: Number(ffm.toFixed(1)),
      bfPct: tot > 0 ? Number(((f / tot) * 100).toFixed(1)) : 0,
    };
  };
  return {
    datetime: dateStr,
    date: dateStr.slice(0, 10),
    segments: {
      Torso: get('Torso', 35.0, 11.0),
      'Left Arm': get('Left Arm', 4.0, 1.0),
      'Right Arm': get('Right Arm', 4.3, 0.9),
      'Left leg': get('Left leg', 10.5, 3.1),
      'Right leg': get('Right leg', 10.9, 3.0),
    },
  };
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

export async function loadLiveVaultClient(
  userId: string,
  userEmail: string
): Promise<ClientDataset | null> {
  const [profRes, meas, sleeps, acts, works] = await Promise.all([
    supabase.from('bionic_profiles').select('*').eq('user_id', userId).maybeSingle(),
    fetchAllPages('withings_measurements', userId, 'measured_at'),
    fetchAllPages('withings_sleep', userId, 'started_at'),
    fetchAllPages('withings_daily_activity', userId, 'activity_date'),
    fetchAllPages('withings_workouts', userId, 'started_at'),
  ]);

  const prof = profRes.data;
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
    const ffm =
      r.ffm_kg !== null ? Number(r.ffm_kg) : fm !== null ? Number((wt - fm).toFixed(2)) : null;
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
      hydration:
        r.hydration_kg !== null
          ? Number(r.hydration_kg)
          : ffm
            ? Number((ffm * 0.71).toFixed(1))
            : 46,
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
  const recentBfCandidates = parsedWeights.filter((w) => w.date >= '2026-01-01' && w.bfPct !== null);
  const bfPool = recentBfCandidates.length > 0 ? recentBfCandidates : parsedWeights.filter((w) => w.bfPct !== null);
  const peakWt =
    bfPool.reduce((best, cur) => ((cur.bfPct ?? 99) < (best.bfPct ?? 99) ? cur : best), latestWithBf) ??
    latestWithBf;

  // Group weights by month (full 11Y history)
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

  const bodyCompRecentDaily = parsedWeights
    .filter((w) => w.date >= '2025-11-01')
    .map((d) => ({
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
    if (ym < '2024-01') continue;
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

  // Sleep mapping (all nights for monthly chart, last 90 for nightly chart)
  const allSleepMapped = sleeps.map((s) => {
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

  const sleepRecent90 = allSleepMapped.slice(-90);
  const slByMonth = new Map<string, typeof allSleepMapped>();
  for (const n of allSleepMapped) {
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

  // Steps monthly (+ fill blackout months cleanly up to current month if silent)
  const stByMonth = new Map<string, number[]>();
  for (const a of acts) {
    const ym = String(a.activity_date).slice(0, 7);
    const arr = stByMonth.get(ym) ?? [];
    arr.push(Number(a.steps ?? 0));
    stByMonth.set(ym, arr);
  }
  const stepsMonthly: Array<{ month: string; avg: number; days: number; blackout?: boolean }> = Array.from(
    stByMonth.entries()
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      avg: Math.round(arr.reduce((x, y) => x + y, 0) / arr.length),
      days: arr.length,
    }));

  const currentYm = now.toISOString().slice(0, 7);
  if (stepsMonthly.length > 0) {
    let cursor = stepsMonthly[stepsMonthly.length - 1].month;
    while (cursor < currentYm) {
      const [yy, mm] = cursor.split('-').map(Number);
      const nextDate = new Date(Date.UTC(yy, mm, 1));
      cursor = nextDate.toISOString().slice(0, 7);
      if (!stByMonth.has(cursor)) {
        stepsMonthly.push({ month: cursor, avg: 0, days: 0, blackout: true });
      }
    }
  }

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
  const bestSleep = sleepMonthly
    .filter((m) => m.month >= '2026-01')
    .reduce((b, x) => ((x.total ?? 0) > (b.total ?? 0) ? x : b), latestSleep);

  const sleepHrs = latestSleep?.total ?? 6.0;
  const deepHrs = latestSleep?.deep ?? 0.6;
  const vo2 = lastVal('vo2max', 30);

  const latestBpMonthRows = meas.filter((m) => m.systolic_mmhg !== null && m.diastolic_mmhg !== null);
  const bpByMonth = new Map<string, Array<{ sys: number; dia: number }>>();
  for (const m of latestBpMonthRows) {
    const ym = String(m.measured_at).slice(0, 7);
    const arr = bpByMonth.get(ym) ?? [];
    arr.push({ sys: Number(m.systolic_mmhg), dia: Number(m.diastolic_mmhg) });
    bpByMonth.set(ym, arr);
  }
  const bpMonthly = Array.from(bpByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      systolic: avg(arr.map((x) => x.sys)),
      diastolic: avg(arr.map((x) => x.dia)),
      count: arr.length,
    }));

  const vo2ByMonth = new Map<string, number[]>();
  for (const m of meas) {
    if (m.vo2max === null || m.vo2max === undefined) continue;
    const ym = String(m.measured_at).slice(0, 7);
    const arr = vo2ByMonth.get(ym) ?? [];
    arr.push(Number(m.vo2max));
    vo2ByMonth.set(ym, arr);
  }
  const vo2Monthly = Array.from(vo2ByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, arr]) => ({
      month,
      value: avg(arr),
    }));

  // Average BP across the most recent 14 days (or 2026+ fallback) so Hilo daily summaries show promptly
  const fourteenDaysAgoIso = new Date(Date.now() - 14 * 86400 * 1000).toISOString();
  const recent14dBp = latestBpMonthRows.filter((m) => String(m.measured_at) >= fourteenDaysAgoIso);
  const recentBpPool =
    recent14dBp.length > 0
      ? recent14dBp
      : latestBpMonthRows.filter((m) => String(m.measured_at) >= '2026-01-01');
  const bpSys = Math.round(
    avg(recentBpPool.map((x) => Number(x.systolic_mmhg))) ?? lastVal('systolic_mmhg', 117)
  );
  const bpDia = Math.round(
    avg(recentBpPool.map((x) => Number(x.diastolic_mmhg))) ?? lastVal('diastolic_mmhg', 77)
  );

  const nerve = Math.round(lastVal('nerve_health_score', 32));
  const visceral = lastVal('visceral_fat', 4.3);
  const metAge = Math.round(lastVal('metabolic_age', age));
  const vascAge = Math.round(lastVal('vascular_age', age));
  const bmr = Math.round(lastVal('bmr_kcal', Math.round(370 + 21.6 * curFfm)));

  const scoreLean = Math.max(15, Math.min(98, Math.round(100 - (curBf - 10.5) * 4.6)));
  const scoreMus = Math.max(35, Math.min(98, Math.round(40 + (curFfmi - 18) * 15)));
  const scoreSlp = Math.max(
    15,
    Math.min(98, Math.round(Math.min(60, (sleepHrs / 7.5) * 60) + Math.min(40, (deepHrs / 1.3) * 40)))
  );
  const scoreCardio = Math.max(30, Math.min(98, Math.round(bpSys <= 125 ? 48 + (vo2 - 30) * 2.5 : 42 + (vo2 - 30) * 2)));

  const lastActDate = acts.length > 0 ? String(acts[acts.length - 1].activity_date) : latestWt.date;
  const blackoutDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(lastActDate).getTime()) / (86400 * 1000))
  );
  const scoreCons = blackoutDays > 60 ? 18 : blackoutDays > 14 ? 48 : blackoutDays > 3 ? 72 : 90;
  const bionicScore = Math.round((scoreLean + scoreMus + scoreSlp + scoreCardio + scoreCons) / 5);

  const peakBfScore = Math.max(15, Math.min(98, Math.round(100 - ((peakWt.bfPct ?? curBf) - 10.5) * 4.6)));
  const peakMusScore = Math.max(35, Math.min(98, Math.round(40 + ((peakWt.ffmi ?? curFfmi) - 18) * 15)));
  const peakSlpScore = Math.max(
    20,
    Math.min(
      98,
      Math.round(
        Math.min(60, ((bestSleep?.total ?? 6.3) / 7.5) * 60) +
          Math.min(40, ((bestSleep?.deep ?? 1.05) / 1.3) * 40)
      )
    )
  );
  const peakBionicScore = Math.round((peakBfScore + peakMusScore + peakSlpScore + 62 + 78) / 5);

  const pillars = [
    { pillar: 'Leanness', current: scoreLean, peak: peakBfScore, target: 95, detail: `${curBf}% BF` },
    { pillar: 'Lean Muscle', current: scoreMus, peak: peakMusScore, target: 95, detail: `FFMI ${curFfmi} (${curMuscle} kg)` },
    { pillar: 'Sleep & Deep', current: scoreSlp, peak: peakSlpScore, target: 95, detail: `${sleepHrs}h / ${Math.round(deepHrs * 60)}m deep` },
    { pillar: 'Cardio & VO2', current: scoreCardio, peak: 62, target: 92, detail: `VO2max ${vo2}, BP ${bpSys}/${bpDia}` },
    { pillar: 'Consistency', current: scoreCons, peak: 78, target: 95, detail: blackoutDays > 7 ? `Last activity ${blackoutDays}d ago` : 'Live Apple Health sync active' },
  ];

  // Real Segmental Body Scan snapshots (Latest vs Peak)
  const segRows = meas.filter((m) => m.segments && Object.keys(m.segments).length >= 5);
  const latestSegRow = segRows[segRows.length - 1];
  const peakSegRow =
    segRows.find((m) => String(m.measured_at).startsWith(peakWt.date)) ??
    segRows.find((m) => String(m.measured_at).startsWith('2026-05')) ??
    segRows[0];

  const curSeg = latestSegRow
    ? normalizeSegmentSnapshot(latestSegRow.segments, String(latestSegRow.measured_at))
    : defaultSegments(curFat, curMuscle, latestWt.datetime);
  const peakSeg = peakSegRow
    ? normalizeSegmentSnapshot(peakSegRow.segments, String(peakSegRow.measured_at))
    : defaultSegments(peakWt.fatMass ?? curFat * 0.8, peakWt.muscleMass ?? curMuscle, peakWt.datetime);

  const fatDeltaVsPeak = Number((curFat - (peakWt.fatMass ?? curFat)).toFixed(1));
  const torsoDelta = Number((curSeg.segments.Torso.fat - peakSeg.segments.Torso.fat).toFixed(1));

  const diagnostics: DiagnosticItem[] = [
    {
      severity: fatDeltaVsPeak > 2.5 ? 'critical' : 'warning',
      title: fatDeltaVsPeak > 2.5 ? 'Body Fat Rebound vs. Peak' : 'Live Body Composition Status',
      metric: `${latestWt.weight} kg · ${curBf}% BF`,
      detail:
        fatDeltaVsPeak > 2.5
          ? `Fat mass is +${fatDeltaVsPeak} kg above your ${peakWt.date} best (${peakWt.bfPct}% BF, ${peakWt.weight} kg). Muscle sits at ${curMuscle} kg (FFMI ${curFfmi}).`
          : `Holding ${latestWt.weight} kg at ${curBf}% BF with ${curMuscle} kg muscle (FFMI ${curFfmi}) across ${parsedWeights.length} logged days.`,
      action: 'Restart Protocol',
      targetTab: 'protocol',
    },
    {
      severity: torsoDelta > 2.0 ? 'critical' : 'warning',
      title: 'Torso & Visceral Fat Distribution',
      metric: `${curSeg.segments.Torso.fat} kg Torso · VF ${visceral}`,
      detail: `Torso carries ${curSeg.segments.Torso.fat} kg fat (${torsoDelta >= 0 ? `+${torsoDelta}` : torsoDelta} kg vs. peak scan) with Visceral Fat ${visceral} and Metabolic Age ${metAge}.`,
      action: 'Inspect Body Scan',
      targetTab: 'body',
    },
    {
      severity: deepHrs < 0.75 || sleepHrs < 6.2 ? 'critical' : 'warning',
      title: deepHrs < 0.75 ? 'Deep Sleep Deficit' : 'Sleep Recovery Telemetry',
      metric: `${sleepHrs}h · ${Math.round(deepHrs * 60)}m Deep`,
      detail: `Recent sleep averages ${sleepHrs}h with ${Math.round(deepHrs * 60)} min deep sleep (${sleeps.length} nights on record). Lifting before 19:00 and hitting 7.5h is the #1 anabolic lever.`,
      action: 'Open Sleep Lab',
      targetTab: 'sleep',
    },
    {
      severity: blackoutDays > 14 ? 'warning' : 'clinical',
      title: blackoutDays > 14 ? `${blackoutDays}-Day Step Tracking Gap` : 'Daily Activity Sync Active',
      metric: blackoutDays > 14 ? `Last: ${lastActDate}` : 'Synced Live',
      detail:
        blackoutDays > 14
          ? `No daily steps logged since ${lastActDate}. Running your iPhone Apple Shortcut daily will automatically close this gap and track your 9,000-step floor.`
          : `Activity telemetry is up to date through ${lastActDate} across ${acts.length.toLocaleString()} logged days.`,
      action: 'Audit Activity',
      targetTab: 'cardio',
    },
    {
      severity: vo2 < 35 ? 'warning' : 'clinical',
      title: 'Aerobic Ceiling (VO2max) vs. BP',
      metric: `VO2 ${vo2} · BP ${bpSys}/${bpDia}`,
      detail: `Blood pressure (${bpSys}/${bpDia} mmHg) and PWV (${lastVal('pwv_ms', 7.7)} m/s) are strong foundations; raising VO2max from ${vo2} to 42+ via Zone 2 + Norwegian 4×4 is the biggest longevity upgrade.`,
      action: 'Cardio Telemetry',
      targetTab: 'cardio',
    },
    {
      severity: 'clinical',
      title: nerve < 50 ? 'Low Foot Nerve Health Score' : 'Nerve & Vascular Longevity',
      metric: `${nerve} / 100 · VA ${vascAge}`,
      detail:
        nerve < 50
          ? `Body Scan foot nerve score sits at ${nerve} (<50 threshold). Non-diagnostic — flag for routine GP check (HbA1c, fasting insulin, Vitamin B12).`
          : `Foot nerve score (${nerve}) and Vascular Age (${vascAge} yrs) are within target range.`,
      action: 'Clinical Watchlist',
      targetTab: 'cardio',
    },
  ];

  return {
    clientId: `live-vault-${userId}`,
    isDemo: false,
    archetype: 'Live Cloud Vault (RLS-Protected)',
    headline:
      fatDeltaVsPeak > 2.5
        ? `Bleak baseline (${latestWt.weight} kg · ${curBf}% BF) — but your ${peakWt.date.slice(0, 7)} peak (${peakWt.bfPct}%) proves the engine works.`
        : `Live Vault active — ${latestWt.weight} kg at ${curBf}% BF (FFMI ${curFfmi}).`,
    narrative: `Synced across ${parsedWeights.length.toLocaleString()} weigh-in days, ${sleeps.length.toLocaleString()} sleep nights, and ${acts.length.toLocaleString()} step days in your private Sydney Supabase Vault. Append new days automatically via Apple Kurzbefehle.`,
    defaultBenchmark: (prof?.default_benchmark as BenchmarkId) || 'americanPsycho',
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
        visceralFat: visceral,
        metabolicAge: metAge,
        vascularAge: vascAge,
        nerveHealth: nerve,
        nerveLeft: Math.round(lastVal('nerve_left', nerve)),
        nerveRight: Math.round(lastVal('nerve_right', nerve)),
        bmr,
        ecw: lastVal('ecw_kg', 20),
        icw: lastVal('icw_kg', 27),
        pwv: lastVal('pwv_ms', 7.7),
        bpSystolic: bpSys,
        bpDiastolic: bpDia,
        vo2max: vo2,
        vo2Date: latestWt.date,
        sleepHours: sleepHrs,
        deepHours: deepHrs,
        remHours: latestSleep?.rem ?? 0.82,
        sleepHr: latestSleep?.avgHr ?? 62,
        hrv: latestSleep?.hrv ?? 44,
        snoreMin: latestSleep?.snoreMin ?? 7,
        standingHr: Math.round(lastVal('heart_rate_bpm', 91)),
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
        visceralFat: 3.4,
        metabolicAge: 53,
        vascularAge: 54,
        nerveHealth: 44,
        bmr: bmr + 45,
        sleepHours: bestSleep?.total ?? 6.3,
        deepHours: bestSleep?.deep ?? 1.05,
        remHours: bestSleep?.rem ?? 1.1,
        sleepHr: bestSleep?.avgHr ?? 60,
        stepsAvg: 7941,
        bionicScore: peakBionicScore,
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
      bpMonthly,
      vo2Monthly,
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
