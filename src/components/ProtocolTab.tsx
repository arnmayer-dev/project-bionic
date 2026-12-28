import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Circle,
  Flame,
  Dumbbell,
  Utensils,
  Calendar,
  PlusCircle,
  Trophy,
  RotateCcw,
} from 'lucide-react';
import { ClientDataset, Benchmark } from '../types/bionic';

interface ProtocolTabProps {
  client: ClientDataset;
  benchmark: Benchmark;
  onLogCheckin: (entry: { weight: number; bfPct: number; muscleMass: number; date: string }) => void;
  latestOverride?: { weight: number; bfPct: number; muscleMass: number; date: string } | null;
}

const WEEKLY_SPLIT = [
  {
    day: 'MON',
    title: 'Upper A — Upper Chest, Traps & V-Taper',
    timing: '07:00 or 17:30',
    type: 'LIFT',
    exercises: [
      'Incline Dumbbell Press (30°): 4 × 8–10 (upper chest shelf)',
      'Weighted / Assisted Pull-Ups or Lat Pulldown: 4 × 8–10 (lat width)',
      'Chest-Supported Row: 3 × 10–12 (posture & mid-back)',
      'Cable Lateral Raises + Heavy DB Shrugs: 4 × 12–15 (007 shoulder/trap yoke)',
      'Face Pulls + External Rotation: 3 × 15 (joint armor)',
    ],
  },
  {
    day: 'TUE',
    title: 'Lower A — Quad & Core Density + 20m Zone 2',
    timing: '07:00 or 17:30',
    type: 'LIFT',
    exercises: [
      'Bulgarian Split Squat or Hack Squat: 4 × 8–10 (spine-friendly)',
      'Romanian Deadlift (DB or Trap Bar): 3 × 8–10 (posterior chain)',
      'Leg Curl (Seated): 3 × 10–12',
      'Hanging Knee/Leg Raises + Ab Wheel: 4 × 10–14',
      '20 min Indoor Cycling Zone 2 (nose-breathable pace)',
    ],
  },
  {
    day: 'WED',
    title: 'Aerobic Engine — Zone 2 Cycling + Mobility',
    timing: 'Before 19:00',
    type: 'CARDIO',
    exercises: [
      '45 min Zone 2 Cycling / Incline Walk (65–75% Max HR)',
      '10 min thoracic spine + hip flexor mobility',
      'Goal: Lower resting HR and boost mitochondrial fat oxidation',
    ],
  },
  {
    day: 'THU',
    title: 'Upper B — Arms, Delts & Back Thickness',
    timing: '07:00 or 17:30',
    type: 'LIFT',
    exercises: [
      'Seated Dumbbell Overhead Press (neutral grip): 3 × 8–10',
      'Single-Arm Cable Row (bilateral L/R symmetry): 3 × 10–12',
      'Weighted Dips or Cable Flyes: 3 × 10–12',
      'Incline DB Bicep Curls + Overhead Tricep Extension: 3 × 10–12 superset',
      'Farmer Carries (heavy dumbbells): 3 × 40m (forearms, traps & core)',
    ],
  },
  {
    day: 'FRI',
    title: 'Lower B — Posterior Chain & Athletic Power',
    timing: '07:00 or 17:30',
    type: 'LIFT',
    exercises: [
      'Trap Bar Deadlift: 4 × 6–8 (high CNS stimulus, low lumbar shear)',
      'Leg Press (controlled eccentric): 3 × 10–12',
      'Walking Lunges: 3 × 12/leg',
      'Standing Calf Raises + Cable Woodchoppers: 3 × 15',
    ],
  },
  {
    day: 'SAT',
    title: 'VO2max Breakthrough — Norwegian 4×4 Protocol',
    timing: 'Morning / Midday',
    type: 'VO2',
    exercises: [
      '10 min easy warm-up on Indoor Bike or Incline Treadmill',
      '4 × (4 min at 85–90% Max HR + 3 min easy spin recovery)',
      '10 min cool-down · Gold-standard protocol for top-decile VO2max',
    ],
  },
  {
    day: 'SUN',
    title: 'Active Recovery — 10k Walk & Sleep Bank',
    timing: 'Daylight',
    type: 'RECOVERY',
    exercises: [
      '60 min brisk outdoor walk in morning sunlight (anchors circadian rhythm)',
      'Weekly progress review: 7-day avg weight, Body Scan segments, sleep depth',
    ],
  },
];

