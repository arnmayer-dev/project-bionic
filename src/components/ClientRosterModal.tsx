import React, { useState } from 'react';
import {
  Users,
  X,
  Plus,
  Search,
  CheckCircle2,
  ShieldCheck,
  Lock,
  Sparkles,
} from 'lucide-react';
import { ClientDataset, synthesizeNewClient } from '../types/bionic';
import { BenchmarkId, PHYSIQUE_PRESETS } from '../data/presets';

interface ClientRosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: ClientDataset[];
  activeClientId: string;
  onSelectClient: (clientId: string) => void;
  onAddClient: (client: ClientDataset) => void;
}

export const ClientRosterModal: React.FC<ClientRosterModalProps> = ({
  isOpen,
  onClose,
  clients,
  activeClientId,
  onSelectClient,
  onAddClient,
}) => {
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [age, setAge] = useState('44');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [heightM, setHeightM] = useState('1.81');
  const [weight, setWeight] = useState('87.5');
  const [bfPct, setBfPct] = useState('22.5');
  const [sleepHours, setSleepHours] = useState('6.1');
  const [vo2max, setVo2max] = useState('34');
  const [defaultBenchmark, setDefaultBenchmark] = useState<BenchmarkId>('casinoRoyale');

  if (!isOpen) return null;

  const filtered = clients.filter(
    (c) =>
      c.profile.name.toLowerCase().includes(search.toLowerCase()) ||
      c.archetype.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newClient = synthesizeNewClient({
      name: name.trim(),
      age: Math.max(18, Math.min(85, parseInt(age, 10) || 40)),
      gender,
      heightM: Math.max(1.45, Math.min(2.15, parseFloat(heightM) || 1.8)),
      weight: Math.max(45, Math.min(160, parseFloat(weight) || 85)),
      bfPct: Math.max(7, Math.min(45, parseFloat(bfPct) || 22)),
      sleepHours: Math.max(4, Math.min(10, parseFloat(sleepHours) || 6.2)),
      vo2max: Math.max(22, Math.min(70, parseInt(vo2max, 10) || 35)),
      defaultBenchmark,
    });
    onAddClient(newClient);
    onSelectClient(newClient.clientId);
    setShowCreate(false);
    setName('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bionic-card-glow w-full max-w-3xl rounded-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              Project Bionic — Client Database
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Synthetic sham client roster for web showcase · Add &amp; switch profiles live
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search clients or archetypes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:border-cyan-400 outline-none"
            />
          </div>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showCreate ? 'Back to Roster' : 'Add Sham Client'}
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {showCreate ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Generate a full synthetic 8-year telemetry profile (stored locally in your browser)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Full Name</label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Alex Sterling"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Default Target Physique</label>
                  <select
                    value={defaultBenchmark}
                    onChange={(e) => setDefaultBenchmark(e.target.value as BenchmarkId)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                  >
                    {PHYSIQUE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName} ({p.actor})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Age</label>
                  <input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Gender</label>
                  <select value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female')} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Height (m)</label>
                  <input type="number" step="0.01" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Weight (kg)</label>
                  <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Body Fat (%)</label>
                  <input type="number" step="0.1" value={bfPct} onChange={(e) => setBfPct(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Sleep (hrs/nt)</label>
                  <input type="number" step="0.1" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">VO2max</label>
                  <input type="number" value={vo2max} onChange={(e) => setVo2max(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white" />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold text-xs transition cursor-pointer"
              >
                Synthesize Telemetry &amp; Load Client Dashboard
              </button>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((c) => {
                const isSelected = c.clientId === activeClientId;
                const s = c.snapshots.current;
                const preset = PHYSIQUE_PRESETS.find((p) => p.id === c.defaultBenchmark);
                return (
                  <button
                    key={c.clientId}
                    onClick={() => {
                      onSelectClient(c.clientId);
                      onClose();
                    }}
                    className={`text-left p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-display font-bold text-white">
                              {c.profile.name}
                            </span>
                            {!c.isDemo ? (
                              <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/35 flex items-center gap-0.5">
                                <Lock className="w-2.5 h-2.5" /> PRIVATE
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                SHAM DEMO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-cyan-300 font-medium mt-0.5">
                            {c.archetype}
                          </div>
                        </div>

                        <div className="text-right">
                          <div
                            className={`text-lg font-mono-num font-bold leading-none ${
                              s.bionicScore >= 80
                                ? 'text-emerald-300'
                                : s.bionicScore >= 60
                                  ? 'text-cyan-300'
                                  : 'text-rose-400'
                            }`}
                          >
                            {s.bionicScore}
                          </div>
                          <div className="text-[9px] uppercase text-slate-500">BIONIC</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-[11px] font-mono-num">
                        <div>
                          <span className="text-slate-500 block text-[9px]">FRAME</span>
                          <span className="text-slate-200">
                            {c.profile.age}{c.profile.gender[0].toUpperCase()} · {c.profile.heightM}m
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[9px]">BODY COMP</span>
                          <span className="text-amber-300">
                            {s.weight}kg · {s.bfPct}%
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[9px]">MUSCLE / VO2</span>
                          <span className="text-emerald-300">
                            {s.muscleMass}kg · {s.vo2max}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[10px]">
                      <span className="text-slate-400">
                        Default Target: <strong className="text-slate-200">{preset?.shortName}</strong>
                      </span>
                      {isSelected && (
                        <span className="text-cyan-300 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
