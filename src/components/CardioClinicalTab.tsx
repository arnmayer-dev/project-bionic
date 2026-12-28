import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  HeartPulse,
  ShieldAlert,
  Activity,
  Footprints,
  Stethoscope,
  Watch,
  Dumbbell,
} from 'lucide-react';
import { ClientDataset } from '../types/bionic';

interface CardioClinicalTabProps {
  client: ClientDataset;
}

export const CardioClinicalTab: React.FC<CardioClinicalTabProps> = ({ client }) => {
  const cur = client.snapshots.current;
  const bioRecent = client.series.biometricsMonthly.filter((m) => m.month >= '2025-12');
  const stepsRecent = client.series.stepsMonthly.slice(-18);
  const workouts = [...client.series.workoutsRecent].reverse().slice(0, 14);

  const bpElevated = cur.bpSystolic >= 130 || cur.bpDiastolic >= 85;
  const nerveLow = cur.nerveHealth < 50;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className={`bionic-card rounded-2xl p-4 ${bpElevated ? 'border-rose-500/30' : 'border-emerald-500/25'}`}>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <HeartPulse className={`w-3.5 h-3.5 ${bpElevated ? 'text-rose-400' : 'text-emerald-400'}`} /> Blood Pressure
          </div>
          <div className={`text-2xl font-mono-num font-bold mt-1 ${bpElevated ? 'text-rose-300' : 'text-emerald-300'}`}>
            {cur.bpSystolic}/{cur.bpDiastolic}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {bpElevated ? 'Elevated — monitor closely' : 'Optimal vascular baseline'}
          </div>
        </div>

        <div className="bionic-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Pulse Wave Velocity</div>
          <div className="text-2xl font-mono-num font-bold text-cyan-300 mt-1">
            {cur.pwv} <span className="text-sm font-normal text-slate-400">m/s</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Arterial stiffness index</div>
        </div>

        <div className="bionic-card rounded-2xl p-4 border-amber-500/25">
          <div className="text-xs text-slate-400">Vascular Age</div>
          <div className="text-2xl font-mono-num font-bold text-amber-300 mt-1">
            {cur.vascularAge} <span className="text-sm font-normal text-slate-400">yrs</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Chronological age: {client.profile.age} yrs
          </div>
        </div>

        <div className="bionic-card rounded-2xl p-4 border-rose-500/25">
          <div className="text-xs text-slate-400">VO2max (Aerobic)</div>
          <div className="text-2xl font-mono-num font-bold text-cyan-200 mt-1">
            {cur.vo2max} <span className="text-sm font-normal text-slate-400">mL/kg</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {cur.vo2max >= 45 ? 'Superior longevity tier' : cur.vo2max >= 36 ? 'Fair — add 4×4 intervals' : 'Priority bottleneck'}
          </div>
        </div>

        <div className={`bionic-card rounded-2xl p-4 ${nerveLow ? 'border-purple-500/35' : 'border-emerald-500/25'}`}>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-purple-400" /> Nerve Health (Feet)
          </div>
          <div className={`text-2xl font-mono-num font-bold mt-1 ${nerveLow ? 'text-purple-300' : 'text-emerald-300'}`}>
            {cur.nerveLeft} / {cur.nerveRight}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {nerveLow ? 'Low (<50) — flag for GP' : 'Normal range (>50)'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bionic-card rounded-2xl p-6">
          <h3 className="text-base font-display font-bold text-white mb-1">
            Nerve Health Score &amp; Vascular Age (Dec 2025 – Dec 2026)
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Longitudinal electrochemical nerve conductance vs. estimated vascular age
          </p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={bioRecent} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis yAxisId="nerve" domain={[15, 95]} tick={{ fill: '#C084FC', fontSize: 11 }} />
                <YAxis
                  yAxisId="age"
                  orientation="right"
                  domain={[Math.max(20, client.profile.age - 12), client.profile.age + 10]}
                  tick={{ fill: '#00E5FF', fontSize: 11 }}
                  unit="y"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101D',
                    borderColor: 'rgba(192,132,252,0.3)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  yAxisId="nerve"
                  y={50}
                  stroke="#A855F7"
                  strokeDasharray="4 4"
                  label={{ value: 'Normal Nerve Threshold (50)', fill: '#D8B4FE', fontSize: 10, position: 'insideTopRight' }}
                />
                <Bar yAxisId="nerve" dataKey="nerveHealth" name="Nerve Health Score (Feet)" fill="rgba(168, 85, 247, 0.32)" stroke="#A855F7" radius={[5, 5, 0, 0]} />
                <Line yAxisId="age" type="monotone" dataKey="vascularAge" name="Vascular Age (yrs)" stroke="#00E5FF" strokeWidth={2.4} dot={{ r: 3, fill: '#00E5FF' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bionic-card rounded-2xl p-6 border-purple-500/20 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2 mb-2">
              <Stethoscope className="w-4 h-4 text-purple-400" />
              Pre-Transformation Medical Clearance Checklist
            </h3>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Recommended baseline labs for <strong className="text-white">{client.profile.name}</strong> ({client.profile.age}{client.profile.gender[0].toUpperCase()}) prior to high-intensity conditioning:
            </p>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="p-2.5 rounded-xl bg-slate-900/75 border border-purple-500/20">
                <strong className="text-purple-300">1. Metabolic &amp; Nerve Panel (Score {cur.nerveHealth}):</strong>{' '}
                Check <span className="text-white">HbA1c, fasting insulin, Vitamin B12, folate, and TSH</span>.
              </li>
              <li className="p-2.5 rounded-xl bg-slate-900/75 border border-amber-500/20">
                <strong className="text-amber-300">2. Cardiovascular &amp; HR Baseline (Standing {cur.standingHr} bpm / Sleep {cur.sleepHr} bpm):</strong>{' '}
                Review BP ({cur.bpSystolic}/{cur.bpDiastolic}), ApoB lipid panel, and resting ECG.
              </li>
              <li className="p-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/20">
                <strong className="text-cyan-300">3. Anabolic &amp; Micronutrient Panel:</strong>{' '}
                Vitamin D3, Ferritin, Magnesium, and age-appropriate hormone panel before a 52-week recomp.
              </li>
              <li className="p-2.5 rounded-xl bg-slate-900/75 border border-emerald-500/20">
                <strong className="text-emerald-300">4. Airway &amp; Recovery Check:</strong>{' '}
                Snoring averages <span className="font-mono-num">{cur.snoreMin} min/nt</span> — track reduction as torso fat drops.
              </li>
            </ul>
          </div>
          <p className="text-[10px] text-slate-500 mt-3">
            Informational telemetry only — not medical advice.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bionic-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Footprints className="w-4 h-4 text-cyan-400" />
                Daily Step Volume &amp; Tracking Continuity
              </h3>
              <p className="text-xs text-slate-400">
                {cur.blackoutDays > 0
                  ? `Wearable tracking went silent for ${cur.blackoutDays} days after ${cur.lastStepDate}.`
                  : `Consistent daily telemetry active through ${cur.lastStepDate}.`}
              </p>
            </div>
            {cur.blackoutDays > 0 && (
              <span className="text-xs font-mono-num px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 shrink-0">
                <Watch className="w-3.5 h-3.5" /> {cur.blackoutDays}d Silent
              </span>
            )}
          </div>

          <div className="h-[245px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stepsRecent} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <YAxis domain={[0, 14000]} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101D',
                    borderColor: 'rgba(0,229,255,0.25)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                  formatter={(value: number, _name, item) =>
                    item?.payload?.blackout ? ['NO DATA (Tracker Off)', 'Steps'] : [`${value.toLocaleString()} steps/day`, 'Avg Steps']
                  }
                />
                <ReferenceLine
                  y={9000}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                  label={{ value: 'Bionic Floor (9,000)', fill: '#34D399', fontSize: 10, position: 'insideTopRight' }}
                />
                <Bar dataKey="avg" name="Daily Avg Steps" radius={[5, 5, 0, 0]}>
                  {stepsRecent.map((entry) => (
                    <Cell
                      key={entry.month}
                      fill={
                        entry.blackout
                          ? '#F43F5E'
                          : entry.avg >= 8500
                            ? '#10B981'
                            : entry.avg >= 6000
                              ? '#00E5FF'
                              : '#F59E0B'
                      }
                      fillOpacity={entry.blackout ? 0.35 : 0.8}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bionic-card rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-emerald-400" />
                Recent Training Log
              </h3>
              <p className="text-xs text-slate-400">
                Non-walking strength &amp; cardio sessions
              </p>
            </div>
            <Activity className="w-4 h-4 text-slate-500" />
          </div>

          <div className="overflow-y-auto max-h-[255px] pr-1 space-y-2">
            {workouts.map((w, idx) => (
              <div
                key={`${w.date}-${w.time}-${idx}`}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-800/80 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-100 flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        w.type === 'Weights'
                          ? 'bg-cyan-400'
                          : w.type === 'Indoor Cycling'
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    {w.type}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                    {w.date} ·{' '}
                    <span className={w.hour && w.hour >= 20 ? 'text-rose-400 font-semibold' : ''}>
                      {w.time}
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-slate-200 font-semibold">{w.durationMin} min</div>
                  <div className="text-[11px] text-slate-400">{Math.round(w.calories)} kcal</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
