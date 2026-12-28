import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  Scan,
  Moon,
  HeartPulse,
  ClipboardCheck,
  Cpu,
  Users,
  ChevronDown,
  Trophy,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import {
  initialClients,
  ClientDataset,
  BenchmarkId,
  isPrivateBuild,
} from './types/bionic';
import { PHYSIQUE_PRESETS, computeBenchmarkForClient } from './data/presets';
import { OverviewTab } from './components/OverviewTab';
import { BodyScanTab } from './components/BodyScanTab';
import { SleepRecoveryTab } from './components/SleepRecoveryTab';
import { CardioClinicalTab } from './components/CardioClinicalTab';
import { ProtocolTab } from './components/ProtocolTab';
import { ClientRosterModal } from './components/ClientRosterModal';
import { PhysiquePickerModal } from './components/PhysiquePickerModal';

type TabId = 'overview' | 'body' | 'sleep' | 'cardio' | 'protocol';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Command Center', icon: Activity },
  { id: 'body', label: 'Body Scan & Simulator', icon: Scan },
  { id: 'sleep', label: 'Sleep & Recovery', icon: Moon },
  { id: 'cardio', label: 'Cardio & Clinical', icon: HeartPulse },
  { id: 'protocol', label: '52-Week Protocol', icon: ClipboardCheck },
];

const CUSTOM_CLIENTS_KEY = 'project_bionic_custom_clients_v1';

