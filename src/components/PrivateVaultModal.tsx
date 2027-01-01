import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  CheckCircle2,
  Smartphone,
  RotateCw,
  ChevronDown,
  ChevronUp,
  UserPlus,
  BarChart3,
  Trash2,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_URL, WITHINGS_CALLBACK_URL } from '../lib/supabase';

interface InviteRow {
  id: string;
  code: string;
  label: string | null;
  max_uses: number;
  uses_count: number;
  active: boolean;
  created_at: string;
}

interface PrivateVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: Session | null;
  withingsBanner?: string | null;
  initialInviteCode?: string | null;
  onVaultSynced: () => Promise<void>;
  onOpenOnboarding?: () => void;
}

function generateSecretKey(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return 'bionic_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `BIONIC-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export const PrivateVaultModal: React.FC<PrivateVaultModalProps> = ({
  isOpen,
  onClose,
  session,
  withingsBanner,
  initialInviteCode,
  onVaultSynced,
  onOpenOnboarding,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(initialInviteCode ? 'signup' : 'signin');
  const [inviteCode, setInviteCode] = useState(initialInviteCode || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [heightM, setHeightM] = useState('1.84');
  const [dob, setDob] = useState('1980-01-01');

  // Private Beta Friend Invites state
  const [showInvites, setShowInvites] = useState(false);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [inviteLabel, setInviteLabel] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const [authLoading, setAuthLoading] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Apple Health Auto-Sync state
  const [ingestKey, setIngestKey] = useState<string | null>(null);
  const [lastIngestedAt, setLastIngestedAt] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<{
    measurements?: number;
    sleep?: number;
    activities?: number;
    workouts?: number;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Collapsible Direct Withings API state
  const [showWithingsApi, setShowWithingsApi] = useState(false);
  const [secretsConfigured, setSecretsConfigured] = useState<boolean | null>(null);
  const [profileConnected, setProfileConnected] = useState(false);
  const [syncingWithings, setSyncingWithings] = useState(false);
  const [connectingWithings, setConnectingWithings] = useState(false);
  const [copiedCb, setCopiedCb] = useState(false);

  const ensureIngestKey = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('bionic_ingest_keys')
      .select('api_key, last_ingested_at, last_summary')
      .eq('user_id', userId)
      .maybeSingle();

    if (data?.api_key) {
      setIngestKey(data.api_key);
      setLastIngestedAt(data.last_ingested_at ?? null);
      setLastSummary(data.last_summary ?? null);
      return;
    }

    const freshKey = generateSecretKey();
    const { data: inserted } = await supabase
      .from('bionic_ingest_keys')
      .upsert({ user_id: userId, api_key: freshKey }, { onConflict: 'user_id' })
      .select('api_key, last_ingested_at, last_summary')
      .maybeSingle();

    setIngestKey(inserted?.api_key ?? freshKey);
  }, []);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setAuthMode('signup');
    }
  }, [initialInviteCode]);

  const loadInvites = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('bionic_invites')
      .select('id, code, label, max_uses, uses_count, active, created_at')
      .eq('created_by', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    setInvites((data as InviteRow[]) ?? []);
  }, []);

  useEffect(() => {
    if (!isOpen || !session?.user) return;
    ensureIngestKey(session.user.id);
    loadInvites(session.user.id);

    supabase
      .from('bionic_profiles')
      .select('display_name, height_m, dob, withings_connected')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDisplayName(data.display_name || '');
          setHeightM(String(data.height_m ?? 1.84));
          setDob(String(data.dob ?? '1980-01-01'));
          setProfileConnected(Boolean(data.withings_connected));
        }
      });
  }, [isOpen, session, withingsBanner, ensureIngestKey]);

  useEffect(() => {
    if (!isOpen || !showWithingsApi) return;
    fetch(`${SUPABASE_URL}/functions/v1/withings-connect`)
      .then((r) => r.json())
      .then((d) => setSecretsConfigured(Boolean(d?.configured)))
      .catch(() => setSecretsConfigured(null));
  }, [isOpen, showWithingsApi]);

  if (!isOpen) return null;

  const appleHealthEndpoint = `${SUPABASE_URL}/functions/v1/apple-health-ingest`;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMsg(null);
    try {
      if (authMode === 'signup') {
        const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inviteCode: inviteCode.trim().toUpperCase(),
            email: email.trim(),
            password,
            displayName: displayName.trim(),
          }),
        });
        const json = await resp.json();
        if (!resp.ok || !json.ok) {
          throw new Error(json?.error || json?.detail || 'Invite signup failed');
        }
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        setAuthMsg({ type: 'ok', text: 'Private Vault created! Launching your personal onboarding…' });
        onClose();
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setAuthMsg({ type: 'ok', text: 'Signed into your Private Vault.' });
      }
    } catch (err: any) {
      setAuthMsg({ type: 'error', text: err?.message ?? 'Authentication failed' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRotateKey = async () => {
    if (!session?.user) return;
    setRotatingKey(true);
    const nextKey = generateSecretKey();
    await supabase
      .from('bionic_ingest_keys')
      .upsert(
        { user_id: session.user.id, api_key: nextKey, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
    setIngestKey(nextKey);
    setRotatingKey(false);
    setStatusMsg('Generated a new private webhook key. Paste the updated URL into Health Auto Export.');
  };

  const handleRefreshVault = async () => {
    if (!session?.user) return;
    setRefreshingData(true);
    setStatusMsg(null);
    await ensureIngestKey(session.user.id);
    await onVaultSynced();
    setRefreshingData(false);
    setStatusMsg('Refreshed telemetry from your Private Cloud Vault!');
  };

  const handleCreateInvite = async () => {
    if (!session?.user) return;
    setCreatingInvite(true);
    const code = generateInviteCode();
    const { data } = await supabase
      .from('bionic_invites')
      .insert({
        code,
        created_by: session.user.id,
        label: inviteLabel.trim() || 'Private Beta Friend',
        max_uses: 1,
      })
      .select('id, code, label, max_uses, uses_count, active, created_at')
      .single();
    if (data) {
      setInvites((prev) => [data as InviteRow, ...prev]);
      setInviteLabel('');
    }
    setCreatingInvite(false);
  };

  const handleDeleteInvite = async (id: string) => {
    setInvites((prev) => prev.filter((i) => i.id !== id));
    await supabase.from('bionic_invites').delete().eq('id', id);
  };

  const handleSaveProfile = async () => {
    if (!session?.user) return;
    await supabase.from('bionic_profiles').upsert(
      {
        user_id: session.user.id,
        display_name: displayName.trim() || session.user.email?.split('@')[0] || 'Bionic Athlete',
        height_m: parseFloat(heightM) || 1.84,
        dob: dob || '1980-01-01',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    setStatusMsg('Profile settings saved.');
    await onVaultSynced();
  };

  const handleConnectWithings = async () => {
    if (!session?.access_token) return;
    setConnectingWithings(true);
    try {
      const cleanReturnUrl = `${window.location.origin}${window.location.pathname}`;
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/withings-connect`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ redirectTo: cleanReturnUrl }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.authorizeUrl) {
        setStatusMsg(json?.message || json?.error || 'Could not start Withings OAuth flow.');
        return;
      }
      window.location.href = json.authorizeUrl;
    } catch (err: any) {
      setStatusMsg(String(err?.message ?? err));
    } finally {
      setConnectingWithings(false);
    }
  };

  const handleSyncWithings = async () => {
    if (!session?.access_token) return;
    setSyncingWithings(true);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/withings-sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ daysBack: 730 }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        setStatusMsg(json?.error || 'Sync failed.');
        return;
      }
      const c = json.counts;
      setStatusMsg(
        `Synced Withings API: ${c.measurements} measurements, ${c.sleep} sleep nights, ${c.activities} step days.`
      );
      await onVaultSynced();
    } catch (err: any) {
      setStatusMsg(String(err?.message ?? err));
    } finally {
      setSyncingWithings(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bionic-card-glow w-full max-w-xl rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-cyan-400" />
              Project Bionic — Private Cloud Vault
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              RLS-protected Supabase Postgres · Live Apple Health Auto-Sync
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {withingsBanner && (
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{withingsBanner}</span>
            </div>
          )}

          {!session ? (
            <div className="space-y-4">
              <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthMsg(null);
                  }}
                  className={`flex-1 py-2 rounded-lg font-semibold transition cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400'
                  }`}
                >
                  Sign In to Vault
                </button>
                <button
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthMsg(null);
                  }}
                  className={`flex-1 py-2 rounded-lg font-semibold transition cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400'
                  }`}
                >
                  Join With Invite Code
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-cyan-300 block mb-1">Private Invite Code</label>
                      <input
                        required
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="BIONIC-XXXX-XXXX"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/40 text-xs font-mono-num text-cyan-200 focus:border-cyan-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Your First Name</label>
                      <input
                        required
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Alex"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Email</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Password (min 8 chars)</label>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                  />
                </div>

                {authMsg && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      authMsg.type === 'error'
                        ? 'bg-rose-950/50 border border-rose-500/40 text-rose-200'
                        : 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authMsg.text}</span>
                  </div>
                )}

                <button
                  disabled={authLoading}
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  {authLoading
                    ? 'Authenticating...'
                    : authMode === 'signin'
                      ? 'Unlock Private Vault'
                      : 'Create Private Vault Account'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Signed-In Header */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/80 border border-emerald-500/25">
                <div>
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Vault Unlocked
                  </div>
                  <div className="text-xs font-mono-num text-slate-300 mt-0.5">
                    {session.user.email}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await supabase.auth.signOut();
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>

              {/* PRIMARY: NATIVE iOS APPLE HEALTHKIT AUTO-SYNC */}
              <div className="p-4 rounded-2xl bg-slate-950/85 border border-cyan-500/35 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-cyan-400" />
                    Apple Health Auto-Sync (iOS App)
                  </h3>
                  <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {lastIngestedAt ? 'LIVE SYNCED' : 'NATIVE HEALTHKIT'}
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Your native <strong className="text-cyan-300">Project Bionic iOS app</strong> reads Withings, Garmin, Apple Watch, BP, sleep, steps &amp; workouts directly from Apple Health in the background and uploads them using your private <code className="text-slate-200">x-bionic-key</code>.
                </p>

                {/* Clean Endpoint URL */}
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    1. Endpoint URL (POST)
                  </span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono-num text-cyan-300 truncate">
                      {appleHealthEndpoint}
                    </code>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(appleHealthEndpoint);
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedWebhook ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                {/* Secret Header Key */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      2. HTTP Header: <code className="text-cyan-300">x-bionic-key</code> (Keep Secret)
                    </span>
                    <button
                      disabled={rotatingKey}
                      onClick={handleRotateKey}
                      className="text-[10px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCw className={`w-2.5 h-2.5 ${rotatingKey ? 'animate-spin' : ''}`} />
                      Rotate Key
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono-num text-emerald-300 truncate">
                      {ingestKey || 'Generating private key...'}
                    </code>
                    <button
                      disabled={!ingestKey}
                      onClick={() => {
                        if (!ingestKey) return;
                        navigator.clipboard.writeText(ingestKey);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs text-cyan-200 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey ? 'Copied' : 'Copy Key'}
                    </button>
                  </div>
                </div>

                {/* Native iOS Setup Steps */}
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
                  <div className="font-semibold text-white">Connect in the Project Bionic iOS App (once):</div>
                  <div>1. Tap <strong>Copy Key</strong> above to copy your secret <code className="text-emerald-300">x-bionic-key</code>.</div>
                  <div>2. Close this popup and tap the top-left <strong>Sync Status</strong> pill (or sliders icon).</div>
                  <div>3. Paste the key into <strong>Private Vault Key</strong> → tap <strong>Test Key</strong> → grant Apple Health read permissions.</div>
                </div>

                {lastIngestedAt && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[11px] font-mono-num text-emerald-200">
                    Last iPhone push: {new Date(lastIngestedAt).toLocaleString()}
                    {lastSummary && (
                      <div className="text-emerald-300/80 mt-0.5">
                        Batch: {lastSummary.measurements ?? 0} body/vitals · {lastSummary.sleep ?? 0} sleep nights · {lastSummary.activities ?? 0} step days · {lastSummary.workouts ?? 0} workouts
                      </div>
                    )}
                  </div>
                )}

                <button
                  disabled={refreshingData}
                  onClick={handleRefreshVault}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingData ? 'animate-spin' : ''}`} />
                  {refreshingData ? 'Loading Vault Telemetry...' : 'Refresh Dashboard From Live Vault'}
                </button>
              </div>

              {statusMsg && (
                <div className="p-2.5 rounded-xl bg-slate-900 border border-cyan-500/30 text-xs text-cyan-200">
                  {statusMsg}
                </div>
              )}

              {/* Profile Calibration */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="text-xs font-display font-bold text-slate-200">
                  Vault Profile Calibration
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Display Name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Height (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={heightM}
                      onChange={(e) => setHeightM(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">DOB</label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-num text-white"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleSaveProfile}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-semibold cursor-pointer"
                  >
                    Save Profile
                  </button>
                  {onOpenOnboarding && (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenOnboarding();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs text-cyan-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5" /> Population Baseline &amp; Setup Wizard
                    </button>
                  )}
                </div>
              </div>

              {/* Invite a Friend (Isolated Private Beta Accounts) */}
              <div className="rounded-2xl bg-slate-900/50 border border-slate-800 overflow-hidden">
                <button
                  onClick={() => setShowInvites((v) => !v)}
                  className="w-full px-4 py-3 text-left text-xs font-semibold text-cyan-200 hover:text-white flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <UserPlus className="w-3.5 h-3.5 text-cyan-400" />
                    Invite a Friend (Private Beta · Strictly Isolated RLS Vault)
                  </span>
                  {showInvites ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showInvites && (
                  <div className="px-4 pb-4 space-y-3 border-t border-slate-800/80 pt-3">
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Generate a single-use invite code. Each friend gets their own completely isolated Supabase Vault (Row-Level Security ensures they can never see your data, and AI usage is capped at 25 calls/day per account).
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inviteLabel}
                        onChange={(e) => setInviteLabel(e.target.value)}
                        placeholder="Friend's name (optional note)"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                      />
                      <button
                        disabled={creatingInvite}
                        onClick={handleCreateInvite}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {creatingInvite ? 'Creating…' : 'New Invite Code'}
                      </button>
                    </div>
                    {invites.length > 0 && (
                      <div className="space-y-1.5">
                        {invites.map((inv) => {
                          const shareLink = `${window.location.origin}${window.location.pathname}?invite=${inv.code}`;
                          return (
                            <div
                              key={inv.id}
                              className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <div className="font-mono-num font-bold text-cyan-300 flex items-center gap-2">
                                  <span>{inv.code}</span>
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded ${
                                      inv.uses_count >= inv.max_uses
                                        ? 'bg-slate-800 text-slate-400'
                                        : 'bg-emerald-500/15 text-emerald-300'
                                    }`}
                                  >
                                    {inv.uses_count >= inv.max_uses ? 'USED' : 'READY'}
                                  </span>
                                </div>
                                <div className="text-slate-400 truncate">{inv.label || 'Private Beta'}</div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(shareLink);
                                    setCopiedInviteId(inv.id);
                                    setTimeout(() => setCopiedInviteId(null), 2000);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                >
                                  {copiedInviteId === inv.id ? 'Copied Link' : 'Copy Link'}
                                </button>
                                <button
                                  onClick={() => handleDeleteInvite(inv.id)}
                                  className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                                  aria-label="Delete invite"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Collapsible: Direct Withings OAuth2 */}
              <div className="rounded-2xl bg-slate-900/40 border border-slate-800 overflow-hidden">
                <button
                  onClick={() => setShowWithingsApi((v) => !v)}
                  className="w-full px-4 py-3 text-left text-xs font-semibold text-slate-400 hover:text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Optional: Direct Withings OAuth2 API (Requires B2B Portal)</span>
                  {showWithingsApi ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showWithingsApi && (
                  <div className="px-4 pb-4 space-y-3 border-t border-slate-800/80 pt-3">
                    <div className="flex items-center gap-2">
                      <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono-num text-slate-300 truncate">
                        {WITHINGS_CALLBACK_URL}
                      </code>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(WITHINGS_CALLBACK_URL);
                          setCopiedCb(true);
                          setTimeout(() => setCopiedCb(false), 2000);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 text-[11px] text-slate-300 cursor-pointer"
                      >
                        {copiedCb ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        disabled={connectingWithings || secretsConfigured === false}
                        onClick={handleConnectWithings}
                        className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <ExternalLink className="w-3 h-3" /> Connect Withings
                      </button>
                      <button
                        disabled={syncingWithings || !profileConnected}
                        onClick={handleSyncWithings}
                        className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingWithings ? 'animate-spin' : ''}`} /> Sync Withings
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
