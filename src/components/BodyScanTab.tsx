import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ComposedChart,
  Bar,
} from 'recharts';
import { Sliders, Layers, Sparkles, Scale, Droplets } from 'lucide-react';
import { ClientDataset, Benchmark } from '../types/bionic';

interface BodyScanTabProps {
  client: ClientDataset;
  benchmark: Benchmark;
}

type SegmentKey = 'Torso' | 'Left Arm' | 'Right Arm' | 'Left leg' | 'Right leg';

export const BodyScanTab: React.FC<BodyScanTabProps> = ({ client, benchmark }) => {
  const [scanView, setScanView] = useState<'current' | 'peak'>('current');
  const [selectedSegment, setSelectedSegment] = useState<SegmentKey>('Torso');

  const [deficitKcal, setDeficitKcal] = useState<number>(450);
  const [liftDays, setLiftDays] = useState<number>(4);
  const [proteinGrams, setProteinGrams] = useState<number>(
    Math.round(benchmark.weight * 2.05)
  );
  const [sleepHrs, setSleepHrs] = useState<number>(7.5);

  const curSeg = client.segmental.current;
  const peakSeg = client.segmental.peak;
  const activeSnap = scanView === 'current' ? curSeg : peakSeg;
  const cur = client.snapshots.current;

  const segs = activeSnap.segments;
  const armSym = Math.round(
    (Math.min(segs['Left Arm'].muscle, segs['Right Arm'].muscle) /
      Math.max(segs['Left Arm'].muscle, segs['Right Arm'].muscle)) *
      100
  );
  const legSym = Math.round(
    (Math.min(segs['Left leg'].muscle, segs['Right leg'].muscle) /
      Math.max(segs['Left leg'].muscle, segs['Right leg'].muscle)) *
      100
  );

  const simulation = useMemo(() => {
    const bmr = cur.bmr;
    const activityMult = 1.28 + liftDays * 0.055;
    const tdee = Math.round(bmr * activityMult);
    const dailyIntake = Math.max(1350, tdee - deficitKcal);

    const sleepFactor = sleepHrs >= 7.2 ? 1.0 : sleepHrs >= 6.5 ? 0.72 : 0.4;
    const targetProt = benchmark.weight * 1.9;
    const proteinFactor = proteinGrams >= targetProt ? 1.0 : proteinGrams >= targetProt * 0.8 ? 0.8 : 0.55;
    const hypertrophyFactor = Math.min(1.0, liftDays / 4) * sleepFactor * proteinFactor;

    let fatKg = cur.fatMass;
    let muscleKg = cur.muscleMass;
    const boneAndOther = Math.max(2.0, cur.weight - cur.fatMass - cur.muscleMass);

    const weeks: Array<{
      week: number;
      label: string;
      weight: number;
      bfPct: number;
      muscle: number;
      ffmi: number;
    }> = [];

    let etaWeek: number | null = null;

    for (let w = 0; w <= 52; w++) {
      const wt = fatKg + muscleKg + boneAndOther;
      const bf = (fatKg / wt) * 100;
      const ffm = wt - fatKg;
      const ffmi = ffm / (client.profile.heightM ** 2);

      weeks.push({
        week: w,
        label: `W${w}`,
        weight: Number(wt.toFixed(1)),
        bfPct: Number(bf.toFixed(1)),
        muscle: Number(muscleKg.toFixed(1)),
        ffmi: Number(ffmi.toFixed(2)),
      });

      if (etaWeek === null && bf <= benchmark.bfPct + 0.5) {
        etaWeek = w;
      }

      if (bf > benchmark.bfPct + 0.3) {
        const leanDamping = bf < 15 ? 0.85 : 1.0;
        const weeklyFatLoss = ((deficitKcal * 7) / 7700) * leanDamping;
        fatKg = Math.max(benchmark.fatMass - 0.4, fatKg - weeklyFatLoss);

        const memoryBonus = muscleKg < client.snapshots.peak.muscleMass ? 0.09 : 0.04;
        const catabolicPenalty = deficitKcal > 600 ? (deficitKcal - 600) * 0.0004 : 0;
        const weeklyMuscleDelta =
          memoryBonus * hypertrophyFactor - catabolicPenalty - (1 - sleepFactor) * 0.04;
        muscleKg = Math.min(benchmark.muscleMass + 0.6, Math.max(30, muscleKg + weeklyMuscleDelta));
      } else {
        const weeklyMuscleGain = 0.085 * hypertrophyFactor;
        muscleKg = Math.min(benchmark.muscleMass + 1.0, muscleKg + weeklyMuscleGain);
        fatKg = Math.max(benchmark.fatMass - 0.3, Math.min(benchmark.fatMass + 0.4, fatKg + 0.01));
      }
    }

    const kgVals = weeks.flatMap((x) => [x.weight, x.muscle]);
    const kgMin = Math.max(25, Math.floor((Math.min(...kgVals) - 4) / 5) * 5);
    const kgMax = Math.ceil((Math.max(...kgVals) + 4) / 5) * 5;

    return {
      tdee,
      dailyIntake,
      etaWeek,
      week26: weeks[26],
      week52: weeks[52],
      weeks,
      kgDomain: [kgMin, kgMax] as [number, number],
    };
  }, [deficitKcal, liftDays, proteinGrams, sleepHrs, benchmark, cur, client]);

  const bioSeries = useMemo(
    () => client.series.biometricsMonthly.filter((m) => m.visceralFat !== null),
    [client]
  );

  const segColor = (bfPct: number, isSelected: boolean) => {
    const base =
      bfPct >= 24 ? '#F43F5E' : bfPct >= 19 ? '#F59E0B' : bfPct >= 14 ? '#00E5FF' : '#10B981';
    return {
      fill: base,
      fillOpacity: isSelected ? 0.52 : 0.25,
      stroke: isSelected ? '#FFFFFF' : base,
      strokeWidth: isSelected ? 2.4 : 1.4,
    };
  };

  const selCur = curSeg.segments[selectedSegment];
  const selPeak = peakSeg.segments[selectedSegment];
  const selFatDelta = Number((selCur.fat - selPeak.fat).toFixed(1));
  const selMuscleDelta = Number((selCur.muscle - selPeak.muscle).toFixed(1));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT: INTERACTIVE ANATOMICAL BODY SCAN */}
        <div className="xl:col-span-5 bionic-card rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                Segmental Body Scan Map
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any body zone to compare Current vs Proven Peak
              </p>
            </div>
            <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setScanView('current')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  scanView === 'current'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Current
              </button>
              <button
                onClick={() => setScanView('peak')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  scanView === 'peak'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Peak
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="relative flex justify-center items-center py-2 bg-slate-950/60 rounded-2xl border border-slate-800/80">
              <svg viewBox="0 0 220 350" className="w-48 h-76 select-none">
                <circle
                  cx="110"
                  cy="34"
                  r="19"
                  fill="rgba(148,163,184,0.12)"
                  stroke="rgba(148,163,184,0.35)"
                  strokeWidth="1.2"
                />
                <rect x="103" y="53" width="14" height="10" rx="4" fill="rgba(148,163,184,0.15)" />

                <path
                  d="M72 68 Q110 60 148 68 L140 176 Q110 184 80 176 Z"
                  {...segColor(segs.Torso.bfPct, selectedSegment === 'Torso')}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setSelectedSegment('Torso')}
                />
                <text x="110" y="118" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="700">
                  TORSO
                </text>
                <text x="110" y="133" textAnchor="middle" fill="#CBD5E1" fontSize="10" className="font-mono-num">
                  {segs.Torso.bfPct}% BF
                </text>

                <path
                  d="M66 72 L45 142 L34 190 L50 194 L62 146 L72 95 Z"
                  {...segColor(segs['Right Arm'].bfPct, selectedSegment === 'Right Arm')}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setSelectedSegment('Right Arm')}
                />
                <text x="26" y="132" textAnchor="middle" fill="#94A3B8" fontSize="9">R Arm</text>

                <path
                  d="M154 72 L175 142 L186 190 L170 194 L158 146 L148 95 Z"
                  {...segColor(segs['Left Arm'].bfPct, selectedSegment === 'Left Arm')}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setSelectedSegment('Left Arm')}
                />
                <text x="194" y="132" textAnchor="middle" fill="#94A3B8" fontSize="9">L Arm</text>

                <path
                  d="M80 182 L106 184 L103 265 L97 334 L77 334 L76 262 Z"
                  {...segColor(segs['Right leg'].bfPct, selectedSegment === 'Right leg')}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setSelectedSegment('Right leg')}
                />
                <text x="58" y="256" textAnchor="middle" fill="#94A3B8" fontSize="9">R Leg</text>

                <path
                  d="M114 184 L140 182 L144 262 L143 334 L123 334 L117 265 Z"
                  {...segColor(segs['Left leg'].bfPct, selectedSegment === 'Left leg')}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setSelectedSegment('Left leg')}
                />
                <text x="162" y="256" textAnchor="middle" fill="#94A3B8" fontSize="9">L Leg</text>
              </svg>
              <span className="absolute bottom-2 left-3 text-[10px] font-mono-num text-slate-500">
                Scan: {activeSnap.date}
              </span>
            </div>

            <div className="space-y-3">
              <div className="bg-slate-900/80 rounded-xl p-4 border border-cyan-500/25">
                <div className="text-[11px] font-mono-num uppercase tracking-wider text-cyan-400">
                  Selected Zone
                </div>
                <div className="text-lg font-display font-bold text-white mt-0.5">
                  {selectedSegment}
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-3">
                  <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Muscle Mass</div>
                    <div className="text-base font-mono-num font-bold text-emerald-300">
                      {segs[selectedSegment].muscle} kg
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400">
                      vs Peak: {selMuscleDelta >= 0 ? `+${selMuscleDelta}` : selMuscleDelta} kg
                    </div>
                  </div>
                  <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Fat Mass</div>
                    <div className="text-base font-mono-num font-bold text-rose-300">
                      {segs[selectedSegment].fat} kg
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400">
                      vs Peak: {selFatDelta >= 0 ? `+${selFatDelta}` : selFatDelta} kg
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/60 rounded-xl p-3.5 border border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-cyan-400" />
                  Bilateral Muscle Symmetry
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-mono-num mb-1">
                    <span className="text-slate-400">
                      Arms (L {segs['Left Arm'].muscle} / R {segs['Right Arm'].muscle} kg)
                    </span>
                    <span className="text-cyan-300">{armSym}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${armSym}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-mono-num mb-1">
                    <span className="text-slate-400">
                      Legs (L {segs['Left leg'].muscle} / R {segs['Right leg'].muscle} kg)
                    </span>
                    <span className="text-emerald-300">{legSym}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${legSym}%` }} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['Torso', 'Left Arm', 'Right Arm', 'Left leg', 'Right leg'] as SegmentKey[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => setSelectedSegment(k)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                      selectedSegment === k
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: PHYSIQUE TRANSFORMATION SIMULATOR */}
        <div className="xl:col-span-7 bionic-card-glow rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                {benchmark.shortName} Transformation Simulator (Age {client.profile.age})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Anchored to BMR {cur.bmr.toLocaleString()} kcal · Target: {benchmark.actor} ({benchmark.weight}kg @ {benchmark.bfPct}% BF)
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-right shrink-0">
              <div className="text-[10px] uppercase tracking-wider text-cyan-300">
                ETA to {benchmark.bfPct}% BF
              </div>
              <div className="text-base font-mono-num font-bold text-white">
                {simulation.etaWeek !== null ? `Week ${simulation.etaWeek}` : '> 52 Weeks'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <div className="bg-slate-900/80 rounded-xl p-3 border border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400 flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-cyan-400" /> Deficit
                </span>
                <span className="font-mono-num font-bold text-cyan-300">-{deficitKcal} kcal</span>
              </div>
              <input
                type="range"
                min={200}
                max={750}
                step={50}
                value={deficitKcal}
                onChange={(e) => setDeficitKcal(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="text-[10px] font-mono-num text-slate-500 mt-1">
                Eat: {simulation.dailyIntake} / TDEE {simulation.tdee}
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-xl p-3 border border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Lifting / wk</span>
                <span className="font-mono-num font-bold text-emerald-300">{liftDays}x / wk</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={liftDays}
                onChange={(e) => setLiftDays(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="text-[10px] font-mono-num text-slate-500 mt-1">
                Optimal: 4x Upper/Lower
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-xl p-3 border border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Protein</span>
                <span className="font-mono-num font-bold text-amber-300">{proteinGrams} g/d</span>
              </div>
              <input
                type="range"
                min={90}
                max={220}
                step={5}
                value={proteinGrams}
                onChange={(e) => setProteinGrams(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="text-[10px] font-mono-num text-slate-500 mt-1">
                {(proteinGrams / benchmark.weight).toFixed(1)} g/kg goal wt
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-xl p-3 border border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Sleep Target</span>
                <span
                  className={`font-mono-num font-bold ${
                    sleepHrs < 6.5 ? 'text-rose-400' : 'text-indigo-300'
                  }`}
                >
                  {sleepHrs.toFixed(1)} h/nt
                </span>
              </div>
              <input
                type="range"
                min={5.5}
                max={8.5}
                step={0.5}
                value={sleepHrs}
                onChange={(e) => setSleepHrs(Number(e.target.value))}
                className="w-full accent-indigo-400 cursor-pointer"
              />
              <div className="text-[10px] font-mono-num text-slate-500 mt-1">
                {sleepHrs < 6.5 ? 'Catabolic penalty!' : 'Anabolic recovery OK'}
              </div>
            </div>
          </div>

          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={simulation.weeks} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} interval={7} />
                <YAxis yAxisId="kg" domain={simulation.kgDomain} tick={{ fill: '#94A3B8', fontSize: 11 }} unit="kg" />
                <YAxis yAxisId="bf" orientation="right" domain={[6, 32]} tick={{ fill: '#F59E0B', fontSize: 11 }} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101D',
                    borderColor: 'rgba(0,229,255,0.25)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  yAxisId="bf"
                  y={benchmark.bfPct}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                  label={{ value: `Goal ${benchmark.bfPct}% BF`, fill: '#34D399', fontSize: 10, position: 'insideBottomLeft' }}
                />
                <Line yAxisId="kg" type="monotone" dataKey="weight" name="Projected Weight (kg)" stroke="#00E5FF" strokeWidth={2.4} dot={false} />
                <Line yAxisId="kg" type="monotone" dataKey="muscle" name="Projected Muscle (kg)" stroke="#10B981" strokeWidth={2.2} dot={false} />
                <Line yAxisId="bf" type="monotone" dataKey="bfPct" name="Projected BF (%)" stroke="#F59E0B" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-800/70 text-xs">
            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800">
              <div className="text-slate-400">Week 26 Checkpoint</div>
              <div className="font-mono-num font-bold text-white text-sm mt-0.5">
                {simulation.week26.weight}kg · {simulation.week26.bfPct}% BF
              </div>
              <div className="font-mono-num text-[11px] text-emerald-300">
                Muscle: {simulation.week26.muscle}kg (FFMI {simulation.week26.ffmi})
              </div>
            </div>
            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800">
              <div className="text-slate-400">Week 52 Apex</div>
              <div className="font-mono-num font-bold text-cyan-200 text-sm mt-0.5">
                {simulation.week52.weight}kg · {simulation.week52.bfPct}% BF
              </div>
              <div className="font-mono-num text-[11px] text-cyan-300">
                Muscle: {simulation.week52.muscle}kg (FFMI {simulation.week52.ffmi})
              </div>
            </div>
            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800">
              <div className="text-slate-400">Daily Target Macros</div>
              <div className="font-mono-num font-bold text-amber-300 text-sm mt-0.5">
                {simulation.dailyIntake} kcal / day
              </div>
              <div className="font-mono-num text-[11px] text-slate-300">
                P {proteinGrams}g · F 65g · C {Math.max(70, Math.round((simulation.dailyIntake - proteinGrams * 4 - 65 * 9) / 4))}g
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* METABOLIC AGE, VISCERAL FAT & FLUID BALANCE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bionic-card rounded-2xl p-6">
          <div className="mb-4">
            <h3 className="text-sm font-display font-bold text-white">
              Body Scan Metabolic Trajectory (Dec 2025 – Dec 2026)
            </h3>
            <p className="text-xs text-slate-400">
              Visceral Fat Index vs. Metabolic Age (actual age {client.profile.age})
            </p>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={bioSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis yAxisId="vf" domain={[1, 7]} tick={{ fill: '#F59E0B', fontSize: 11 }} />
                <YAxis
                  yAxisId="age"
                  orientation="right"
                  domain={[Math.max(18, client.profile.age - 12), client.profile.age + 10]}
                  tick={{ fill: '#00E5FF', fontSize: 11 }}
                  unit="y"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101D',
                    borderColor: 'rgba(0,229,255,0.25)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  yAxisId="age"
                  y={client.profile.age}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={{ value: `Actual Age (${client.profile.age})`, fill: '#CBD5E1', fontSize: 10, position: 'insideTopLeft' }}
                />
                <Bar yAxisId="vf" dataKey="visceralFat" name="Visceral Fat Index" fill="rgba(245, 158, 11, 0.35)" stroke="#F59E0B" radius={[6, 6, 0, 0]} />
                <Line yAxisId="age" type="monotone" dataKey="metabolicAge" name="Metabolic Age (yrs)" stroke="#00E5FF" strokeWidth={2.5} dot={{ r: 3, fill: '#00E5FF' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bionic-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-display font-bold text-white flex items-center gap-2 mb-3">
              <Droplets className="w-4 h-4 text-cyan-400" />
              Cellular Hydration &amp; Frame Stats
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-slate-800/80 text-xs">
                <span className="text-slate-400">Intracellular Water (ICW)</span>
                <span className="font-mono-num font-bold text-cyan-300">
                  {cur.icw} kg ({Math.round((cur.icw / (cur.icw + cur.ecw)) * 100)}%)
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-800/80 text-xs">
                <span className="text-slate-400">Extracellular Water (ECW)</span>
                <span className="font-mono-num font-bold text-slate-200">{cur.ecw} kg</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-800/80 text-xs">
                <span className="text-slate-400">Bone Mass</span>
                <span className="font-mono-num font-bold text-emerald-300">{cur.boneMass} kg</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-800/80 text-xs">
                <span className="text-slate-400">Measured BMR</span>
                <span className="font-mono-num font-bold text-white">{cur.bmr.toLocaleString()} kcal/d</span>
              </div>
              <div className="flex justify-between items-center py-2 text-xs">
                <span className="text-slate-400">ECW/TBW Ratio</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {(cur.ecw / (cur.ecw + cur.icw)).toFixed(3)} (Target &lt; 0.39)
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-xl bg-cyan-950/35 border border-cyan-500/20 text-xs text-slate-300 leading-relaxed">
            <strong className="text-cyan-300">{benchmark.shortName} Focus:</strong> {benchmark.trainingBias}
          </div>
        </div>
      </div>
    </div>
  );
};
