import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  RefreshCw,
  Send,
  Dumbbell,
  Utensils,
  TrendingUp,
  ShieldAlert,
  Lock,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_URL } from '../lib/supabase';
import type { Benchmark } from '../types/bionic';
import type { AnonymizedCoachSummary } from '../lib/physiologyEngine';

export interface BionicInsightRow {
  id: string;
  insight_date: string;
  preset_id: string;
  model: string;
  headline: string;
  readiness_verdict: string;
  todays_focus: string;
  training_guidance: string;
  nutrition_target: string;
  weekly_course_correction: string;
  clinical_watch: string | null;
  updated_at: string;
}

interface ChatTurn {
  role: 'user' | 'coach';
  text: string;
}

interface BionicCoachCardProps {
  session: Session | null;
  isLiveVault: boolean;
  benchmark: Benchmark;
  coachSummary: AnonymizedCoachSummary;
  onOpenVault: () => void;
}

const STARTER_QUESTIONS = [
  "Explain today's scale weight vs. 7d trend",
  'Dinner out tonight — how do I adjust macros?',
  'What single change speeds up my ETA most?',
];

export const BionicCoachCard: React.FC<BionicCoachCardProps> = ({
  session,
  isLiveVault,
  benchmark,
  coachSummary,
  onOpenVault,
}) => {
  const [insight, setInsight] = useState<BionicInsightRow | null>(null);
  const [loadingCached, setLoadingCached] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [coachConfigured, setCoachConfigured] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);

  // Check if GEMINI_API_KEY is configured on the Edge Function
  useEffect(() => {
    fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`)
      .then((r) => r.json())
      .then((d) => setCoachConfigured(Boolean(d?.configured)))
      .catch(() => setCoachConfigured(null));
  }, []);

  // Load most recent cached insight for (user, preset) immediately
  const loadCachedInsight = useCallback(async () => {
    if (!session?.user || !isLiveVault) {
      setInsight(null);
      return;
    }
    setLoadingCached(true);
    try {
      const { data } = await supabase
        .from('bionic_insights')
        .select('*')
        .eq('user_id', session.user.id)
        .eq('preset_id', benchmark.id)
        .order('insight_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      setInsight((data as BionicInsightRow | null) ?? null);
    } finally {
      setLoadingCached(false);
    }
  }, [session?.user, isLiveVault, benchmark.id]);

  useEffect(() => {
    loadCachedInsight();
  }, [loadCachedInsight]);

  const handleGenerateBrief = async () => {
    if (!session?.access_token) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const todayLocal = new Date();
      const insightDate = [
        todayLocal.getFullYear(),
        String(todayLocal.getMonth() + 1).padStart(2, '0'),
        String(todayLocal.getDate()).padStart(2, '0'),
      ].join('-');

      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'brief',
          insightDate,
          presetLabel: benchmark.label,
          summary: coachSummary,
        }),
      });

      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        if (json?.configured === false) {
          setCoachConfigured(false);
        }
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }

      setCoachConfigured(true);
      setInsight(json.insight as BionicInsightRow);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setGenerating(false);
    }
  };

  const handleAsk = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || !session?.access_token || asking) return;

    setAsking(true);
    setErrorMsg(null);
    setAskOpen(true);
    setQuestion('');
    const nextHistory: ChatTurn[] = [...chatHistory, { role: 'user', text: q }];
    setChatHistory(nextHistory);

    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'ask',
          question: q,
          presetLabel: benchmark.label,
          summary: coachSummary,
          history: chatHistory.slice(-6),
        }),
      });

      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        if (json?.configured === false) {
          setCoachConfigured(false);
        }
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }

      setCoachConfigured(true);
      setChatHistory([...nextHistory, { role: 'coach', text: String(json.answer ?? '') }]);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setAsking(false);
    }
  };

  // Public demo visitors see a clean locked preview
  if (!session || !isLiveVault) {
    return (
      <div className="bionic-card rounded-2xl p-4 sm:p-5 border border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
              AI Bionic Coach
              <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                PRIVATE VAULT
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Sign into your Private Cloud Vault to generate personalized daily briefs &amp; ask coaching questions grounded in your anonymized telemetry.
            </p>
          </div>
        </div>
        <button
          onClick={onOpenVault}
          className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-center"
        >
          <Lock className="w-3.5 h-3.5" /> Unlock Vault
        </button>
      </div>
    );
  }

  return (
    <div className="bionic-card rounded-2xl p-4 sm:p-5 border border-cyan-500/30 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 to-emerald-400/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-display font-bold text-white">AI Bionic Coach</h3>
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                ZERO-PII TELEMETRY
              </span>
              {insight && (
                <span className="text-[10px] font-mono-num text-slate-400">
                  {insight.insight_date}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {insight ? insight.headline : `Personalized daily & weekly coaching toward ${benchmark.shortName}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            onClick={() => setAskOpen((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
            Ask
            {askOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <button
            disabled={generating || coachConfigured === false}
            onClick={handleGenerateBrief}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Analyzing…' : insight ? 'Refresh Brief' : 'Generate Brief'}
          </button>
        </div>
      </div>

      {/* Missing API Key Setup Notice */}
      {coachConfigured === false && (
        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-amber-100">Waiting for GEMINI_API_KEY in Supabase Secrets</div>
            <div className="text-amber-200/80 mt-0.5">
              The <code className="text-amber-100">bionic-coach</code> Edge Function is live. Add your Gemini API key as secret <code className="text-amber-100">GEMINI_API_KEY</code> in Supabase, then tap <strong>Generate Brief</strong>.
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-950/45 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Brief Content */}
      {loadingCached && !insight ? (
        <div className="text-xs text-slate-400 py-2">Loading latest coaching brief…</div>
      ) : insight ? (
        <div className="space-y-3">
          {/* Today's #1 Focus + Readiness Verdict */}
          <div className="p-3.5 rounded-xl bg-cyan-950/35 border border-cyan-400/30 space-y-1.5">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-300 font-bold">
              Today&apos;s #1 Focus
            </div>
            <div className="text-xs sm:text-sm font-semibold text-white leading-snug">
              {insight.todays_focus}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{insight.readiness_verdict}</p>
          </div>

          {/* 3 Pillars Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Dumbbell className="w-3 h-3" /> Training Today
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{insight.training_guidance}</p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Utensils className="w-3 h-3" /> Nutrition &amp; NEAT
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{insight.nutrition_target}</p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3" /> Course-Correction
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {insight.weekly_course_correction}
              </p>
            </div>
          </div>

          {insight.clinical_watch && (
            <div className="p-3 rounded-xl bg-purple-950/35 border border-purple-400/30 text-xs text-purple-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
              <span>{insight.clinical_watch}</span>
            </div>
          )}
        </div>
      ) : (
        coachConfigured !== false && (
          <div className="text-xs text-slate-400 py-1">
            Tap <strong className="text-cyan-300">Generate Brief</strong> to synthesize your 7-day EMA trends, HRV/sleep readiness, Hilo BP, and {benchmark.shortName} ETA into today&apos;s plan.
          </div>
        )
      )}

      {/* Interactive Ask Coach Panel */}
      {askOpen && (
        <div className="pt-3 border-t border-slate-800/80 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {STARTER_QUESTIONS.map((q) => (
              <button
                key={q}
                disabled={asking || coachConfigured === false}
                onClick={() => handleAsk(q)}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] text-slate-300 hover:text-cyan-200 transition cursor-pointer disabled:opacity-45"
              >
                {q}
              </button>
            ))}
          </div>

          {chatHistory.length > 0 && (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {chatHistory.map((turn, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-line ${
                    turn.role === 'user'
                      ? 'bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 ml-6'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200 mr-4'
                  }`}
                >
                  {turn.text}
                </div>
              ))}
              {asking && (
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-cyan-300 mr-4">
                  Thinking…
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={asking || coachConfigured === false}
              placeholder="Ask Bionic Coach about today's training, weight, or meals…"
              className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!question.trim() || asking || coachConfigured === false}
              className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition cursor-pointer disabled:opacity-40"
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
