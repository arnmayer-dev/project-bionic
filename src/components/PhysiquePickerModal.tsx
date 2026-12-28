import React from 'react';
import { X, Trophy, CheckCircle2, Flame } from 'lucide-react';
import {
  BenchmarkId,
  PHYSIQUE_PRESETS,
  computeBenchmarkForClient,
} from '../data/presets';
import { ClientDataset } from '../types/bionic';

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
  if (!isOpen) return null;

  const cur = client.snapshots.current;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bionic-card-glow w-full max-w-4xl rounded-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-cyan-400" />
              Iconic Target Physique Presets
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Every target is physiologically auto-scaled via FFMI &amp; BF% to{' '}
              <strong className="text-cyan-300">
                {client.profile.name}&apos;s {client.profile.heightM}m frame
              </strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {PHYSIQUE_PRESETS.map((preset) => {
            const scaled = computeBenchmarkForClient(
              preset.id,
              client.profile.heightM,
              cur.fatMass,
              cur.muscleMass
            );
            const isSelected = preset.id === activeId;
            return (
              <button
                key={preset.id}
                onClick={() => {
                  onSelect(preset.id);
                  onClose();
                }}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10'
                    : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <div className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-400">
                        {preset.era}
                      </div>
                      <h3 className="text-sm font-display font-bold text-white mt-0.5">
                        {preset.label}
                      </h3>
                      <div className="text-xs text-slate-300 font-medium">{preset.actor}</div>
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

                  <p className="text-xs text-slate-400 leading-relaxed mb-3">{preset.tagline}</p>

                  {/* Auto-scaled metrics for active client */}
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

                <div className="mt-3 pt-2.5 border-t border-slate-800/70">
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {preset.signatureTraits.map((tr) => (
                      <span
                        key={tr}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300"
                      >
                        {tr}
                      </span>
                    ))}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-start gap-1">
                    <Flame className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span>{preset.trainingBias}</span>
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
