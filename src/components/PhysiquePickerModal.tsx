import React, { useState, useMemo } from 'react';
import { X, Trophy, CheckCircle2, Flame, ShieldCheck, AlertTriangle, Sparkles } from 'lucide-react';
import { BenchmarkId, evaluatePresetsForUser } from '../data/presets';
import { ClientDataset } from '../types/bionic';
import type { BiologicalSex } from '../lib/populationNorms';

interface PhysiquePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeId: BenchmarkId;
  onSelect: (id: BenchmarkId) => void;
  client: ClientDataset;
}

export const PhysiquePickerModal: React.FC<PhysiquePickerModalProps> = ({
  isOpen,
  onClose,
  activeId,
  onSelect,
  client,
}) => {
  const [showAllFrames, setShowAllFrames] = useState(false);

  const cur = client.snapshots.current;
  const sex: BiologicalSex =
    client.profile.gender.toLowerCase().startsWith('f') ? 'female' : 'male';

  const evaluated = useMemo(
    () =>
      evaluatePresetsForUser({
        sex,
        age: client.profile.age,
        heightM: client.profile.heightM,
        currentFatMassKg: cur.fatMass,
        currentMuscleMassKg: cur.muscleMass,
        currentFfmi: cur.ffmi,
        includeOtherSex: showAllFrames,
      }),
    [sex, client.profile.age, client.profile.heightM, cur.fatMass, cur.muscleMass, cur.ffmi, showAllFrames]
  );

  if (!isOpen) return null;

  const visible = showAllFrames ? evaluated : evaluated.filter((e) => e.feasible);
  const hiddenCount = evaluated.length - evaluated.filter((e) => e.feasible).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bionic-card-glow w-full max-w-4xl rounded-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-cyan-400" />
              Achievable Target Physiques
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Matched to{' '}
              <strong className="text-cyan-300">
                {client.profile.name} ({client.profile.age}{sex[0].toUpperCase()} · {Math.round(client.profile.heightM * 100)} cm)
              </strong>{' '}
              — filtered for realistic frame &amp; natural FFMI
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 sm:px-6 py-2.5 bg-slate-950/70 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Showing <strong className="text-white">{visible.length}</strong> realistic matches
            {hiddenCount > 0 && !showAllFrames && (
              <span> ({hiddenCount} height-mismatched hidden)</span>
            )}
          </span>
          <button
            onClick={() => setShowAllFrames((v) => !v)}
            className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            {showAllFrames ? 'Show Realistic Matches Only' : 'Browse Full Catalog (All Heights & Both Sexes)'}
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((ev) => {
            const scaled = ev.preset;
            const isSelected = scaled.id === activeId;
            const badgeStyle =
              ev.tier === 'highly_achievable'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : ev.tier === 'ambitious'
                  ? 'bg-cyan-500/15 text-cyan-200 border-cyan-500/30'
                  : ev.tier === 'stretch'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

            return (
              <button
                key={scaled.id}
                onClick={() => {
                  onSelect(scaled.id);
                  onClose();
                }}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10'
                    : ev.tier === 'mismatch'
                      ? 'bg-slate-900/45 border-rose-500/25 opacity-80 hover:opacity-100'
                      : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[9px] font-mono-num uppercase font-bold px-1.5 py-0.5 rounded border ${badgeStyle}`}>
                          {ev.badgeLabel}
                        </span>
                        <span className="text-[9px] font-mono-num text-slate-400">
                          {ev.frameMatchLabel} (ref {Math.round(scaled.refHeightM * 100)}cm)
                        </span>
                        {scaled.matureIcon && (
                          <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 flex items-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5" /> 45–60+ Icon
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-display font-bold text-white mt-1">
                        {scaled.label}
                      </h3>
                      <div className="text-xs text-slate-300 font-medium">{scaled.actor}</div>
                    </div>
                    {isSelected ? (
                      <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-[10px] font-semibold flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 font-mono-num text-[10px] shrink-0">
                        ~{scaled.weeksEst} wks
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 leading-relaxed mb-2.5">{scaled.tagline}</p>

                  {ev.tier === 'mismatch' && (
                    <div className="mb-2.5 p-2 rounded-lg bg-rose-950/40 border border-rose-500/30 text-[11px] text-rose-200 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      <span>{ev.reason}</span>
                    </div>
                  )}

                  {/* Auto-scaled metrics */}
                  <div className="grid grid-cols-4 gap-1.5 bg-slate-950/75 rounded-xl p-2.5 border border-slate-800/80 text-center font-mono-num">
                    <div>
                      <div className="text-[9px] text-slate-500">WEIGHT</div>
                      <div className="text-xs font-bold text-white">{scaled.weight}kg</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">BODY FAT</div>
                      <div className="text-xs font-bold text-amber-300">{scaled.bfPct}%</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">MUSCLE</div>
                      <div className="text-xs font-bold text-emerald-300">{scaled.muscleMass}kg</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">FFMI</div>
                      <div className="text-xs font-bold text-cyan-300">{scaled.ffmi}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/70 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-emerald-300/90">
                    <span>Goal Leanness: Top {Math.max(1, 100 - ev.targetBfPercentile)}% for your age</span>
                    <span>FFMI: Top {Math.max(1, 100 - ev.targetFfmiPercentile)}%</span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-start gap-1">
                    <Flame className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span>{scaled.trainingBias}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
