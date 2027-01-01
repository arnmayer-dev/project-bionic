import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  BarChart3,
  Trophy,
  Utensils,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  computePopulationComparison,
  estimateBodyFatRFM,
  type BiologicalSex,
} from '../lib/populationNorms';
import { evaluatePresetsForUser, type BenchmarkId } from '../data/presets';
import type { CoachPreferences } from './AutopilotPlanCard';

interface OnboardingWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: Session | null;
  initialProfile?: {
    name?: string;
    gender?: string;
    age?: number;
    dob?: string;
    heightM?: number;
    weightKg?: number;
    bfPct?: number;
    vo2max?: number;
    bpSystolic?: number;
    bpDiastolic?: number;
    defaultBenchmark?: BenchmarkId;
  };
  onCompleted: (selectedBenchmark: BenchmarkId) => Promise<void>;
}

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  isOpen,
  onClose,
  session,
  initialProfile,
  onCompleted,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Basics
  const [displayName, setDisplayName] = useState(initialProfile?.name || '');
  const [sex, setSex] = useState<BiologicalSex>(
    initialProfile?.gender?.toLowerCase().startsWith('f') ? 'female' : 'male'
  );
  const [age, setAge] = useState<number>(initialProfile?.age ?? 40);
  const [heightCm, setHeightCm] = useState<number>(Math.round((initialProfile?.heightM ?? 1.78) * 100));
  const [weightKg, setWeightKg] = useState<number>(initialProfile?.weightKg ?? 82);
  const [waistCm, setWaistCm] = useState<string>('');
  const [knownBfPct, setKnownBfPct] = useState<string>(
    initialProfile?.bfPct ? String(initialProfile.bfPct) : ''
  );
  const [vo2max, setVo2max] = useState<string>(
    initialProfile?.vo2max ? String(initialProfile.vo2max) : ''
  );

  // Step 3: Target preset
  const [selectedPreset, setSelectedPreset] = useState<BenchmarkId>(
    initialProfile?.defaultBenchmark ?? 'casinoRoyale'
  );

  // Step 4: Preferences
  const [prefs, setPrefs] = useState<CoachPreferences>({
    supermarket: 'Australia — Woolworths (Woolies)',
    mealRhythm: '3 meals + 1 protein snack',
    cookingEffort: 'Simple & fast (10–15 min max)',
    likedFoods: 'Chicken breast, steak, eggs, Greek yoghurt, salmon, berries, oats, whey protein, greens',
    neverEat: '',
    equipment: 'Full gym (barbells, dumbbells, cables, indoor bike)',
    trainingWindow: 'Late afternoon (17:00–18:30, finish before 19:00)',
    wakeTime: '06:30',
  });

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    if (initialProfile?.name) setDisplayName(initialProfile.name);
    if (initialProfile?.gender) {
      setSex(initialProfile.gender.toLowerCase().startsWith('f') ? 'female' : 'male');
    }
    if (initialProfile?.age) setAge(initialProfile.age);
    if (initialProfile?.heightM) setHeightCm(Math.round(initialProfile.heightM * 100));
    if (initialProfile?.weightKg) setWeightKg(initialProfile.weightKg);
    if (initialProfile?.bfPct) setKnownBfPct(String(initialProfile.bfPct));
    if (initialProfile?.vo2max) setVo2max(String(initialProfile.vo2max));
    if (initialProfile?.defaultBenchmark) setSelectedPreset(initialProfile.defaultBenchmark);
  }, [isOpen, initialProfile]);

  const heightM = Math.max(1.3, Math.min(2.2, heightCm / 100));
  const waistNum = parseFloat(waistCm);
  const knownBfNum = parseFloat(knownBfPct);
  const vo2Num = parseFloat(vo2max);

  const rfmEstimate = useMemo(
    () => (!Number.isNaN(waistNum) ? estimateBodyFatRFM(sex, heightCm, waistNum) : null),
    [sex, heightCm, waistNum]
  );

  const effectiveBf = !Number.isNaN(knownBfNum) && knownBfNum > 4
    ? knownBfNum
    : rfmEstimate ?? (sex === 'female' ? 28 : 22);

  const currentFatMass = Number(((weightKg * effectiveBf) / 100).toFixed(1));
  const currentFfm = Number((weightKg - currentFatMass).toFixed(1));
  const currentMuscleMass = Number((currentFfm * 0.952).toFixed(1));
  const currentFfmi = Number((currentFfm / heightM ** 2).toFixed(1));

  const population = useMemo(
    () =>
      computePopulationComparison({
        sex,
        age,
        heightM,
        weightKg,
        bfPct: effectiveBf,
        waistCm: !Number.isNaN(waistNum) ? waistNum : null,
        vo2max: !Number.isNaN(vo2Num) ? vo2Num : null,
        bpSystolic: initialProfile?.bpSystolic ?? null,
        bpDiastolic: initialProfile?.bpDiastolic ?? null,
      }),
    [sex, age, heightM, weightKg, effectiveBf, waistNum, vo2Num, initialProfile]
  );

  const feasiblePresets = useMemo(
    () =>
      evaluatePresetsForUser({
        sex,
        age,
        heightM,
        currentFatMassKg: currentFatMass,
        currentMuscleMassKg: currentMuscleMass,
        currentFfmi,
      }).filter((e) => e.feasible),
    [sex, age, heightM, currentFatMass, currentMuscleMass, currentFfmi]
  );

  useEffect(() => {
    if (feasiblePresets.length > 0 && !feasiblePresets.some((p) => p.preset.id === selectedPreset)) {
      setSelectedPreset(feasiblePresets[0].preset.id);
    }
  }, [feasiblePresets, selectedPreset]);

  if (!isOpen) return null;

  const handleFinish = async () => {
    if (!session?.user) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const birthYear = Math.max(1930, new Date().getFullYear() - age);
      const dob = initialProfile?.dob || `${birthYear}-06-15`;

      await supabase.from('bionic_profiles').upsert(
        {
          user_id: session.user.id,
          display_name: displayName.trim() || session.user.email?.split('@')[0] || 'Athlete',
          gender: sex,
          dob,
          height_m: Number(heightM.toFixed(2)),
          default_benchmark: selectedPreset,
          coach_preferences: prefs,
          onboarding_completed: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      // Seed an initial baseline measurement ONLY if this friend has zero measurements yet
      const { count } = await supabase
        .from('withings_measurements')
        .select('grpid', { count: 'exact', head: true })
        .eq('user_id', session.user.id);

      if ((count ?? 0) === 0) {
        const nowIso = new Date().toISOString();
        const ymdDigits = Number(nowIso.slice(0, 10).replace(/-/g, ''));
        await supabase.from('withings_measurements').upsert(
          {
            user_id: session.user.id,
            grpid: 900000000 + ymdDigits,
            measured_at: nowIso,
            weight_kg: Number(weightKg.toFixed(2)),
            fat_ratio_pct: Number(effectiveBf.toFixed(1)),
            fat_mass_kg: currentFatMass,
            ffm_kg: currentFfm,
            muscle_mass_kg: currentMuscleMass,
            waist_cm: !Number.isNaN(waistNum) ? Number(waistNum.toFixed(1)) : null,
            vo2max: !Number.isNaN(vo2Num) ? Number(vo2Num.toFixed(1)) : null,
            bmr_kcal: Math.round(370 + 21.6 * currentFfm),
          },
          { onConflict: 'user_id,grpid' }
        );
      }

      await onCompleted(selectedPreset);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const stepMeta = [
    { id: 1, label: 'Baseline', icon: UserCheck },
    { id: 2, label: 'Population', icon: BarChart3 },
    { id: 3, label: 'Target', icon: Trophy },
    { id: 4, label: 'Food & Gym', icon: Utensils },
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="bionic-card-glow w-full max-w-2xl rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Project Bionic — Personal Assessment &amp; Setup
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              NHANES / ACSM population comparison + realistic physique matching
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-5 py-2.5 bg-slate-950/75 border-b border-slate-800 grid grid-cols-4 gap-1.5">
          {stepMeta.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                onClick={() => setStep(s.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                    : done
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                      : 'bg-slate-900/60 text-slate-500 border border-slate-800'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Biological Sex (for reference norms)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['male', 'female'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setSex(g)}
                        className={`py-2 rounded-xl font-semibold capitalize cursor-pointer border ${
                          sex === g
                            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45'
                            : 'bg-slate-950 text-slate-400 border-slate-800'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={90}
                    value={age}
                    onChange={(e) => setAge(Math.max(18, Math.min(90, Number(e.target.value) || 35)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min={135}
                    max={220}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Math.max(135, Math.min(220, Number(e.target.value) || 175)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={35}
                    max={220}
                    value={weightKg}
                    onChange={(e) => setWeightKg(Math.max(35, Number(e.target.value) || 75))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 font-mono-num text-white"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-3">
                <div className="text-[11px] font-semibold text-white">
                  Optional Body Comp &amp; Fitness (improves accuracy)
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Waist (cm)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={waistCm}
                      onChange={(e) => setWaistCm(e.target.value)}
                      placeholder="e.g. 90"
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Known BF %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={knownBfPct}
                      onChange={(e) => setKnownBfPct(e.target.value)}
                      placeholder={rfmEstimate ? `Est. ${rfmEstimate}%` : 'Optional'}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">VO2max</label>
                    <input
                      type="number"
                      step="0.5"
                      value={vo2max}
                      onChange={(e) => setVo2max(e.target.value)}
                      placeholder="e.g. 38"
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono-num text-white"
                    />
                  </div>
                </div>
                <div className="text-[11px] font-mono-num text-cyan-300">
                  Live Estimate: {effectiveBf.toFixed(1)}% BF · {currentMuscleMass} kg muscle · FFMI {currentFfmi}
                  {rfmEstimate && !knownBfPct && ' (via RFM height/waist formula)'}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-cyan-950/35 border border-cyan-400/30 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-300">
                    NHANES / ACSM Reference Baseline ({age}{sex[0].toUpperCase()})
                  </div>
                  <div className="text-sm font-display font-bold text-white mt-0.5">
                    {population.summaryHeadline}
                  </div>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-cyan-400/40 flex flex-col items-center justify-center shrink-0">
                  <span className="text-xl font-mono-num font-bold text-cyan-300">
                    {population.overallHealthPercentile}
                  </span>
                  <span className="text-[8px] font-mono-num uppercase text-slate-400">PCTILE</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {population.metrics.map((m) => (
                  <div key={m.metric} className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{m.metric}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold text-cyan-300">{m.valueText}</span>
                        <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                          Top {m.topPercent}% ({m.tier})
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 rounded-full"
                        style={{ width: `${m.percentile}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>{m.note}</span>
                      <span className="font-mono-num shrink-0 ml-2">{m.peerMedianText}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="text-slate-300 leading-relaxed">
                Filtered to <strong className="text-white">{feasiblePresets.length} achievable targets</strong> matching your{' '}
                <span className="font-mono-num text-cyan-300">{heightCm} cm</span> frame &amp; physiology (unrealistic height/frame mismatches hidden):
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {feasiblePresets.map((ev) => {
                  const p = ev.preset;
                  const active = selectedPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPreset(p.id)}
                      className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400/60'
                          : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`text-[9px] font-mono-num uppercase font-bold px-1.5 py-0.5 rounded border ${
                              ev.tier === 'highly_achievable'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-cyan-500/15 text-cyan-200 border-cyan-500/30'
                            }`}
                          >
                            {ev.badgeLabel} · ~{p.weeksEst}w
                          </span>
                          <div className="text-xs font-bold text-white mt-1">{p.shortName}</div>
                          <div className="text-[11px] text-slate-400">{p.actor}</div>
                        </div>
                        {active && <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />}
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between font-mono-num text-[11px]">
                        <span className="text-white">{p.weight} kg · {p.bfPct}% BF</span>
                        <span className="text-emerald-300">Top {Math.max(1, 100 - ev.targetBfPercentile)}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Supermarket
                  </label>
                  <select
                    value={prefs.supermarket}
                    onChange={(e) => setPrefs({ ...prefs, supermarket: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="Australia — Woolworths (Woolies)">Australia — Woolworths (Woolies)</option>
                    <option value="Australia — Coles">Australia — Coles</option>
                    <option value="Germany — REWE / Edeka">Germany — REWE / Edeka</option>
                    <option value="US — Whole Foods / Trader Joe's">US — Whole Foods / Trader Joe&apos;s</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Meals per Day
                  </label>
                  <select
                    value={prefs.mealRhythm}
                    onChange={(e) => setPrefs({ ...prefs, mealRhythm: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="2 meals + 1 protein shake">2 meals + 1 protein shake</option>
                    <option value="3 meals">3 meals</option>
                    <option value="3 meals + 1 protein snack">3 meals + 1 protein snack</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-wider text-rose-300 block mb-1">
                  Foods You NEVER Eat (Strictly Excluded)
                </label>
                <input
                  type="text"
                  value={prefs.neverEat}
                  onChange={(e) => setPrefs({ ...prefs, neverEat: e.target.value })}
                  placeholder="e.g. seafood, cottage cheese, mushrooms, nuts…"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                  Training Equipment
                </label>
                <input
                  type="text"
                  value={prefs.equipment}
                  onChange={(e) => setPrefs({ ...prefs, equipment: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/75 flex items-center justify-between">
          <button
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer disabled:opacity-35"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>

          {step < 4 ? (
            <button
              onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              Next <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              disabled={saving}
              onClick={handleFinish}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving Vault…' : 'Launch My Autopilot'}
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
