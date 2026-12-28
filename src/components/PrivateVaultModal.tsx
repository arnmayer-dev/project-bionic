import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_URL, WITHINGS_CALLBACK_URL } from '../lib/supabase';

interface PrivateVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: Session | null;
  withingsBanner?: string | null;
  onVaultSynced: () => Promise<void>;
}

export const PrivateVaultModal: React.FC<PrivateVaultModalProps> = ({
  isOpen,
  onClose,
  session,
  withingsBanner,
  onVaultSynced,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [heightM, setHeightM] = useState('1.84');
  const [dob, setDob] = useState('1980-01-01');

  const [authLoading, setAuthLoading] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const [secretsConfigured, setSecretsConfigured] = useState<boolean | null>(null);
  const [profileConnected, setProfileConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [copiedCb, setCopiedCb] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    // Check if Withings Client ID & Secret are configured in Supabase Edge Function Secrets
    fetch(`${SUPABASE_URL}/functions/v1/withings-connect`)
      .then((r) => r.json())
      .then((d) => setSecretsConfigured(Boolean(d?.configured)))
      .catch(() => setSecretsConfigured(null));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !session?.user) return;
    supabase
      .from('bionic_profiles')
      .select('display_name, height_m, dob, withings_connected, last_synced_at')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDisplayName(data.display_name || '');
          setHeightM(String(data.height_m ?? 1.84));
          setDob(String(data.dob ?? '1980-01-01'));
          setProfileConnected(Boolean(data.withings_connected));
          setLastSyncedAt(data.last_synced_at ?? null);
        }
      });
  }, [isOpen, session, withingsBanner]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMsg(null);
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.session?.user) {
          await supabase.from('bionic_profiles').upsert(
            {
              user_id: data.session.user.id,
              display_name: displayName.trim() || email.split('@')[0],
              height_m: parseFloat(heightM) || 1.84,
              dob: dob || '1980-01-01',
            },
            { onConflict: 'user_id' }
          );
          setAuthMsg({ type: 'ok', text: 'Private Vault created and unlocked!' });
        } else {
          setAuthMsg({
            type: 'ok',
            text: 'Account created! Check your email to confirm your address, then sign in.',
          });
        }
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
    setSyncResult('Profile settings saved.');
    await onVaultSynced();
  };

  const handleConnectWithings = async () => {
    if (!session?.access_token) return;
    setConnecting(true);
    setSyncResult(null);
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
        setSyncResult(
          json?.message || json?.error || 'Could not start Withings OAuth flow.'
        );
        return;
      }
      window.location.href = json.authorizeUrl;
    } catch (err: any) {
      setSyncResult(String(err?.message ?? err));
    } finally {
      setConnecting(false);
    }
  };

  const handleSyncNow = async () => {
    if (!session?.access_token) return;
    setSyncing(true);
    setSyncResult(null);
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
        setSyncResult(json?.error || 'Sync failed — reconnect Withings if token expired.');
        return;
      }
      const c = json.counts;
      setLastSyncedAt(json.syncedAt);
      setProfileConnected(true);
      setSyncResult(
        `Synced live from Withings API: ${c.measurements} measurements, ${c.sleep} sleep nights, ${c.activities} step days, ${c.workouts} workouts!`
      );
      await onVaultSynced();
    } catch (err: any) {
      setSyncResult(String(err?.message ?? err));
    } finally {
      setSyncing(false);
    }
  };

  const copyCallback = () => {
    navigator.clipboard.writeText(WITHINGS_CALLBACK_URL);
    setCopiedCb(true);
    setTimeout(() => setCopiedCb(false), 2000);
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
              RLS-protected Supabase Postgres · Live Withings OAuth2 API sync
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
            /* AUTH VIEW */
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
                  Create Private Account
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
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
                  <label className="text-[11px] text-slate-400 block mb-1">Password (min 6 chars)</label>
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

                {authMode === 'signup' && (
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Display Name</label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your Name"
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Height (m)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={heightM}
                        onChange={(e) => setHeightM(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">DOB</label>
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white"
                      />
                    </div>
                  </div>
                )}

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

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Public visitors only see sham demo clients. Signing in unlocks your encrypted Supabase tables protected by strict owner-only Row-Level Security (`auth.uid() = user_id`).
              </p>
            </div>
          ) : (
            /* SIGNED-IN VAULT & WITHINGS API VIEW */
            <div className="space-y-5">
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

              {/* Withings Live API Integration Card */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/30 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-cyan-400" />
                    Withings OAuth2 Live API
                  </h3>
                  <span
                    className={`text-[10px] font-mono-num px-2 py-0.5 rounded-md border ${
                      profileConnected
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {profileConnected ? 'CONNECTED' : 'NOT LINKED YET'}
                  </span>
                </div>

                {secretsConfigured === false && (
                  <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200 space-y-2">
                    <div className="font-semibold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" /> One-Time Withings Developer Keys Needed
                    </div>
                    <p className="text-[11px] text-amber-100/80 leading-relaxed">
                      Add <code className="text-cyan-300">WITHINGS_CLIENT_ID</code> and{' '}
                      <code className="text-cyan-300">WITHINGS_CLIENT_SECRET</code> in your Supabase Edge Function secrets after registering a free app at{' '}
                      <a
                        href="https://developer.withings.com/"
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-cyan-300 inline-flex items-center gap-0.5"
                      >
                        developer.withings.com <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                      .
                    </p>
                  </div>
                )}

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                    Withings OAuth2 Callback URL (paste into Withings Developer Portal)
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono-num text-cyan-300 truncate">
                      {WITHINGS_CALLBACK_URL}
                    </code>
                    <button
                      onClick={copyCallback}
                      className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedCb ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCb ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    disabled={connecting || secretsConfigured === false}
                    onClick={handleConnectWithings}
                    className="py-2.5 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {connecting
                      ? 'Redirecting...'
                      : profileConnected
                        ? 'Reconnect Withings'
                        : 'Connect Withings Account'}
                  </button>

                  <button
                    disabled={syncing || !profileConnected}
                    onClick={handleSyncNow}
                    className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Pulling Live API...' : 'Sync Live Data Now'}
                  </button>
                </div>

                {lastSyncedAt && (
                  <div className="text-[11px] font-mono-num text-slate-400">
                    Last live API sync: {new Date(lastSyncedAt).toLocaleString()}
                  </div>
                )}

                {syncResult && (
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
                    {syncResult}
                  </div>
                )}
              </div>

              {/* Profile Calibration */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="text-xs font-display font-bold text-slate-200">
                  Vault Profile Settings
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
                <button
                  onClick={handleSaveProfile}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-semibold cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