export const ProtocolTab: React.FC<ProtocolTabProps> = ({
  client,
  benchmark,
  onLogCheckin,
  latestOverride,
}) => {
  const [activePhase, setActivePhase] = useState<number>(1);
  const [selectedDay, setSelectedDay] = useState<string>('MON');

  const cur = client.snapshots.current;
  const tdee = Math.round(cur.bmr * 1.48);
  const cutCalories = Math.max(1450, tdee - 450);
  const proteinTarget = Math.round(benchmark.weight * 2.05);

  const habitKey = `project_bionic_habits_${client.clientId}`;
  const logKey = `project_bionic_weighins_${client.clientId}`;

  const [checkedHabits, setCheckedHabits] = useState<Record<string, boolean>>({});
  const [customLogs, setCustomLogs] = useState<
    Array<{ date: string; weight: number; bfPct: number; muscleMass: number }>
  >([]);

  const [inWeight, setInWeight] = useState<string>(String(latestOverride?.weight ?? cur.weight));
  const [inBf, setInBf] = useState<string>(String(latestOverride?.bfPct ?? cur.bfPct));
  const [inMuscle, setInMuscle] = useState<string>(String(latestOverride?.muscleMass ?? cur.muscleMass));

  useEffect(() => {
    try {
      const savedH = localStorage.getItem(habitKey);
      setCheckedHabits(savedH ? JSON.parse(savedH) : {});
      const savedL = localStorage.getItem(logKey);
      setCustomLogs(savedL ? JSON.parse(savedL) : []);
    } catch {
      setCheckedHabits({});
      setCustomLogs([]);
    }
    setInWeight(String(latestOverride?.weight ?? cur.weight));
    setInBf(String(latestOverride?.bfPct ?? cur.bfPct));
    setInMuscle(String(latestOverride?.muscleMass ?? cur.muscleMass));
  }, [client.clientId, habitKey, logKey, cur.weight, cur.bfPct, cur.muscleMass, latestOverride]);

  const toggleHabit = (id: string) => {
    setCheckedHabits((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem(habitKey, JSON.stringify(next));
      return next;
    });
  };

  const dailyHabits = [
    { id: 'weigh', label: 'Morning Body Scan weigh-in (fasted, daily accountability)', tag: 'DATA' },
    { id: 'watch', label: 'Wear & sync wearable tracker (keep continuity at 100%)', tag: 'DATA' },
    { id: 'steps', label: `Hit ${benchmark.stepsDaily.toLocaleString()}+ daily steps`, tag: 'NEAT' },
    { id: 'protein', label: `Hit ${proteinTarget}g protein target (~${Math.round(proteinTarget / 4)}g × 4 meals)`, tag: 'NUTRITION' },
    { id: 'deficit', label: `Stay on calorie target (${cutCalories.toLocaleString()} kcal cut)`, tag: 'NUTRITION' },
    { id: 'train', label: 'Complete scheduled Lift or Cardio session BEFORE 19:00', tag: 'TRAINING' },
    { id: 'supps', label: '5g Creatine Monohydrate + Electrolytes + Magnesium Glycinate', tag: 'STACK' },
    { id: 'sleep', label: `Screens off 22:15 · Target ${benchmark.sleepHours}h sleep`, tag: 'SLEEP' },
  ];

  const phases = [
    {
      id: 1,
      name: 'Phase 1: Stabilize & Reclaim Peak',
      weeks: 'Weeks 1 – 12',
      goal: `${client.snapshots.peak.weight} kg · ${client.snapshots.peak.bfPct}% BF · 7.2h+ Sleep`,
      focus: `Lock in daily weigh-ins, restore sleep architecture, and match/beat ${client.profile.firstName}'s proven peak baseline.`,
      metrics: [
        `Calories: ${cutCalories.toLocaleString()} kcal/day (-450 kcal from ~${tdee.toLocaleString()} TDEE)`,
        `Protein: ${proteinTarget}g/day · Clean carbs around workouts`,
        'Training: 4x Upper/Lower Hypertrophy + 1x Zone 2 + 1x Norwegian 4×4',
        'Circadian rule: Zero heavy workouts after 19:00 · Lights out by 22:45',
        'Medical: Complete GP baseline bloodwork & cardiovascular check',
      ],
    },
    {
      id: 2,
      name: `Phase 2: Precision Cut (${benchmark.shortName})`,
      weeks: 'Weeks 13 – 28',
      goal: `${benchmark.weight} kg · ${benchmark.bfPct}% BF · Visceral < ${benchmark.visceralFat}`,
      focus: `Carve remaining torso & visceral fat while emphasizing ${benchmark.signatureTraits.join(', ')}.`,
      metrics: [
        `Calories: ${Math.max(1450, cutCalories - 75).toLocaleString()} kcal/day with 1 weekly maintenance refeed`,
        `Protein: ${Math.round(benchmark.weight * 2.2)}g/day to bulletproof lean muscle`,
        `Training focus: ${benchmark.trainingBias}`,
        `NEAT Floor: ${benchmark.stepsDaily.toLocaleString()} steps/day · Cap loss at 0.45 kg/wk`,
        `Aerobic target: Drive VO2max toward ${benchmark.vo2max} mL/kg/min`,
      ],
    },
    {
      id: 3,
      name: `Phase 3: Apex Consolidation (${benchmark.actor.split('·')[0].trim()})`,
      weeks: 'Weeks 29 – 52',
      goal: `${benchmark.weight} kg · ${benchmark.bfPct}% BF · FFMI ${benchmark.ffmi} · VO2max ${benchmark.vo2max}+`,
      focus: 'Lean tissue accrual and sustainable lifelong conditioning without rebound.',
      metrics: [
        `Calories: Lean recomp maintenance (${tdee.toLocaleString()}–${(tdee + 150).toLocaleString()} kcal/day)`,
        `Protein: ${proteinTarget}g/day · Elevated peri-workout carbs`,
        'Progressive overload on key compound & symmetry lifts (RIR 1–2)',
        `Target Sleep: ${benchmark.sleepHours}h/night · Deep sleep > ${Math.round(benchmark.deepHours * 60)} min`,
        'Quarterly Body Scan symmetry & longevity bloodwork audit',
      ],
    },
  ];

  const completedCount = Object.values(checkedHabits).filter(Boolean).length;
  const pctComplete = Math.round((completedCount / dailyHabits.length) * 100);

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(inWeight);
    const bf = parseFloat(inBf);
    const m = parseFloat(inMuscle);
    if (isNaN(w) || isNaN(bf) || isNaN(m) || w < 40 || w > 180) return;
    const today = new Date().toISOString().slice(0, 10);
    const entry = { date: today, weight: w, bfPct: bf, muscleMass: m };
    const nextLogs = [entry, ...customLogs].slice(0, 20);
    setCustomLogs(nextLogs);
    localStorage.setItem(logKey, JSON.stringify(nextLogs));
    onLogCheckin(entry);
  };

  const currentDayPlan = WEEKLY_SPLIT.find((d) => d.day === selectedDay) ?? WEEKLY_SPLIT[0];
  const currentPhase = phases.find((p) => p.id === activePhase) ?? phases[0];

  return (
    <div className="space-y-6">
      <div className="bionic-card-glow rounded-2xl p-6">
        <div className="mb-5">
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-cyan-400" />
            52-Week Master Blueprint — {benchmark.label}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Tailored for {client.profile.name} ({client.profile.age}{client.profile.gender[0].toUpperCase()} · {client.profile.heightM}m · BMR {cur.bmr.toLocaleString()} kcal)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
          {phases.map((p) => (
            <button
              key={p.id}
              onClick={() => setActivePhase(p.id)}
              className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                activePhase === p.id
                  ? 'bg-cyan-500/15 border-cyan-400/50 shadow-lg shadow-cyan-500/5'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className={activePhase === p.id ? 'text-cyan-300 font-bold' : 'text-slate-400'}>
                  {p.weeks}
                </span>
                {p.id === 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                    START HERE
                  </span>
                )}
              </div>
              <div className="text-sm font-display font-bold text-white mt-1">{p.name}</div>
              <div className="text-xs font-mono-num text-emerald-300 mt-1">{p.goal}</div>
            </button>
          ))}
        </div>

        <div className="bg-slate-950/70 rounded-xl p-4 border border-slate-800">
          <div className="text-xs text-slate-300 mb-3">
            <strong className="text-cyan-300">{currentPhase.name}:</strong> {currentPhase.focus}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {currentPhase.metrics.map((m) => (
              <div key={m} className="flex items-start gap-2 text-xs text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>{m}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bionic-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="mb-4">
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-cyan-400" />
                Weekly Training Split — {benchmark.shortName} Emphasis
              </h3>
              <p className="text-xs text-slate-400">
                4x Progressive Hypertrophy + 1x Zone 2 + 1x Norwegian 4×4 · Joint-smart &amp; circadian-safe
              </p>
            </div>

            <div className="grid grid-cols-7 gap-1.5 mb-4">
              {WEEKLY_SPLIT.map((d) => (
                <button
                  key={d.day}
                  onClick={() => setSelectedDay(d.day)}
                  className={`py-2 px-1 rounded-xl text-center transition cursor-pointer border ${
                    selectedDay === d.day
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-white'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-mono-num font-bold">{d.day}</div>
                  <div
                    className={`text-[9px] font-semibold mt-0.5 ${
                      d.type === 'LIFT'
                        ? 'text-cyan-300'
                        : d.type === 'VO2'
                          ? 'text-rose-300'
                          : d.type === 'CARDIO'
                            ? 'text-emerald-300'
                            : 'text-slate-400'
                    }`}
                  >
                    {d.type}
                  </div>
                </button>
              ))}
            </div>

            <div className="bg-slate-950/75 rounded-xl p-4 border border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h4 className="text-sm font-display font-bold text-white">{currentDayPlan.title}</h4>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-slate-800 text-cyan-300 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {currentDayPlan.timing}
                </span>
              </div>
              <ul className="space-y-2">
                {currentDayPlan.exercises.map((ex, i) => (
                  <li key={i} className="text-xs text-slate-300 flex items-start gap-2.5">
                    <span className="font-mono-num text-[10px] w-5 h-5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/25 flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{ex}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800/80">
            <h4 className="text-xs font-display font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-2.5">
              <Utensils className="w-3.5 h-3.5 text-amber-400" />
              Daily Fuel &amp; Stack (BMR {cur.bmr.toLocaleString()} kcal)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="bg-slate-900/70 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Cut Calories</div>
                <div className="font-mono-num font-bold text-cyan-300 text-sm">
                  {cutCalories.toLocaleString()} kcal
                </div>
                <div className="text-[10px] text-slate-500">-450 deficit</div>
              </div>
              <div className="bg-slate-900/70 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Protein Floor</div>
                <div className="font-mono-num font-bold text-emerald-300 text-sm">
                  {proteinTarget} g
                </div>
                <div className="text-[10px] text-slate-500">2.05 g/kg goal</div>
              </div>
              <div className="bg-slate-900/70 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Anabolic Stack</div>
                <div className="font-semibold text-white text-xs mt-0.5">Creatine 5g</div>
                <div className="text-[10px] text-slate-500">Omega-3 + D3/K2</div>
              </div>
              <div className="bg-slate-900/70 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Sleep Stack</div>
                <div className="font-semibold text-indigo-300 text-xs mt-0.5">Mg Glycinate</div>
                <div className="text-[10px] text-slate-500">300–400mg</div>
              </div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-5">
          <div className="bionic-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  Today&apos;s Bionic Execution Checklist
                </h3>
                <p className="text-[11px] text-slate-400">Per-client state persisted in browser</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono-num font-bold text-cyan-300">
                  {pctComplete}%
                </span>
                <button
                  onClick={() => {
                    setCheckedHabits({});
                    localStorage.setItem(habitKey, '{}');
                  }}
                  title="Reset Checklist"
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-3.5">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${pctComplete}%` }}
              />
            </div>

            <div className="space-y-2">
              {dailyHabits.map((h) => {
                const done = !!checkedHabits[h.id];
                return (
                  <button
                    key={h.id}
                    onClick={() => toggleHabit(h.id)}
                    className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border text-xs transition cursor-pointer ${
                      done
                        ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100'
                        : 'bg-slate-900/60 border-slate-800/80 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                    )}
                    <span className={`flex-1 ${done ? 'line-through text-slate-400' : ''}`}>
                      {h.label}
                    </span>
                    <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                      {h.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bionic-card rounded-2xl p-5">
            <h3 className="text-sm font-display font-bold text-white flex items-center gap-2 mb-1">
              <PlusCircle className="w-4 h-4 text-cyan-400" />
              Log New Body Scan Check-In
            </h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Update live telemetry for {client.profile.name}
            </p>
            <form onSubmit={handleAddLog} className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={inWeight}
                  onChange={(e) => setInWeight(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-num text-white focus:border-cyan-400 outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Body Fat (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={inBf}
                  onChange={(e) => setInBf(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-num text-white focus:border-cyan-400 outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Muscle (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={inMuscle}
                  onChange={(e) => setInMuscle(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-num text-white focus:border-cyan-400 outline-none"
                />
              </div>
              <button
                type="submit"
                className="col-span-3 mt-1 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold transition cursor-pointer"
              >
                Save Check-In &amp; Update Live Telemetry
              </button>
            </form>

            {customLogs.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-800 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Recent Logged Check-Ins
                </div>
                {customLogs.slice(0, 3).map((l, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between text-xs font-mono-num text-slate-300 bg-slate-900/60 px-2.5 py-1.5 rounded-lg"
                  >
                    <span className="text-slate-400">{l.date}</span>
                    <span>
                      {l.weight}kg · <span className="text-amber-300">{l.bfPct}%</span> ·{' '}
                      <span className="text-emerald-300">{l.muscleMass}kg M</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
