import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Cell,
} from 'recharts';
import { Moon, Clock, HeartPulse, Wind, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ClientDataset } from '../types/bionic';

interface SleepRecoveryTabProps {
  client: ClientDataset;
}

export const SleepRecoveryTab: React.FC<SleepRecoveryTabProps> = ({ client }) => {
  const sleep2026 = client.series.sleepMonthly.filter((m) => m.month.startsWith('2026'));
  const recent60 = client.series.sleepRecent90.slice(-60);
  const cur = client.snapshots.current;
  const peak = client.snapshots.peak;
  const workoutHours = client.series.workoutHours;

  const lateWorkoutsCount = client.series.workoutsRecent.filter(
    (w) => w.hour !== null && w.hour >= 20
  ).length;
  const totalRecentWorkouts = client.series.workoutsRecent.length;
  const latePct =
    totalRecentWorkouts > 0 ? Math.round((lateWorkoutsCount / totalRecentWorkouts) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bionic-card rounded-2xl p-4 border-rose-500/25">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5 text-rose-400" /> Current Sleep
          </div>
          <div className="text-2xl font-mono-num font-bold text-white mt-1">
            {cur.sleepHours} <span className="text-sm font-normal text-slate-400">hrs</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Peak: {peak.sleepHours}h · Target 7.5h
          </div>
        </div>

        <div className="bionic-card rounded-2xl p-4 border-rose-500/25">
          <div className="text-xs text-slate-400">Deep Sleep</div>
          <div className="text-2xl font-mono-num font-bold text-indigo-300 mt-1">
            {Math.round(cur.deepHours * 60)}{' '}
            <span className="text-sm font-normal text-slate-400">min</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Peak: {Math.round(peak.deepHours * 60)} min/nt
          </div>
        </div>

        <div className="bionic-card rounded-2xl p-4 border-emerald-500/25">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <HeartPulse className="w-3.5 h-3.5 text-emerald-400" /> Night HRV (RMSSD)
          </div>
          <div className="text-2xl font-mono-num font-bold text-emerald-300 mt-1">
            {Math.round(cur.hrv)} <span className="text-sm font-normal text-slate-400">ms</span>
          </div>
          <div className="text-[11px] text-emerald-400/80 mt-0.5">
            {cur.hrv >= 45 ? 'Strong recovery reserve' : cur.hrv >= 35 ? 'Moderate recovery' : 'High sympathetic strain'}
          </div>
        </div>

        <div className="bionic-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Sleep Resting HR</div>
          <div className="text-2xl font-mono-num font-bold text-cyan-300 mt-1">
            {cur.sleepHr} <span className="text-sm font-normal text-slate-400">bpm</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Peak: {peak.sleepHr} bpm</div>
        </div>

        <div className="bionic-card rounded-2xl p-4 border-amber-500/25">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-amber-400" /> Snoring
          </div>
          <div className="text-2xl font-mono-num font-bold text-amber-300 mt-1">
            {cur.snoreMin} <span className="text-sm font-normal text-slate-400">min/nt</span>
          </div>
          <div className="text-[11px] text-amber-400/80 mt-0.5">
            {cur.snoreMin > 10 ? 'Elevated airway load' : cur.snoreMin > 3 ? 'Mild weight-linked snore' : 'Clean airway'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bionic-card rounded-2xl p-6">
          <div className="mb-4">
            <h3 className="text-base font-display font-bold text-white">
              2026 Sleep Architecture Breakdown
            </h3>
            <p className="text-xs text-slate-400">
              Stacked hours (Deep + REM + Light + Awake) across {client.profile.totalSleepNights.toLocaleString()} logged nights
            </p>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sleep2026} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis domain={[0, 9]} tick={{ fill: '#94A3B8', fontSize: 11 }} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101D',
                    borderColor: 'rgba(0,229,255,0.25)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={7.5}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                  label={{ value: '7.5h Anabolic Target', fill: '#34D399', fontSize: 10, position: 'insideTopRight' }}
                />
                <Bar dataKey="deep" stackId="a" name="Deep (h)" fill="#6366F1" />
                <Bar dataKey="rem" stackId="a" name="REM (h)" fill="#00E5FF" />
                <Bar dataKey="light" stackId="a" name="Light (h)" fill="#334155" />
                <Bar dataKey="awake" stackId="a" name="Awake in Bed (h)" fill="rgba(244,63,94,0.45)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bionic-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400" />
                Workout Timing &amp; Circadian Audit
              </h3>
              <span className="text-xs font-mono-num px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {latePct}% after 20:00
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              {latePct >= 40
                ? 'Heavy concentration of sessions after 20:00 spikes evening cortisol and core temperature, directly compressing slow-wave Deep Sleep.'
                : 'Workout start hours mostly respect evening wind-down—protecting melatonin onset and overnight parasympathetic recovery.'}
            </p>
            <div className="h-[175px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workoutHours} margin={{ top: 5, right: 5, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} tickFormatter={(h) => `${h}:00`} />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A101D',
                      borderColor: 'rgba(245,158,11,0.3)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                    labelFormatter={(h) => `Start Hour: ${h}:00`}
                  />
                  <Bar dataKey="count" name="Workouts" radius={[4, 4, 0, 0]}>
                    {workoutHours.map((entry) => (
                      <Cell
                        key={entry.hour}
                        fill={entry.hour >= 20 ? '#F43F5E' : entry.hour >= 18 ? '#F59E0B' : '#00E5FF'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2 text-xs">
            <div className="flex items-start gap-2 text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Complete Resistance Training before 18:30</strong> (or 07:00 morning) so core temp drops before 22:30 lights-out.</span>
            </div>
            <div className="flex items-start gap-2 text-slate-300">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Recovery Rule:</strong> Every extra hour of deep/total sleep measurably protects lean muscle during a caloric cut.</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bionic-card rounded-2xl p-6">
        <div className="mb-4">
          <h3 className="text-base font-display font-bold text-white">
            Last 60 Nights: Sleep Duration vs. Nighttime HRV (RMSSD) &amp; Heart Rate
          </h3>
          <p className="text-xs text-slate-400">
            Tracking autonomic balance overnight for {client.profile.name}
          </p>
        </div>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={recent60} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
              <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} tickFormatter={(d) => d.slice(5)} minTickGap={16} />
              <YAxis yAxisId="h" domain={[0, 9.5]} tick={{ fill: '#94A3B8', fontSize: 11 }} unit="h" />
              <YAxis yAxisId="hr" orientation="right" domain={[20, 95]} tick={{ fill: '#10B981', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0A101D',
                  borderColor: 'rgba(0,229,255,0.25)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <ReferenceLine yAxisId="h" y={7.0} stroke="#00E5FF" strokeDasharray="3 3" strokeOpacity={0.4} />
              <Bar yAxisId="h" dataKey="total" name="Total Sleep (h)" fill="rgba(99,102,241,0.45)" radius={[3, 3, 0, 0]} />
              <Line yAxisId="hr" type="monotone" dataKey="hrv" name="HRV RMSSD (ms)" stroke="#10B981" strokeWidth={2} dot={false} connectNulls />
              <Line yAxisId="hr" type="monotone" dataKey="avgHr" name="Avg Sleep HR (bpm)" stroke="#F43F5E" strokeWidth={1.8} dot={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
