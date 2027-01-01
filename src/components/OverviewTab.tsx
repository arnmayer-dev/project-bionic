import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  AlertTriangle,
  TrendingDown,
  Flame,
  Moon,
  HeartPulse,
  Activity,
  Target,
  Zap,
  ShieldAlert,
  ArrowRight,
  Gauge,
  TrendingUp,
} from 'lucide-react';
import { ClientDataset, Benchmark } from '../types/bionic';
import { runPhysiologyEngine, type DailyNutritionPoint } from '../lib/physiologyEngine';
import { AutopilotPlanCard } from './AutopilotPlanCard';
import { supabase } from '../lib/supabase';
import type { Session } from '@supabase/supabase-js';

interface OverviewTabProps {
  client: ClientDataset;
  benchmark: Benchmark;
  session: Session | null;
  onNavigate: (tab: string) => void;
  onOpenPhysiquePicker: () => void;
  onOpenVault: () => void;
  latestOverride?: { weight: number; bfPct: number; muscleMass: number; date: string } | null;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  client,
  benchmark,
  session,
  onNavigate,
  onOpenPhysiquePicker,
  onOpenVault,
  latestOverride,
}) => {
  const [range, setRange] = useState<'1Y' | '2Y' | 'ALL'>('1Y');
  const [dailyNutrition, setDailyNutrition] = useState<DailyNutritionPoint[]>([]);

  const loadNutritionHistory = useCallback(async () => {
    if (!session?.user || client.isDemo) {
      setDailyNutrition([]);
      return;
    }
    const cutoff = new Date(Date.now() - 35 * 86400 * 1000).toISOString().slice(0, 10);
    const { data } = await supabase
      .from('bionic_nutrition_logs')
      .select('log_date, calories, protein_g')
      .eq('user_id', session.user.id)
      .gte('log_date', cutoff);

    if (!data) return;
    const byDate = new Map<string, { calories: number; proteinG: number }>();
    for (const row of data as Array<{ log_date: string; calories: number; protein_g: number }>) {
      const curDay = byDate.get(row.log_date) ?? { calories: 0, proteinG: 0 };
      curDay.calories += Number(row.calories || 0);
      curDay.proteinG += Number(row.protein_g || 0);
      byDate.set(row.log_date, curDay);
    }
    setDailyNutrition(
      Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({ date, calories: Math.round(v.calories), proteinG: Math.round(v.proteinG) }))
    );
  }, [session?.user, client.isDemo]);

  useEffect(() => {
    loadNutritionHistory();
  }, [loadNutritionHistory]);

  const cur = client.snapshots.current;
  const peak = client.snapshots.peak;

  const physiology = useMemo(
    () => runPhysiologyEngine(client, benchmark, latestOverride, dailyNutrition),
    [client, benchmark, latestOverride, dailyNutrition]
  );

  const activeWeight = latestOverride?.weight ?? cur.weight;
  const activeBf = latestOverride?.bfPct ?? cur.bfPct;
  const activeMuscle = latestOverride?.muscleMass ?? cur.muscleMass;
  const activeFat = Number(((activeWeight * activeBf) / 100).toFixed(2));
  const activeFfm = Number((activeWeight - activeFat).toFixed(2));
  const activeFfmi = Number((activeFfm / (client.profile.heightM ** 2)).toFixed(2));

  const fatToLose = Math.max(0, Number((physiology.trends.trendFatMassKg - benchmark.fatMass).toFixed(1)));
  const muscleToBuild = Math.max(0, Number((benchmark.muscleMass - physiology.trends.trendMuscleMassKg).toFixed(1)));
  const bfGap = Number(Math.max(0, physiology.trends.trendBfPct - benchmark.bfPct).toFixed(1));

  const chartData = useMemo(() => {
    if (range === '1Y') {
      return physiology.trends.seriesWithTrend.map((d) => ({
        label: d.date.slice(5),
        fullDate: d.date,
        weight: d.weight,
        trendWeight: d.trendWeight,
        bfPct: d.bfPct,
        muscleMass: d.muscleMass,
      }));
    }
    const months = client.series.bodyCompMonthly;
    const sliced = range === '2Y' ? months.slice(-25) : months;
    return sliced.map((m) => ({
      label: m.month,
      fullDate: m.month,
      weight: m.weight,
      trendWeight: m.weight,
      bfPct: m.bfPct,
      muscleMass: m.muscleMass,
    }));
  }, [range, client, physiology.trends.seriesWithTrend]);

  // Dynamic Y axis domain so 61kg female clients and 104kg male clients both frame cleanly
  const kgDomain = useMemo(() => {
    const vals = [
      activeWeight,
      activeMuscle,
      benchmark.weight,
      benchmark.muscleMass,
      peak.weight,
    ];
    const lo = Math.max(25, Math.floor((Math.min(...vals) - 6) / 5) * 5);
    const hi = Math.ceil((Math.max(...vals) + 6) / 5) * 5;
    return [lo, hi] as [number, number];
  }, [activeWeight, activeMuscle, benchmark, peak]);

  const calcProgress = (currentVal: number, startVal: number, targetVal: number) => {
    if (startVal === targetVal) return 100;
    const p = ((startVal - currentVal) / (startVal - targetVal)) * 100;
    return Math.max(4, Math.min(100, Math.round(p)));
  };

  const getIcon = (sev: string, idx: number) => {
    if (sev === 'clinical') return ShieldAlert;
    if (idx === 0) return TrendingDown;
    if (idx === 1) return Flame;
    if (idx === 2) return Moon;
    return HeartPulse;
  };

  const readinessBadgeClass =
    physiology.readiness.tier === 'PRIME'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
      : physiology.readiness.tier === 'STEADY'
        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
        : 'bg-amber-500/20 text-amber-300 border-amber-400/40';

  const topLever = physiology.bottlenecks[0] ?? null;

  return (
    <div className="space-y-6">
      {/* ADAPTIVE PHYSIOLOGY ENGINE: DAILY READINESS & EMA TREND GPS */}
      <div className="bionic-card-glow rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-900 border border-cyan-500/30 flex flex-col items-center justify-center shrink-0">
              <span className="text-base font-mono-num font-bold text-white leading-none">
                {physiology.readiness.score}
              </span>
              <span className="text-[8px] font-mono-num uppercase text-cyan-400 mt-0.5">RDY</span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                  Daily Readiness &amp; Physiology GPS
                </span>
                <span className={`text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-full border ${readinessBadgeClass}`}>
                  {physiology.readiness.tier}
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  Target: {benchmark.shortName}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {physiology.readiness.trainingDirective}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-right">
              <div className="text-[9px] font-mono-num uppercase tracking-wider text-slate-400">
                7d EMA Trend
              </div>
              <div className="text-sm font-mono-num font-bold text-cyan-300">
                {physiology.trends.trendWeightKg.toFixed(1)} kg
                <span className="text-[10px] font-normal text-slate-400 ml-1">
                  ({physiology.trends.scaleNoiseKg >= 0 ? '+' : ''}
                  {physiology.trends.scaleNoiseKg.toFixed(1)} scale)
                </span>
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-right">
              <div className="text-[9px] font-mono-num uppercase tracking-wider text-slate-400">
                {physiology.adaptiveTdee.status === 'calibrated'
                  ? 'Adaptive TDEE ✓'
                  : `Hall/Forbes TDEE (${physiology.adaptiveTdee.validLoggedDays}/${physiology.adaptiveTdee.requiredDays}d)`}
              </div>
              <div className="text-sm font-mono-num font-bold text-emerald-300">
                {physiology.adaptiveTdee.activeTdeeKcal.toLocaleString()}
                <span className="text-[10px] font-normal text-slate-400 ml-1">
                  {physiology.adaptiveTdee.deltaVsModelKcal !== null
                    ? `(${physiology.adaptiveTdee.deltaVsModelKcal >= 0 ? '+' : ''}${physiology.adaptiveTdee.deltaVsModelKcal})`
                    : 'kcal'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Personal-Baseline Signals */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {physiology.readiness.signals.map((sig) => (
            <div
              key={sig.label}
              className="rounded-xl bg-slate-900/75 border border-slate-800/90 px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
                  {sig.label}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    sig.status === 'good'
                      ? 'bg-emerald-400'
                      : sig.status === 'caution'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                  }`}
                />
              </div>
              <div className="text-xs font-mono-num font-bold text-white mt-0.5 truncate">
                {sig.currentText}
              </div>
              <div className="text-[10px] font-mono-num text-slate-500 mt-0.5 truncate">
                {sig.baselineText}
              </div>
            </div>
          ))}
        </div>

        {/* #1 Preset Bottleneck Callout */}
        {topLever && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-start gap-2 text-xs">
              <TrendingUp className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-cyan-300">#1 Lever: {topLever.title}</span>
                <span className="text-slate-400"> — {topLever.prescription}</span>
              </div>
            </div>
            <button
              onClick={() => onNavigate(topLever.targetTab)}
              className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[11px] font-semibold text-cyan-200 flex items-center gap-1 shrink-0 cursor-pointer self-start sm:self-center"
            >
              Open <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* PROJECT BIONIC AUTOPILOT: CONCRETE DAILY PLAN, WOOLIES SHOPPING LIST & MEAL LOGGER */}
      <AutopilotPlanCard
        session={session}
        isLiveVault={!client.isDemo}
        benchmark={benchmark}
        coachSummary={physiology.coachSummary}
        onOpenVault={onOpenVault}
        onNutritionChanged={loadNutritionHistory}
      />

      {/* HERO: BIONIC STATUS & PHYSIQUE GAP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Bionic Score + Narrative */}
        <div className="lg:col-span-5 bionic-card-glow rounded-2xl p-6 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-mono-num uppercase tracking-widest text-cyan-400 flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    cur.bionicScore >= 80
                      ? 'bg-emerald-400'
                      : cur.bionicScore >= 60
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                />
                {client.archetype.toUpperCase()}
              </span>
              <span className="text-xs font-mono-num text-slate-400">
                {latestOverride ? `Updated ${latestOverride.date}` : `Scan ${cur.date}`}
              </span>
            </div>

            <div className="flex items-center gap-6 my-2">
              {/* Circular Score Ring */}
              <div className="relative w-28 h-28 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="rgba(148,163,184,0.12)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="rgba(16,185,129,0.28)"
                    strokeWidth="8"
                    strokeDasharray={`${(peak.bionicScore / 100) * 264} 264`}
                    strokeLinecap="round"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#00E5FF"
                    strokeWidth="8"
                    strokeDasharray={`${(cur.bionicScore / 100) * 264} 264`}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-display font-bold text-white font-mono-num">
                    {cur.bionicScore}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    BIONIC IDX
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-display font-bold text-white leading-tight">
                  {client.headline}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">{client.narrative}</p>
              </div>
            </div>
          </div>

          {/* 3-Stage Comparison Strip */}
          <div className="grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-slate-800/80">
            <div className="bg-slate-900/70 rounded-xl p-3 border border-rose-500/20">
              <div className="text-[10px] uppercase tracking-wider text-rose-400 font-semibold truncate">
                Now ({cur.date.slice(5)})
              </div>
              <div className="text-lg font-mono-num font-bold text-white mt-0.5">
                {activeWeight.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-400">kg</span>
              </div>
              <div className="text-[11px] font-mono-num text-rose-300 whitespace-nowrap">
                {activeBf.toFixed(1)}% · EMA {physiology.trends.trendWeightKg.toFixed(1)}
              </div>
            </div>

            <div className="bg-slate-900/70 rounded-xl p-3 border border-emerald-500/25">
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                Proven Peak
              </div>
              <div className="text-lg font-mono-num font-bold text-white mt-0.5">
                {peak.weight.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-400">kg</span>
              </div>
              <div className="text-[11px] font-mono-num text-emerald-300 whitespace-nowrap">
                {peak.bfPct.toFixed(1)}% · {peak.muscleMass.toFixed(1)}kg M
              </div>
            </div>

            <button
              onClick={onOpenPhysiquePicker}
              className="text-left bg-cyan-950/40 hover:bg-cyan-950/65 rounded-xl p-3 border border-cyan-400/35 transition cursor-pointer"
            >
              <div className="text-[10px] uppercase tracking-wider text-cyan-300 font-semibold truncate">
                {benchmark.shortName}
              </div>
              <div className="text-lg font-mono-num font-bold text-cyan-200 mt-0.5">
                {benchmark.weight.toFixed(1)}{' '}
                <span className="text-xs font-normal text-cyan-400/70">kg</span>
              </div>
              <div className="text-[11px] font-mono-num text-cyan-300 whitespace-nowrap">
                {benchmark.bfPct.toFixed(1)}% · {benchmark.muscleMass.toFixed(1)}kg M
              </div>
            </button>
          </div>
        </div>

        {/* Middle: Radar Chart of 5 Pillars */}
        <div className="lg:col-span-4 bionic-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <div>
              <h3 className="text-sm font-display font-semibold text-white">
                5-Pillar Bionic Profile
              </h3>
              <p className="text-xs text-slate-400">
                Current ({cur.bionicScore}) vs Peak ({peak.bionicScore}) vs Target
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 text-cyan-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400" /> Now
              </span>
              <span className="flex items-center gap-1 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Peak
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[235px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={client.pillars} cx="50%" cy="52%" outerRadius="72%">
                <PolarGrid stroke="rgba(148,163,184,0.18)" />
                <PolarAngleAxis
                  dataKey="pillar"
                  tick={{ fill: '#CBD5E1', fontSize: 11, fontWeight: 500 }}
                />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name="Bionic Target"
                  dataKey="target"
                  stroke="rgba(148,163,184,0.35)"
                  fill="rgba(148,163,184,0.06)"
                  strokeDasharray="3 3"
                />
                <Radar
                  name="Proven Peak"
                  dataKey="peak"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Radar
                  name="Current"
                  dataKey="current"
                  stroke="#00E5FF"
                  fill="#00E5FF"
                  fillOpacity={0.28}
                  strokeWidth={2.5}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1220',
                    borderColor: 'rgba(0,229,255,0.25)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Mission Delta Targets */}
        <div className="lg:col-span-3 bionic-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-semibold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-cyan-400" />
              Physique Mission Gap
            </h3>
            <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
              ~{physiology.defaultTrajectory.etaWeek ?? benchmark.weeksEst} WKS
            </span>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Fat Mass to Shed</span>
                <span className="font-mono-num font-semibold text-rose-400">-{fatToLose} kg</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 rounded-full"
                  style={{ width: `${calcProgress(activeFat, activeFat + 6, benchmark.fatMass)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono-num text-slate-500 mt-1">
                <span>
                  Now: {activeFat.toFixed(1)}kg ({activeBf.toFixed(1)}%)
                </span>
                <span>
                  Goal: {benchmark.fatMass}kg ({benchmark.bfPct}%)
                </span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Lean Muscle to Add</span>
                <span className="font-mono-num font-semibold text-cyan-300">
                  +{muscleToBuild} kg
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.round((activeMuscle / benchmark.muscleMass) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono-num text-slate-500 mt-1">
                <span>
                  Now: {activeMuscle.toFixed(1)}kg (FFMI {activeFfmi.toFixed(1)})
                </span>
                <span>
                  Goal: {benchmark.muscleMass}kg (FFMI {benchmark.ffmi})
                </span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Deep Sleep Recovery</span>
                <span className="font-mono-num font-semibold text-amber-300">
                  +{Math.max(0, Math.round((benchmark.deepHours - cur.deepHours) * 60))} min/nt
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-400 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.round((cur.deepHours / benchmark.deepHours) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono-num text-slate-500 mt-1">
                <span>
                  Now: {Math.round(cur.deepHours * 60)}m ({cur.sleepHours}h tot)
                </span>
                <span>
                  Goal: {Math.round(benchmark.deepHours * 60)}m ({benchmark.sleepHours}h)
                </span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Aerobic Engine (VO2max)</span>
                <span className="font-mono-num font-semibold text-emerald-300">
                  {benchmark.vo2max > cur.vo2max
                    ? `+${benchmark.vo2max - cur.vo2max} pts`
                    : 'Target Met ✓'}
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.round((cur.vo2max / benchmark.vo2max) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono-num text-slate-500 mt-1">
                <span>Now: {cur.vo2max} mL/kg/min</span>
                <span>Goal: {benchmark.vo2max}+</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigate('body')}
            className="w-full py-2.5 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Simulate {bfGap}% BF Drop to {benchmark.shortName}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* BODY COMPOSITION TIMELINE */}
      <div className="bionic-card rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              Body Composition Trajectory ({client.profile.dataSpan})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {client.profile.totalWeighIns.toLocaleString()} scans · Scaled to{' '}
              <strong className="text-cyan-300">{benchmark.label}</strong> ({benchmark.actor})
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
            {(['1Y', '2Y', 'ALL'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-semibold transition cursor-pointer ${
                  range === r
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {r === '1Y' ? '14M Daily' : r === '2Y' ? '2Y Monthly' : 'Full History'}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="weightFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#00E5FF" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                minTickGap={28}
                axisLine={{ stroke: 'rgba(148,163,184,0.15)' }}
              />
              <YAxis
                yAxisId="kg"
                domain={kgDomain}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                unit="kg"
                axisLine={false}
              />
              <YAxis
                yAxisId="pct"
                orientation="right"
                domain={[6, 36]}
                tick={{ fill: '#F59E0B', fontSize: 11 }}
                unit="%"
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0A101D',
                  borderColor: 'rgba(0,229,255,0.25)',
                  borderRadius: 12,
                  fontSize: 12,
                }}
                labelFormatter={(l, payload) => payload?.[0]?.payload?.fullDate ?? l}
              />
              <ReferenceLine
                yAxisId="kg"
                y={benchmark.weight}
                stroke="#00E5FF"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
                label={{
                  value: `Target Wt ${benchmark.weight}kg`,
                  position: 'insideTopLeft',
                  fill: '#22D3EE',
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                yAxisId="pct"
                y={benchmark.bfPct}
                stroke="#10B981"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
                label={{
                  value: `Target BF ${benchmark.bfPct}%`,
                  position: 'insideBottomLeft',
                  fill: '#34D399',
                  fontSize: 10,
                }}
              />
              <Area
                yAxisId="kg"
                type="monotone"
                dataKey="weight"
                name="Scale Weight (kg)"
                stroke="#00E5FF"
                strokeOpacity={range === '1Y' ? 0.55 : 1}
                strokeWidth={range === '1Y' ? 1.5 : 2.2}
                fill="url(#weightFill)"
                connectNulls
              />
              {range === '1Y' && (
                <Line
                  yAxisId="kg"
                  type="monotone"
                  dataKey="trendWeight"
                  name="7d EMA Trend (kg)"
                  stroke="#F8FAFC"
                  strokeWidth={2.4}
                  dot={false}
                  connectNulls
                />
              )}
              <Line
                yAxisId="kg"
                type="monotone"
                dataKey="muscleMass"
                name="Muscle Mass (kg)"
                stroke="#10B981"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
              <Line
                yAxisId="pct"
                type="monotone"
                dataKey="bfPct"
                name="Body Fat (%)"
                stroke="#F59E0B"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center gap-5 mt-3 pt-3 border-t border-slate-800/70 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-cyan-400 inline-block" /> Scale Wt (kg)
          </span>
          {range === '1Y' && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-100 inline-block" /> 7d EMA Trend
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Muscle Mass (kg)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-400 inline-block" /> Body Fat (%)
          </span>
          <span className="ml-auto font-mono-num text-[11px] text-slate-400">
            Peak Wt: <strong className="text-slate-200">{client.snapshots.allTime.maxWeight.weight}kg</strong> · Best BF:{' '}
            <strong className="text-emerald-300">{peak.bfPct}%</strong> ({peak.date})
          </span>
        </div>
      </div>

      {/* DIAGNOSTIC MATRIX */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-display font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Forensic Telemetry Diagnostics ({client.diagnostics.length} Key Findings)
          </h3>
          <span className="text-xs text-slate-500">
            {client.isDemo ? 'Synthetic client dataset' : 'Private local export'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {client.diagnostics.map((item, idx) => {
            const Icon = getIcon(item.severity, idx);
            const styles =
              item.severity === 'critical'
                ? 'border-rose-500/25 hover:border-rose-400/45 bg-rose-950/10'
                : item.severity === 'clinical'
                  ? 'border-purple-500/30 hover:border-purple-400/50 bg-purple-950/10'
                  : 'border-amber-500/25 hover:border-amber-400/45 bg-amber-950/10';
            const badgeStyle =
              item.severity === 'critical'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                : item.severity === 'clinical'
                  ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

            return (
              <div
                key={item.title}
                className={`bionic-card rounded-2xl p-4 border transition flex flex-col justify-between ${styles}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-slate-200 shrink-0" />
                      <h4 className="text-sm font-display font-semibold text-white">
                        {item.title}
                      </h4>
                    </div>
                    <span
                      className={`text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-md border shrink-0 ${badgeStyle}`}
                    >
                      {item.metric}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.detail}</p>
                </div>

                <button
                  onClick={() => onNavigate(item.targetTab)}
                  className="mt-3 pt-2.5 border-t border-slate-800/70 text-xs font-semibold text-cyan-300 hover:text-cyan-200 flex items-center justify-between cursor-pointer"
                >
                  <span>{item.action}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
