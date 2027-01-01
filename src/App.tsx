import React, { useState, useMemo, useEffect, useCallback } from 'react';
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
  Cloud,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import {
  initialClients,
  ClientDataset,
  BenchmarkId,
  isPrivateBuild,
} from './types/bionic';
import { PHYSIQUE_PRESETS, computeBenchmarkForClient } from './data/presets';
import { supabase, SUPABASE_URL } from './lib/supabase';
import { loadLiveVaultClient } from './lib/liveWithingsAdapter';
import { OverviewTab } from './components/OverviewTab';
import { BodyScanTab } from './components/BodyScanTab';
import { SleepRecoveryTab } from './components/SleepRecoveryTab';
import { CardioClinicalTab } from './components/CardioClinicalTab';
import { ProtocolTab } from './components/ProtocolTab';
import { ClientRosterModal } from './components/ClientRosterModal';
import { PhysiquePickerModal } from './components/PhysiquePickerModal';
import { PrivateVaultModal } from './components/PrivateVaultModal';
import { OnboardingWizardModal } from './components/OnboardingWizardModal';

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        bionicBridge?: {
          postMessage: (msg: Record<string, unknown>) => void;
        };
      };
    };
    __bionicApp?: {
      openRoster: () => void;
      openPresets: () => void;
      openVault: () => void;
      refreshVault: () => void;
    };
  }
}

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
const QUICK_PRESETS: BenchmarkId[] = ['casinoRoyale', 'americanPsycho', 'batmanBegins', 'fightClub'];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [physiqueModalOpen, setPhysiqueModalOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [urlInviteCode, setUrlInviteCode] = useState<string | null>(null);

  // Detect native iPhone app wrapper (?ios=1 or WKWebView bridge) to render compact mobile header
  const isIosAppMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('ios') === '1' || Boolean(window.webkit?.messageHandlers?.bionicBridge);
  }, []);

  // Supabase Private Vault Auth + Live Withings Client
  const [session, setSession] = useState<Session | null>(null);
  const [liveVaultClient, setLiveVaultClient] = useState<ClientDataset | null>(null);
  const [withingsBanner, setWithingsBanner] = useState<string | null>(null);

  const [customClients, setCustomClients] = useState<ClientDataset[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CLIENTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const allClients = useMemo(
    () => (liveVaultClient ? [liveVaultClient, ...initialClients, ...customClients] : [...initialClients, ...customClients]),
    [liveVaultClient, customClients]
  );

  const [activeClientId, setActiveClientId] = useState<string>(initialClients[0].clientId);

  const refreshVaultData = useCallback(async (sess: Session | null) => {
    if (!sess?.user) {
      setLiveVaultClient(null);
      return;
    }
    const [client, profRes] = await Promise.all([
      loadLiveVaultClient(sess.user.id, sess.user.email ?? ''),
      supabase
        .from('bionic_profiles')
        .select('onboarding_completed, default_benchmark')
        .eq('user_id', sess.user.id)
        .maybeSingle(),
    ]);
    if (client) {
      setLiveVaultClient(client);
      setActiveClientId(client.clientId);
      if (profRes.data?.default_benchmark) {
        setBenchmarkId(profRes.data.default_benchmark as BenchmarkId);
      }
    }
    if (profRes.data && profRes.data.onboarding_completed === false) {
      setOnboardingOpen(true);
    }
  }, []);

  // Listen for Supabase session changes + handle ?withings=connected callback
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        refreshVaultData(data.session);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        refreshVaultData(nextSession);
      } else {
        setLiveVaultClient(null);
        setActiveClientId(initialClients[0].clientId);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [refreshVaultData]);

  // Detect ?invite=BIONIC-XXXX link for friends
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get('invite');
    if (inv) {
      setUrlInviteCode(inv.trim().toUpperCase());
      setVaultOpen(true);
    }
  }, []);

  // Detect return from Withings OAuth2 callback & trigger automatic first sync!
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const wStatus = params.get('withings');
    if (!wStatus) return;

    const detail = params.get('detail');
    window.history.replaceState({}, document.title, window.location.pathname);

    if (wStatus === 'connected') {
      setVaultOpen(true);
      setWithingsBanner('Withings account connected! Running your first live API sync...');
      supabase.auth.getSession().then(async ({ data }) => {
        const token = data.session?.access_token;
        if (!token) return;
        try {
          const resp = await fetch(`${SUPABASE_URL}/functions/v1/withings-sync`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ daysBack: 730 }),
          });
          const j = await resp.json();
          if (j?.ok) {
            setWithingsBanner(
              `Live sync complete! Loaded ${j.counts.measurements} measurements, ${j.counts.sleep} sleep nights, ${j.counts.activities} step days.`
            );
            await refreshVaultData(data.session);
          }
        } catch {
          // user can click Sync Live Data Now inside modal
        }
      });
    } else if (wStatus === 'error' || wStatus === 'denied') {
      setVaultOpen(true);
      setWithingsBanner(`Withings authorization ${wStatus}${detail ? `: ${detail}` : ''}`);
    }
  }, [refreshVaultData]);

  const activeClient = useMemo(
    () => allClients.find((c) => c.clientId === activeClientId) ?? allClients[0],
    [allClients, activeClientId]
  );

  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId>(activeClient.defaultBenchmark);

  const [overridesByClient, setOverridesByClient] = useState<
    Record<string, { weight: number; bfPct: number; muscleMass: number; date: string }>
  >({});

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

  // Expose native iOS bridge hooks and push live client metadata to the iOS top bar
  useEffect(() => {
    window.__bionicApp = {
      openRoster: () => setRosterOpen(true),
      openPresets: () => setPhysiqueModalOpen(true),
      openVault: () => setVaultOpen(true),
      refreshVault: () => {
        if (session) {
          refreshVaultData(session);
        } else {
          window.location.reload();
        }
      },
    };
    return () => {
      delete window.__bionicApp;
    };
  }, [session, refreshVaultData]);

  useEffect(() => {
    window.webkit?.messageHandlers?.bionicBridge?.postMessage({
      type: 'clientState',
      name: activeClient.profile.name,
      age: activeClient.profile.age,
      gender: activeClient.profile.gender ? activeClient.profile.gender[0].toUpperCase() : '',
      heightM: activeClient.profile.heightM,
      benchmarkName: activeBenchmark.shortName,
      isVaultUnlocked: Boolean(session),
    });
  }, [
    activeClient.profile.name,
    activeClient.profile.age,
    activeClient.profile.gender,
    activeClient.profile.heightM,
    activeBenchmark.shortName,
    session,
  ]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* TOP TELEMETRY COMMAND BAR */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#06090F]/90 backdrop-blur-xl">
        {!isIosAppMode && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Brand + Client Switcher + Private Vault Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Cpu className="w-5 h-5 text-slate-950" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-display font-bold tracking-tight text-white">
                    PROJECT <span className="text-cyan-400">BIONIC</span>
                  </h1>
                  {liveVaultClient && activeClient.clientId === liveVaultClient.clientId ? (
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 flex items-center gap-1">
                      <Cloud className="w-2.5 h-2.5" /> LIVE CLOUD VAULT
                    </span>
                  ) : isPrivateBuild ? (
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
                  Biometric Telemetry · {allClients.length} Profiles
                </div>
              </div>
            </div>

            {/* Active Client Database Trigger */}
            <button
              onClick={() => setRosterOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800/90 border border-cyan-500/30 text-left flex items-center gap-2 transition cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                <Users className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-display font-bold text-white flex items-center gap-1">
                  {activeClient.profile.name}
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                </div>
                <div className="text-[10px] font-mono-num text-slate-400">
                  {activeClient.profile.age}{activeClient.profile.gender[0].toUpperCase()} · {activeClient.profile.heightM}m ·{' '}
                  <span className="text-cyan-300">Switch</span>
                </div>
              </div>
            </button>

            {/* Private Cloud Vault / Withings API Button */}
            <button
              onClick={() => setVaultOpen(true)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                session
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                  : 'bg-slate-900/95 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-cyan-400" />
              {session ? 'My Vault & Sync' : 'Private Vault Login'}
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
                {!isQuickPreset ? activeBenchmark.shortName : `All ${PHYSIQUE_PRESETS.length}`}
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* NAVIGATION TABS */}
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 flex items-center gap-1 overflow-x-auto pb-0">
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
      <main className={`flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 ${isIosAppMode ? 'py-3.5' : 'py-6'}`}>
        {activeTab === 'overview' && (
          <OverviewTab
            client={activeClient}
            benchmark={activeBenchmark}
            session={session}
            onNavigate={(t) => setActiveTab(t as TabId)}
            onOpenPhysiquePicker={() => setPhysiqueModalOpen(true)}
            onOpenVault={() => setVaultOpen(true)}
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
          ? 'Synthetic Sham Client Database · Log into Private Vault for live Withings API sync'
          : 'Private Telemetry Mode (RLS-Protected)'}{' '}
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
        onSelect={(id) => {
          setBenchmarkId(id);
          if (session?.user && !activeClient.isDemo) {
            supabase
              .from('bionic_profiles')
              .update({ default_benchmark: id, updated_at: new Date().toISOString() })
              .eq('user_id', session.user.id)
              .then(() => {});
          }
        }}
        client={activeClient}
      />

      <PrivateVaultModal
        isOpen={vaultOpen}
        onClose={() => setVaultOpen(false)}
        session={session}
        withingsBanner={withingsBanner}
        initialInviteCode={urlInviteCode}
        onVaultSynced={() => refreshVaultData(session)}
        onOpenOnboarding={() => setOnboardingOpen(true)}
      />

      <OnboardingWizardModal
        isOpen={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        session={session}
        initialProfile={{
          name: activeClient.isDemo ? '' : activeClient.profile.name,
          gender: activeClient.profile.gender,
          age: activeClient.profile.age,
          dob: activeClient.profile.dob,
          heightM: activeClient.profile.heightM,
          weightKg: activeClient.snapshots.current.weight,
          bfPct: activeClient.snapshots.current.bfPct,
          vo2max: activeClient.snapshots.current.vo2max,
          bpSystolic: activeClient.snapshots.current.bpSystolic,
          bpDiastolic: activeClient.snapshots.current.bpDiastolic,
          defaultBenchmark: benchmarkId,
        }}
        onCompleted={async (chosenPreset) => {
          setBenchmarkId(chosenPreset);
          await refreshVaultData(session);
        }}
      />
    </div>
  );
}