// Quick-access top-bar preset pills (plus "All 7 Presets" modal trigger)
const QUICK_PRESETS: BenchmarkId[] = ['casinoRoyale', 'americanPsycho', 'batmanBegins', 'fightClub'];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [physiqueModalOpen, setPhysiqueModalOpen] = useState(false);

  const [customClients, setCustomClients] = useState<ClientDataset[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CLIENTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const allClients = useMemo(
    () => [...initialClients, ...customClients],
    [customClients]
  );

  const [activeClientId, setActiveClientId] = useState<string>(allClients[0].clientId);

  const activeClient = useMemo(
    () => allClients.find((c) => c.clientId === activeClientId) ?? allClients[0],
    [allClients, activeClientId]
  );

  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId>(activeClient.defaultBenchmark);

  const [overridesByClient, setOverridesByClient] = useState<
    Record<string, { weight: number; bfPct: number; muscleMass: number; date: string }>
  >({});

  // Load any saved weigh-in override for the active client
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`project_bionic_weighins_${activeClient.clientId}`);
      const parsed = saved ? JSON.parse(saved) : [];
      if (parsed.length > 0) {
        setOverridesByClient((prev) => ({ ...prev, [activeClient.clientId]: parsed[0] }));
      }
    } catch {
      // ignore storage errors
    }
  }, [activeClient.clientId]);

  const handleSelectClient = (clientId: string) => {
    setActiveClientId(clientId);
    const next = allClients.find((c) => c.clientId === clientId);
    if (next) {
      setBenchmarkId(next.defaultBenchmark);
    }
  };

  const handleAddClient = (newClient: ClientDataset) => {
    const next = [...customClients, newClient];
    setCustomClients(next);
    localStorage.setItem(CUSTOM_CLIENTS_KEY, JSON.stringify(next));
  };

  const latestOverride = overridesByClient[activeClient.clientId] ?? null;

  const activeBenchmark = useMemo(() => {
    const cur = activeClient.snapshots.current;
    const fatMass = latestOverride
      ? (latestOverride.weight * latestOverride.bfPct) / 100
      : cur.fatMass;
    const muscleMass = latestOverride ? latestOverride.muscleMass : cur.muscleMass;
    return computeBenchmarkForClient(
      benchmarkId,
      activeClient.profile.heightM,
      fatMass,
      muscleMass
    );
  }, [benchmarkId, activeClient, latestOverride]);

  const isQuickPreset = QUICK_PRESETS.includes(benchmarkId);

  return (
    <div className="min-h-screen flex flex-col">
      {/* TOP TELEMETRY COMMAND BAR */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#06090F]/90 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Brand + Client Switcher Button */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Cpu className="w-5 h-5 text-slate-950" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-display font-bold tracking-tight text-white">
                    PROJECT <span className="text-cyan-400">BIONIC</span>
                  </h1>
                  {isPrivateBuild ? (
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/35 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> LOCAL PRIVATE
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                      <ShieldCheck className="w-2.5 h-2.5" /> SHAM DEMO DB
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  Biometric Transformation Telemetry · {allClients.length} Clients Loaded
                </div>
              </div>
            </div>

            {/* Active Client Database Trigger */}
            <button
              onClick={() => setRosterOpen(true)}
              className="ml-0 sm:ml-2 px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800/90 border border-cyan-500/30 text-left flex items-center gap-2.5 transition cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                <Users className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                  {activeClient.profile.name}
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                </div>
                <div className="text-[10px] font-mono-num text-slate-400">
                  {activeClient.profile.age}{activeClient.profile.gender[0].toUpperCase()} · {activeClient.profile.heightM}m ·{' '}
                  <span className="text-cyan-300">Switch / Add Client</span>
                </div>
              </div>
            </button>
          </div>

          {/* Target Physique Presets Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap items-center bg-slate-900/95 p-1 rounded-xl border border-slate-800 gap-1">
              {QUICK_PRESETS.map((pid) => {
                const spec = PHYSIQUE_PRESETS.find((p) => p.id === pid)!;
                const active = benchmarkId === pid;
                return (
                  <button
                    key={pid}
                    onClick={() => setBenchmarkId(pid)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/45'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {spec.shortName}
                  </button>
                );
              })}

              <button
                onClick={() => setPhysiqueModalOpen(true)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  !isQuickPreset
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                    : 'bg-slate-800/80 text-cyan-300 hover:bg-slate-800'
                }`}
              >
                <Trophy className="w-3 h-3" />
                {!isQuickPreset ? activeBenchmark.shortName : `All ${PHYSIQUE_PRESETS.length} Presets`}
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto pb-0">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-500/5'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* MAIN CONTENT CANVAS */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'overview' && (
          <OverviewTab
            client={activeClient}
            benchmark={activeBenchmark}
            onNavigate={(t) => setActiveTab(t as TabId)}
            onOpenPhysiquePicker={() => setPhysiqueModalOpen(true)}
            latestOverride={latestOverride}
          />
        )}
        {activeTab === 'body' && (
          <BodyScanTab client={activeClient} benchmark={activeBenchmark} />
        )}
        {activeTab === 'sleep' && <SleepRecoveryTab client={activeClient} />}
        {activeTab === 'cardio' && <CardioClinicalTab client={activeClient} />}
        {activeTab === 'protocol' && (
          <ProtocolTab
            client={activeClient}
            benchmark={activeBenchmark}
            onLogCheckin={(entry) =>
              setOverridesByClient((prev) => ({ ...prev, [activeClient.clientId]: entry }))
            }
            latestOverride={latestOverride}
          />
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-800/70 py-4 px-6 text-center text-[11px] font-mono-num text-slate-500">
        PROJECT BIONIC //{' '}
        {activeClient.isDemo
          ? 'Synthetic Sham Client Database (Zero real user health data in web build)'
          : 'LOCAL PRIVATE MODE — Never deploy private telemetry'}{' '}
        · Informational fitness telemetry, not medical advice.
      </footer>

      {/* MODALS */}
      <ClientRosterModal
        isOpen={rosterOpen}
        onClose={() => setRosterOpen(false)}
        clients={allClients}
        activeClientId={activeClient.clientId}
        onSelectClient={handleSelectClient}
        onAddClient={handleAddClient}
      />

      <PhysiquePickerModal
        isOpen={physiqueModalOpen}
        onClose={() => setPhysiqueModalOpen(false)}
        activeId={benchmarkId}
        onSelect={setBenchmarkId}
        client={activeClient}
      />
    </div>
  );
}
