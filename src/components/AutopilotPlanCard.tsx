import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sparkles,
  RefreshCw,
  Check,
  CheckCircle2,
  Circle,
  ShoppingCart,
  SlidersHorizontal,
  Dumbbell,
  Utensils,
  Camera,
  Send,
  Copy,
  Trash2,
  ArrowLeftRight,
  Clock,
  Moon,
  Footprints,
  Lock,
  AlertCircle,
  Plus,
  X,
  Star,
  ScanBarcode,
  Calendar,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_URL } from '../lib/supabase';
import type { Benchmark } from '../types/bionic';
import type { AnonymizedCoachSummary } from '../lib/physiologyEngine';

export interface CoachPreferences {
  supermarket: string;
  mealRhythm: string;
  cookingEffort: string;
  likedFoods: string;
  neverEat: string;
  equipment: string;
  trainingWindow: string;
  wakeTime: string;
}

const DEFAULT_PREFS: CoachPreferences = {
  supermarket: 'Australia — Woolworths (Woolies)',
  mealRhythm: '3 meals + 1 protein snack',
  cookingEffort: 'Simple & fast (10–15 min max)',
  likedFoods:
    'Steak, chicken breast, eggs, Atlantic salmon, high-protein Greek yoghurt, berries, rolled oats, whey protein, coffee, salad greens',
  neverEat: '',
  equipment: 'Full gym (barbells, dumbbells, cables, indoor bike)',
  trainingWindow: 'Late afternoon (17:00–18:30, finish before 19:00)',
  wakeTime: '06:30',
};

interface PlanMeal {
  id: string;
  slot: string;
  time: string;
  title: string;
  woolies_items: string[];
  prep_minutes: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  instructions: string;
  eaten?: boolean;
}

interface PlanWorkout {
  time_window?: string;
  title?: string;
  duration_min?: number;
  why?: string;
  steps_plan?: string;
  exercises?: string[];
}

interface ShoppingItem {
  id: string;
  aisle: string;
  item: string;
  quantity: string;
  checked?: boolean;
}

interface DailyPlanRow {
  id: string;
  plan_date: string;
  preset_id: string;
  model: string;
  summary_line: string;
  target_kcal: number;
  target_protein_g: number;
  target_steps: number;
  bedtime_target: string;
  meals: PlanMeal[];
  workout: PlanWorkout;
  shopping_list: ShoppingItem[];
  shopping_days: number;
}

interface NutritionLogRow {
  id: string;
  log_date: string;
  meal_slot: string;
  source: string;
  title: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
  plan_meal_id: string | null;
  is_staple?: boolean;
}

interface StapleItem {
  id: string;
  title: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

interface BarcodeProduct {
  source: 'open_food_facts' | 'nutrition_label';
  barcode: string | null;
  title: string;
  servingGrams: number;
  servingLabel: string;
  per100g: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
}

interface CalendarPreview {
  connected: boolean;
  timezone: string;
  todayDate: string;
  tomorrowDate: string;
  todayBusyBlocks: Array<{ start: string; end: string; label: string; category: string }>;
  openWorkoutSlots: Array<{ start: string; end: string; minutes: number }>;
  eveningDiningAlert: string | null;
  tomorrowFirstEvent: { start: string; label: string } | null;
  recommendedBedtimeFromCalendar: string | null;
}

interface FoodEstimate {
  title: string;
  items: Array<{ name: string; portion: string; calories: number; protein_g: number }>;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  coaching_tip: string;
}

interface AutopilotPlanCardProps {
  session: Session | null;
  isLiveVault: boolean;
  benchmark: Benchmark;
  coachSummary: AnonymizedCoachSummary;
  onOpenVault: () => void;
  onNutritionChanged?: () => void;
}

function getLocalTodayYmd(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

async function resizeImageToBase64(file: File, maxDim = 900): Promise<{ base64: string; mimeType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base64 = dataUrl.split(',')[1] ?? '';
  return { base64, mimeType: 'image/jpeg' };
}

export const AutopilotPlanCard: React.FC<AutopilotPlanCardProps> = ({
  session,
  isLiveVault,
  benchmark,
  coachSummary,
  onOpenVault,
  onNutritionChanged,
}) => {
  const [subTab, setSubTab] = useState<'today' | 'shop' | 'calendar' | 'prefs'>('today');
  const [plan, setPlan] = useState<DailyPlanRow | null>(null);
  const [logs, setLogs] = useState<NutritionLogRow[]>([]);
  const [staples, setStaples] = useState<StapleItem[]>([]);
  const [prefs, setPrefs] = useState<CoachPreferences>(DEFAULT_PREFS);
  const [shoppingDays, setShoppingDays] = useState<3 | 7>(3);

  // Google / Apple / Outlook Calendar ICS Autopilot state
  const [calIcsUrl, setCalIcsUrl] = useState('');
  const [calTimezone, setCalTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Australia/Sydney'
  );
  const [calShareTitles, setCalShareTitles] = useState(false);
  const [calConnected, setCalConnected] = useState(false);
  const [calPreview, setCalPreview] = useState<CalendarPreview | null>(null);
  const [calSaving, setCalSaving] = useState(false);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [swappingMealId, setSwappingMealId] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [copiedList, setCopiedList] = useState(false);
  const [copiedErr, setCopiedErr] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Off-plan meal scanner (Photo/Text OR Woolies Barcode)
  const [offPlanOpen, setOffPlanOpen] = useState(false);
  const [offPlanMode, setOffPlanMode] = useState<'photo' | 'barcode'>('photo');
  const [foodText, setFoodText] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoPayload, setPhotoPayload] = useState<{ base64: string; mimeType: string } | null>(null);
  const [estimatingFood, setEstimatingFood] = useState(false);
  const [foodEstimate, setFoodEstimate] = useState<FoodEstimate | null>(null);
  const [portionMult, setPortionMult] = useState<number>(1);
  const [saveAsStaple, setSaveAsStaple] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Barcode scanner state (Open Food Facts + label fallback)
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState<BarcodeProduct | null>(null);
  const [barcodeGrams, setBarcodeGrams] = useState<number>(100);
  const barcodeFileRef = useRef<HTMLInputElement | null>(null);

  // Plain-English Ask Coach
  const [askText, setAskText] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'coach'; text: string }>>([]);

  const todayYmd = getLocalTodayYmd();

  const loadData = useCallback(async () => {
    if (!session?.user || !isLiveVault) {
      setPlan(null);
      setLogs([]);
      return;
    }
    setLoading(true);
    try {
      const [profRes, planRes, logsRes, staplesRes, calRes] = await Promise.all([
        supabase
          .from('bionic_profiles')
          .select('coach_preferences')
          .eq('user_id', session.user.id)
          .maybeSingle(),
        supabase
          .from('bionic_daily_plans')
          .select('*')
          .eq('user_id', session.user.id)
          .eq('preset_id', benchmark.id)
          .order('plan_date', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('bionic_nutrition_logs')
          .select('*')
          .eq('user_id', session.user.id)
          .eq('log_date', todayYmd)
          .order('logged_at', { ascending: true }),
        supabase
          .from('bionic_nutrition_logs')
          .select('id, title, calories, protein_g, carbs_g, fat_g, fiber_g')
          .eq('user_id', session.user.id)
          .eq('is_staple', true)
          .order('logged_at', { ascending: false })
          .limit(30),
        supabase
          .from('bionic_calendar_links')
          .select('ics_url, timezone, share_event_titles')
          .eq('user_id', session.user.id)
          .maybeSingle(),
      ]);

      if (calRes.data?.ics_url) {
        setCalIcsUrl(String(calRes.data.ics_url));
        setCalTimezone(String(calRes.data.timezone || 'Australia/Sydney'));
        setCalShareTitles(Boolean(calRes.data.share_event_titles));
        setCalConnected(true);
      } else {
        setCalConnected(false);
      }

      if (profRes.data?.coach_preferences && typeof profRes.data.coach_preferences === 'object') {
        setPrefs({ ...DEFAULT_PREFS, ...(profRes.data.coach_preferences as Partial<CoachPreferences>) });
      }
      if (planRes.data) {
        const p = planRes.data as DailyPlanRow;
        setPlan(p);
        setShoppingDays(p.shopping_days === 7 ? 7 : 3);
      } else {
        setPlan(null);
      }
      setLogs((logsRes.data as NutritionLogRow[]) ?? []);

      // Deduplicate 1-tap staples by title (most recent macros win)
      const uniqueStaples = new Map<string, StapleItem>();
      for (const s of (staplesRes.data as StapleItem[]) ?? []) {
        const key = s.title.trim().toLowerCase();
        if (!uniqueStaples.has(key)) {
          uniqueStaples.set(key, {
            id: s.id,
            title: s.title,
            calories: Number(s.calories || 0),
            protein_g: Number(s.protein_g || 0),
            carbs_g: Number(s.carbs_g || 0),
            fat_g: Number(s.fat_g || 0),
            fiber_g: Number(s.fiber_g || 0),
          });
        }
      }
      setStaples(Array.from(uniqueStaples.values()).slice(0, 12));
    } finally {
      setLoading(false);
    }
  }, [session?.user, isLiveVault, benchmark.id, todayYmd]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live daily nutrition totals from today's logs
  const eatenKcal = logs.reduce((s, r) => s + Number(r.calories || 0), 0);
  const eatenProtein = Math.round(logs.reduce((s, r) => s + Number(r.protein_g || 0), 0));
  const targetKcal = plan?.target_kcal ?? coachSummary.trajectory.recommendedIntakeKcal;
  const targetProtein = plan?.target_protein_g ?? coachSummary.trajectory.recommendedProteinG;
  const remKcal = Math.max(0, targetKcal - eatenKcal);
  const remProtein = Math.max(0, targetProtein - eatenProtein);

  const eatenMealIds = new Set(logs.map((l) => l.plan_meal_id).filter(Boolean));
  const offPlanLogs = logs.filter((l) => !l.plan_meal_id);

  const handleGeneratePlan = async (daysOverride?: 3 | 7, prefsOverride?: CoachPreferences) => {
    if (!session?.access_token) return;
    setGenerating(true);
    setErrorMsg(null);
    const days = daysOverride ?? shoppingDays;
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'day_plan',
          planDate: todayYmd,
          presetLabel: benchmark.label,
          summary: coachSummary,
          preferences: prefsOverride ?? prefs,
          shoppingDays: days,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      setPlan(json.plan as DailyPlanRow);
      if (json.calendar) {
        setCalPreview(json.calendar as CalendarPreview);
        setCalConnected(true);
      }
      setShoppingDays(days);
      setSubTab('today');
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleMealEaten = async (meal: PlanMeal) => {
    if (!session?.user) return;
    setErrorMsg(null);
    const existing = logs.find((l) => l.plan_meal_id === meal.id);

    if (existing) {
      setLogs((prev) => prev.filter((l) => l.id !== existing.id));
      await supabase.from('bionic_nutrition_logs').delete().eq('id', existing.id);
      onNutritionChanged?.();
    } else {
      const insertRow = {
        user_id: session.user.id,
        log_date: todayYmd,
        meal_slot: meal.slot.toLowerCase(),
        source: 'plan',
        title: meal.title,
        items: meal.woolies_items,
        calories: meal.calories,
        protein_g: meal.protein_g,
        carbs_g: meal.carbs_g,
        fat_g: meal.fat_g,
        plan_meal_id: meal.id,
      };
      const { data, error } = await supabase
        .from('bionic_nutrition_logs')
        .insert(insertRow)
        .select('*')
        .single();
      if (!error && data) {
        setLogs((prev) => [...prev, data as NutritionLogRow]);
        onNutritionChanged?.();
      }
    }
  };

  const handleSwapMeal = async (meal: PlanMeal) => {
    if (!session?.access_token || !plan || swappingMealId) return;
    setSwappingMealId(meal.id);
    setErrorMsg(null);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'swap_meal',
          currentMeal: meal,
          preferences: prefs,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      const nextMeal = json.meal as PlanMeal;
      const updatedMeals = plan.meals.map((m) => (m.id === meal.id ? nextMeal : m));
      setPlan({ ...plan, meals: updatedMeals });
      await supabase
        .from('bionic_daily_plans')
        .update({ meals: updatedMeals, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setSwappingMealId(null);
    }
  };

  const handleToggleShoppingItem = async (itemId: string) => {
    if (!plan) return;
    const updated = plan.shopping_list.map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it
    );
    setPlan({ ...plan, shopping_list: updated });
    await supabase
      .from('bionic_daily_plans')
      .update({ shopping_list: updated, updated_at: new Date().toISOString() })
      .eq('id', plan.id);
  };

  const handleCopyShoppingList = () => {
    if (!plan) return;
    const grouped = new Map<string, ShoppingItem[]>();
    for (const item of plan.shopping_list) {
      const arr = grouped.get(item.aisle) ?? [];
      arr.push(item);
      grouped.set(item.aisle, arr);
    }
    const lines: string[] = [`Woolworths Shopping List (${plan.shopping_days} days — ${benchmark.shortName})`];
    for (const [aisle, items] of grouped.entries()) {
      lines.push(`\n${aisle}:`);
      for (const it of items) {
        lines.push(`${it.checked ? '[x]' : '[ ]'} ${it.item} — ${it.quantity}`);
      }
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedList(true);
    setTimeout(() => setCopiedList(false), 2000);
  };

  const handleSaveAndTestCalendar = async (rebuildAfter = false) => {
    if (!session?.user || !session.access_token) return;
    const trimmed = calIcsUrl.trim();
    if (!trimmed) return;
    setCalSaving(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'calendar_preview',
          planDate: todayYmd,
          icsUrl: trimmed,
          timezone: calTimezone,
          shareEventTitles: calShareTitles,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok || !json.calendar) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      await supabase.from('bionic_calendar_links').upsert(
        {
          user_id: session.user.id,
          provider: trimmed.includes('google.com')
            ? 'google_ics'
            : trimmed.includes('icloud.com')
              ? 'apple_ics'
              : 'outlook_ics',
          ics_url: trimmed,
          timezone: calTimezone,
          share_event_titles: calShareTitles,
          last_fetched_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      setCalConnected(true);
      setCalPreview(json.calendar as CalendarPreview);
      if (rebuildAfter) {
        await handleGeneratePlan();
      }
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setCalSaving(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    if (!session?.user) return;
    await supabase.from('bionic_calendar_links').delete().eq('user_id', session.user.id);
    setCalIcsUrl('');
    setCalConnected(false);
    setCalPreview(null);
  };

  const handleSavePrefs = async (regenerateAfter: boolean) => {
    if (!session?.user) return;
    setSavingPrefs(true);
    setErrorMsg(null);
    try {
      await supabase
        .from('bionic_profiles')
        .update({ coach_preferences: prefs, updated_at: new Date().toISOString() })
        .eq('user_id', session.user.id);
      if (regenerateAfter) {
        await handleGeneratePlan(shoppingDays, prefs);
      } else {
        setSubTab('today');
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToBase64(file);
      setPhotoPayload(resized);
      setPhotoPreview(`data:${resized.mimeType};base64,${resized.base64}`);
      setFoodEstimate(null);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    }
  };

  const handleEstimateFood = async () => {
    if (!session?.access_token || (!foodText.trim() && !photoPayload)) return;
    setEstimatingFood(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'estimate_food',
          text: foodText.trim(),
          imageBase64: photoPayload?.base64,
          imageMimeType: photoPayload?.mimeType,
          preferences: prefs,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      setFoodEstimate(json.estimate as FoodEstimate);
      setPortionMult(1);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setEstimatingFood(false);
    }
  };

  const handleConfirmLogFood = async () => {
    if (!session?.user || !foodEstimate) return;
    const title = portionMult === 1 ? foodEstimate.title : `${foodEstimate.title} (${portionMult}×)`;
    const insertRow = {
      user_id: session.user.id,
      log_date: todayYmd,
      meal_slot: 'offplan',
      source: photoPayload ? 'photo' : 'text',
      title,
      items: foodEstimate.items,
      calories: Math.round(foodEstimate.calories * portionMult),
      protein_g: Number((foodEstimate.protein_g * portionMult).toFixed(1)),
      carbs_g: Number((foodEstimate.carbs_g * portionMult).toFixed(1)),
      fat_g: Number((foodEstimate.fat_g * portionMult).toFixed(1)),
      fiber_g: Number((foodEstimate.fiber_g * portionMult).toFixed(1)),
      is_staple: saveAsStaple,
    };
    const { data } = await supabase
      .from('bionic_nutrition_logs')
      .insert(insertRow)
      .select('*')
      .single();
    if (data) {
      const row = data as NutritionLogRow;
      setLogs((prev) => [...prev, row]);
      if (saveAsStaple) {
        setStaples((prev) => [
          {
            id: row.id,
            title: row.title,
            calories: row.calories,
            protein_g: row.protein_g,
            carbs_g: row.carbs_g,
            fat_g: row.fat_g,
            fiber_g: row.fiber_g ?? 0,
          },
          ...prev.filter((s) => s.title.toLowerCase() !== row.title.toLowerCase()),
        ]);
      }
      onNutritionChanged?.();
    }
    setFoodText('');
    setPhotoPreview(null);
    setPhotoPayload(null);
    setFoodEstimate(null);
    setSaveAsStaple(false);
    setOffPlanOpen(false);
  };

  const handleBarcodeLookup = async (opts: { barcode?: string; image?: { base64: string; mimeType: string } }) => {
    if (!session?.access_token) return;
    setBarcodeLoading(true);
    setErrorMsg(null);
    setBarcodeProduct(null);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/bionic-coach`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode: 'barcode_lookup',
          barcode: opts.barcode,
          imageBase64: opts.image?.base64,
          imageMimeType: opts.image?.mimeType,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok || !json.product) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      const prod = json.product as BarcodeProduct;
      setBarcodeProduct(prod);
      setBarcodeGrams(prod.servingGrams || 100);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setBarcodeLoading(false);
    }
  };

  const handleBarcodePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const resized = await resizeImageToBase64(file, 1100);
      await handleBarcodeLookup({ image: resized });
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    }
  };

  const handleConfirmBarcodeLog = async () => {
    if (!session?.user || !barcodeProduct) return;
    const scale = Math.max(1, barcodeGrams) / 100;
    const title = `${barcodeProduct.title} (${barcodeGrams}g)`;
    const insertRow = {
      user_id: session.user.id,
      log_date: todayYmd,
      meal_slot: 'offplan',
      source: 'barcode',
      title,
      items: [{ name: barcodeProduct.title, portion: `${barcodeGrams}g`, barcode: barcodeProduct.barcode }],
      calories: Math.round(barcodeProduct.per100g.calories * scale),
      protein_g: Number((barcodeProduct.per100g.protein_g * scale).toFixed(1)),
      carbs_g: Number((barcodeProduct.per100g.carbs_g * scale).toFixed(1)),
      fat_g: Number((barcodeProduct.per100g.fat_g * scale).toFixed(1)),
      fiber_g: Number((barcodeProduct.per100g.fiber_g * scale).toFixed(1)),
      is_staple: saveAsStaple,
    };
    const { data } = await supabase
      .from('bionic_nutrition_logs')
      .insert(insertRow)
      .select('*')
      .single();
    if (data) {
      const row = data as NutritionLogRow;
      setLogs((prev) => [...prev, row]);
      if (saveAsStaple) {
        setStaples((prev) => [
          {
            id: row.id,
            title: row.title,
            calories: row.calories,
            protein_g: row.protein_g,
            carbs_g: row.carbs_g,
            fat_g: row.fat_g,
            fiber_g: row.fiber_g ?? 0,
          },
          ...prev.filter((s) => s.title.toLowerCase() !== row.title.toLowerCase()),
        ]);
      }
      onNutritionChanged?.();
    }
    setBarcodeProduct(null);
    setBarcodeInput('');
    setSaveAsStaple(false);
    setOffPlanOpen(false);
  };

  const handleQuickLogStaple = async (staple: StapleItem) => {
    if (!session?.user) return;
    const insertRow = {
      user_id: session.user.id,
      log_date: todayYmd,
      meal_slot: 'offplan',
      source: 'staple',
      title: staple.title,
      items: [],
      calories: staple.calories,
      protein_g: staple.protein_g,
      carbs_g: staple.carbs_g,
      fat_g: staple.fat_g,
      fiber_g: staple.fiber_g,
      is_staple: true,
    };
    const { data } = await supabase
      .from('bionic_nutrition_logs')
      .insert(insertRow)
      .select('*')
      .single();
    if (data) {
      setLogs((prev) => [...prev, data as NutritionLogRow]);
      onNutritionChanged?.();
    }
  };

  const handleToggleStapleOnLog = async (log: NutritionLogRow) => {
    const nextVal = !log.is_staple;
    setLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, is_staple: nextVal } : l)));
    await supabase.from('bionic_nutrition_logs').update({ is_staple: nextVal }).eq('id', log.id);
    if (nextVal) {
      setStaples((prev) => [
        {
          id: log.id,
          title: log.title,
          calories: log.calories,
          protein_g: log.protein_g,
          carbs_g: log.carbs_g,
          fat_g: log.fat_g,
          fiber_g: log.fiber_g ?? 0,
        },
        ...prev.filter((s) => s.title.toLowerCase() !== log.title.toLowerCase()),
      ]);
    } else {
      setStaples((prev) => prev.filter((s) => s.title.toLowerCase() !== log.title.toLowerCase()));
    }
  };

  const handleRemoveStaple = async (staple: StapleItem) => {
    if (!session?.user) return;
    setStaples((prev) => prev.filter((s) => s.title.toLowerCase() !== staple.title.toLowerCase()));
    setLogs((prev) =>
      prev.map((l) => (l.title.toLowerCase() === staple.title.toLowerCase() ? { ...l, is_staple: false } : l))
    );
    await supabase
      .from('bionic_nutrition_logs')
      .update({ is_staple: false })
      .eq('user_id', session.user.id)
      .eq('title', staple.title);
  };

  const handleDeleteLog = async (id: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== id));
    await supabase.from('bionic_nutrition_logs').delete().eq('id', id);
    onNutritionChanged?.();
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = askText.trim();
    if (!q || !session?.access_token || asking) return;
    setAsking(true);
    setErrorMsg(null);
    setAskText('');
    const nextHist = [...chatHistory, { role: 'user' as const, text: q }];
    setChatHistory(nextHist);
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
          preferences: prefs,
          todayNutrition: {
            targetKcal,
            targetProtein,
            eatenKcal,
            eatenProtein,
            remainingKcal: remKcal,
            remainingProtein: remProtein,
            loggedMeals: logs.map((l) => `${l.title} (${l.calories} kcal, ${l.protein_g}g P)`),
          },
          history: chatHistory.slice(-6),
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json?.detail || json?.error || `HTTP ${resp.status}`);
      }
      setChatHistory([...nextHist, { role: 'coach', text: String(json.answer ?? '') }]);
    } catch (err: any) {
      setErrorMsg(String(err?.message ?? err));
    } finally {
      setAsking(false);
    }
  };

  if (!session || !isLiveVault) {
    return (
      <div className="bionic-card rounded-2xl p-4 sm:p-5 border border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-sm font-display font-bold text-white">
              Daily Execution Plan &amp; Woolies Shopping List
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Sign into your Private Cloud Vault to generate concrete daily meals, 1-tap meal check-off, off-plan photo scanning, and aisle-grouped shopping lists toward {benchmark.shortName}.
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

  // Group shopping list by aisle
  const shoppingByAisle = new Map<string, ShoppingItem[]>();
  for (const item of plan?.shopping_list ?? []) {
    const arr = shoppingByAisle.get(item.aisle) ?? [];
    arr.push(item);
    shoppingByAisle.set(item.aisle, arr);
  }

  return (
    <div className="bionic-card rounded-2xl p-4 sm:p-5 border border-cyan-500/30 space-y-4">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 to-emerald-400/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-sm font-display font-bold text-white flex flex-wrap items-center gap-2">
              Today&apos;s Autopilot Plan
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                {benchmark.shortName}
              </span>
              {calConnected && (
                <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                  <Calendar className="w-2.5 h-2.5" /> Cal Synced
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {plan ? plan.summary_line : 'Concrete meals, Woolies shopping list & workout schedule — zero guesswork.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-[11px]">
            <button
              onClick={() => setSubTab('today')}
              className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                subTab === 'today' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setSubTab('shop')}
              className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                subTab === 'shop' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShoppingCart className="w-3 h-3" /> Woolies
            </button>
            <button
              onClick={() => setSubTab('calendar')}
              className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                subTab === 'calendar' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="w-3 h-3" /> Cal
            </button>
            <button
              onClick={() => setSubTab('prefs')}
              className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                subTab === 'prefs' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" /> Prefs
            </button>
          </div>

          <button
            disabled={generating}
            onClick={() => handleGeneratePlan()}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Building…' : plan ? 'New Plan' : 'Build Today'}
          </button>
        </div>
      </div>

      {/* Error banner (selectable + 1-tap Copy) */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-950/45 border border-rose-500/40 text-xs text-rose-200 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 select-text">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span className="break-all">{errorMsg}</span>
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(errorMsg);
              setCopiedErr(true);
              setTimeout(() => setCopiedErr(false), 1800);
            }}
            className="px-2 py-1 rounded-lg bg-rose-900/60 text-[10px] text-rose-100 shrink-0 cursor-pointer"
          >
            {copiedErr ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}

      {/* ==================== TAB 1: TODAY'S PLAN ==================== */}
      {subTab === 'today' && (
        <div className="space-y-4">
          {/* Live Macro Budget Progress Bar */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">Calories Today</span>
                <span className="font-mono-num font-bold text-white">
                  {eatenKcal} <span className="text-slate-500">/ {targetKcal}</span>
                </span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    eatenKcal > targetKcal + 120 ? 'bg-rose-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.round((eatenKcal / Math.max(1, targetKcal)) * 100))}%` }}
                />
              </div>
              <div className="text-[10px] font-mono-num text-slate-400 mt-1">
                {remKcal > 0 ? `${remKcal} kcal left` : 'Daily budget reached'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">Protein Today</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  {eatenProtein}g <span className="text-slate-500">/ {targetProtein}g</span>
                </span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.round((eatenProtein / Math.max(1, targetProtein)) * 100))}%` }}
                />
              </div>
              <div className="text-[10px] font-mono-num text-slate-400 mt-1">
                {remProtein > 0 ? `${remProtein}g protein left` : 'Protein goal hit!'}
              </div>
            </div>
          </div>

          {loading && !plan ? (
            <div className="text-xs text-slate-400 py-2">Loading today&apos;s plan…</div>
          ) : !plan ? (
            <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300 space-y-2.5">
              <div className="font-semibold text-white">Ready to build your day around {prefs.supermarket}</div>
              <p className="text-slate-400 leading-relaxed">
                Check <strong>Prefs</strong> first if there are foods you never eat, or tap{' '}
                <strong className="text-cyan-300">Build Today</strong> to generate exact meals, a Woolies shopping list, and today&apos;s workout hitting{' '}
                <span className="font-mono-num text-white">{targetKcal} kcal / {targetProtein}g protein</span>.
              </p>
            </div>
          ) : (
            <>
              {/* Meals List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-amber-300" /> Today&apos;s Meals ({prefs.supermarket.split('—')[1]?.trim() || 'Woolies'})
                  </div>
                  <button
                    onClick={() => setOffPlanOpen((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/35 text-[11px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Off-Plan Meal
                  </button>
                </div>

                {/* 1-Tap Favorite Staples Bar */}
                {staples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono-num uppercase tracking-wider text-amber-300/90 flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-300 text-amber-300" /> 1-Tap Staples
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {staples.map((st) => (
                        <div
                          key={st.id}
                          className="inline-flex items-center rounded-lg bg-slate-900 border border-amber-500/25 overflow-hidden"
                        >
                          <button
                            onClick={() => handleQuickLogStaple(st)}
                            className="px-2.5 py-1 text-[11px] text-slate-200 hover:bg-amber-500/15 transition cursor-pointer flex items-center gap-1.5"
                            title="Tap to log now"
                          >
                            <Plus className="w-3 h-3 text-amber-300" />
                            <span>{st.title}</span>
                            <span className="font-mono-num text-[10px] text-slate-400">
                              {st.calories}·{Math.round(st.protein_g)}g
                            </span>
                          </button>
                          <button
                            onClick={() => handleRemoveStaple(st)}
                            className="px-1.5 py-1 text-slate-500 hover:text-rose-300 cursor-pointer"
                            aria-label="Remove staple"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Off-Plan Photo / Quick Text / Barcode Scanner Drawer */}
                {offPlanOpen && (
                  <div className="p-3.5 rounded-xl bg-slate-950/90 border border-cyan-400/40 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]">
                        <button
                          onClick={() => setOffPlanMode('photo')}
                          className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 cursor-pointer ${
                            offPlanMode === 'photo' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
                          }`}
                        >
                          <Camera className="w-3 h-3" /> Photo / Text
                        </button>
                        <button
                          onClick={() => setOffPlanMode('barcode')}
                          className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 cursor-pointer ${
                            offPlanMode === 'barcode' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
                          }`}
                        >
                          <ScanBarcode className="w-3 h-3" /> Woolies Barcode
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          setOffPlanOpen(false);
                          setFoodEstimate(null);
                          setBarcodeProduct(null);
                        }}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {offPlanMode === 'photo' ? (
                      <>
                        <div className="flex gap-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoSelected}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-cyan-300 font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" /> Photo
                          </button>
                          <input
                            type="text"
                            value={foodText}
                            onChange={(e) => setFoodText(e.target.value)}
                            placeholder="e.g. Flat white + 2 eggs on sourdough"
                            className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
                          />
                        </div>

                        {photoPreview && (
                          <div className="flex items-center gap-2.5">
                            <img
                              src={photoPreview}
                              alt="Meal preview"
                              className="w-16 h-16 rounded-lg object-cover border border-slate-700"
                            />
                            <button
                              onClick={() => {
                                setPhotoPreview(null);
                                setPhotoPayload(null);
                              }}
                              className="text-[11px] text-rose-300 hover:underline cursor-pointer"
                            >
                              Remove photo
                            </button>
                          </div>
                        )}

                        {!foodEstimate ? (
                          <button
                            disabled={estimatingFood || (!foodText.trim() && !photoPayload)}
                            onClick={handleEstimateFood}
                            className="w-full py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-40"
                          >
                            {estimatingFood ? 'Estimating calories & protein…' : 'Estimate Macros'}
                          </button>
                        ) : (
                          <div className="p-3 rounded-xl bg-slate-900 border border-emerald-500/30 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-white">{foodEstimate.title}</span>
                              <span className="text-xs font-mono-num font-bold text-emerald-300">
                                {Math.round(foodEstimate.calories * portionMult)} kcal ·{' '}
                                {Math.round(foodEstimate.protein_g * portionMult)}g P
                              </span>
                            </div>
                            <ul className="text-[11px] text-slate-400 space-y-0.5">
                              {foodEstimate.items.map((it, i) => (
                                <li key={i}>
                                  • {it.name} ({it.portion}) — {Math.round(it.calories * portionMult)} kcal, {Math.round(it.protein_g * portionMult)}g P
                                </li>
                              ))}
                            </ul>
                            <div className="text-[11px] text-cyan-200">{foodEstimate.coaching_tip}</div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-slate-400 mr-1">Portion:</span>
                                {[0.5, 0.75, 1, 1.25, 1.5].map((m) => (
                                  <button
                                    key={m}
                                    onClick={() => setPortionMult(m)}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-mono-num cursor-pointer ${
                                      portionMult === m
                                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                                        : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    {m}×
                                  </button>
                                ))}
                              </div>
                              <label className="flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={saveAsStaple}
                                  onChange={(e) => setSaveAsStaple(e.target.checked)}
                                  className="accent-amber-400"
                                />
                                Save as 1-tap Staple
                              </label>
                            </div>
                            <button
                              onClick={handleConfirmLogFood}
                              className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                            >
                              Log Meal
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      /* WOOLIES BARCODE / NUTRITION PANEL MODE */
                      <div className="space-y-2.5">
                        <input
                          ref={barcodeFileRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleBarcodePhotoSelected}
                          className="hidden"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={barcodeLoading}
                            onClick={() => barcodeFileRef.current?.click()}
                            className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs text-cyan-200 font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45"
                          >
                            <ScanBarcode className="w-3.5 h-3.5" /> Snap Barcode / Label
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={barcodeInput}
                            onChange={(e) => setBarcodeInput(e.target.value)}
                            placeholder="Or type EAN digits…"
                            className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono-num text-white focus:border-cyan-400 outline-none"
                          />
                          <button
                            type="button"
                            disabled={barcodeLoading || barcodeInput.replace(/\D/g, '').length < 8}
                            onClick={() => handleBarcodeLookup({ barcode: barcodeInput })}
                            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white font-semibold cursor-pointer disabled:opacity-40"
                          >
                            Look Up
                          </button>
                        </div>

                        {barcodeLoading && (
                          <div className="text-xs text-cyan-300">Looking up exact label macros in Open Food Facts…</div>
                        )}

                        {barcodeProduct && (
                          <div className="p-3 rounded-xl bg-slate-900 border border-emerald-500/35 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-white">{barcodeProduct.title}</div>
                                <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                                  {barcodeProduct.source === 'open_food_facts'
                                    ? `Open Food Facts · ${barcodeProduct.barcode}`
                                    : 'Exact Nutrition Panel'}
                                  {' · '}per 100g: {barcodeProduct.per100g.calories} kcal, {barcodeProduct.per100g.protein_g}g P
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-mono-num font-bold text-emerald-300">
                                  {Math.round((barcodeProduct.per100g.calories * barcodeGrams) / 100)} kcal
                                </div>
                                <div className="text-[11px] font-mono-num text-cyan-300">
                                  {((barcodeProduct.per100g.protein_g * barcodeGrams) / 100).toFixed(1)}g P
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {[barcodeProduct.servingGrams, 100, 150, 200]
                                  .filter((v, idx, arr) => v > 0 && arr.indexOf(v) === idx)
                                  .map((g) => (
                                    <button
                                      key={g}
                                      onClick={() => setBarcodeGrams(g)}
                                      className={`px-2 py-1 rounded-lg text-[11px] font-mono-num cursor-pointer ${
                                        barcodeGrams === g
                                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}
                                    >
                                      {g}g
                                    </button>
                                  ))}
                                <input
                                  type="number"
                                  min={5}
                                  max={2000}
                                  value={barcodeGrams}
                                  onChange={(e) => setBarcodeGrams(Math.max(1, Number(e.target.value) || 0))}
                                  className="w-16 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono-num text-white"
                                />
                                <span className="text-[10px] text-slate-400">g</span>
                              </div>
                              <label className="flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={saveAsStaple}
                                  onChange={(e) => setSaveAsStaple(e.target.checked)}
                                  className="accent-amber-400"
                                />
                                Save Staple
                              </label>
                            </div>

                            <button
                              onClick={handleConfirmBarcodeLog}
                              className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                            >
                              Log {barcodeGrams}g
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {plan.meals.map((meal) => {
                  const isEaten = eatenMealIds.has(meal.id);
                  const isSwapping = swappingMealId === meal.id;
                  return (
                    <div
                      key={meal.id}
                      className={`p-3.5 rounded-xl border transition ${
                        isEaten
                          ? 'bg-emerald-950/25 border-emerald-500/35'
                          : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                              {meal.time} · {meal.slot}
                            </span>
                            <span className="text-[10px] font-mono-num text-slate-400 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" /> {meal.prep_minutes}m
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-white mt-1">
                            {meal.title}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono-num font-bold text-white">
                            {meal.calories} kcal
                          </div>
                          <div className="text-[11px] font-mono-num text-emerald-300">
                            {meal.protein_g}g protein
                          </div>
                        </div>
                      </div>

                      <ul className="mt-2 space-y-0.5 text-[11px] text-slate-300">
                        {meal.woolies_items.map((item, idx) => (
                          <li key={idx} className="leading-snug">
                            • {item}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                        {meal.instructions}
                      </p>

                      <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-800/80">
                        <button
                          onClick={() => handleToggleMealEaten(meal)}
                          className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            isEaten
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                              : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/35'
                          }`}
                        >
                          {isEaten ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                          {isEaten ? 'Eaten ✓' : 'Ate This'}
                        </button>
                        <button
                          disabled={isSwapping || isEaten}
                          onClick={() => handleSwapMeal(meal)}
                          className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <ArrowLeftRight className={`w-3 h-3 ${isSwapping ? 'animate-spin' : ''}`} />
                          {isSwapping ? 'Swapping…' : 'Swap'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Off-plan logged meals today */}
                {offPlanLogs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                      Off-Plan Logged Today
                    </div>
                    {offPlanLogs.map((l) => (
                      <div
                        key={l.id}
                        className="px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="text-white font-semibold">{l.title}</span>
                          <span className="text-slate-400 font-mono-num ml-2">
                            {l.calories} kcal · {l.protein_g}g P
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleToggleStapleOnLog(l)}
                            className="text-slate-500 hover:text-amber-300 cursor-pointer"
                            aria-label="Toggle 1-tap staple"
                            title={l.is_staple ? 'Saved as 1-tap staple' : 'Save as 1-tap staple'}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                l.is_staple ? 'fill-amber-300 text-amber-300' : ''
                              }`}
                            />
                          </button>
                          <button
                            onClick={() => handleDeleteLog(l.id)}
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            aria-label="Delete log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Today's Workout, Steps & Bedtime */}
              {plan.workout?.title && (
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-emerald-500/25 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Dumbbell className="w-4 h-4 text-emerald-400" />
                      {plan.workout.title}
                    </div>
                    <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {plan.workout.time_window} · {plan.workout.duration_min}m
                    </span>
                  </div>
                  {plan.workout.why && (
                    <p className="text-[11px] text-slate-400">{plan.workout.why}</p>
                  )}
                  {Array.isArray(plan.workout.exercises) && plan.workout.exercises.length > 0 && (
                    <ul className="space-y-1 text-xs text-slate-200 pt-0.5">
                      {plan.workout.exercises.map((ex, i) => (
                        <li key={i}>• {ex}</li>
                      ))}
                    </ul>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-300">
                    <div className="flex items-start gap-1.5">
                      <Footprints className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{plan.workout.steps_plan}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Moon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span>
                        Lights out target: <strong className="text-white font-mono-num">{plan.bedtime_target}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Compact Plain-English Ask Coach */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            {chatHistory.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {chatHistory.map((turn, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-line select-text ${
                      turn.role === 'user'
                        ? 'bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 ml-6'
                        : 'bg-slate-900 border border-slate-800 text-slate-200 mr-4'
                    }`}
                  >
                    {turn.text}
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAsk} className="flex items-center gap-2">
              <input
                type="text"
                value={askText}
                onChange={(e) => setAskText(e.target.value)}
                disabled={asking}
                placeholder="Ask anything (e.g. 'Eating Thai tonight — how do I adjust?')"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
              />
              <button
                type="submit"
                disabled={!askText.trim() || asking}
                className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer disabled:opacity-40"
                aria-label="Ask coach"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: WOOLIES SHOPPING LIST ==================== */}
      {subTab === 'shop' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {([3, 7] as const).map((d) => (
                <button
                  key={d}
                  disabled={generating}
                  onClick={() => handleGeneratePlan(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    shoppingDays === d
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800'
                  }`}
                >
                  {d}-Day List
                </button>
              ))}
            </div>
            {plan && (
              <button
                onClick={handleCopyShoppingList}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedList ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedList ? 'Copied!' : 'Copy List'}
              </button>
            )}
          </div>

          {!plan || plan.shopping_list.length === 0 ? (
            <div className="text-xs text-slate-400 py-3">
              Tap <strong>Build Today</strong> (or <strong>3-Day / 7-Day List</strong>) to generate your aisle-grouped Woolworths shopping list.
            </div>
          ) : (
            <div className="space-y-3">
              {Array.from(shoppingByAisle.entries()).map(([aisle, items]) => (
                <div key={aisle} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-300 font-bold">
                    {aisle}
                  </div>
                  {items.map((it) => (
                    <button
                      key={it.id}
                      onClick={() => handleToggleShoppingItem(it.id)}
                      className="w-full text-left flex items-center justify-between gap-2 py-1 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {it.checked ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className={it.checked ? 'line-through text-slate-500' : 'text-slate-200'}>
                          {it.item}
                        </span>
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                        {it.quantity}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: CALENDAR AUTOPILOT ==================== */}
      {subTab === 'calendar' && (
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-cyan-400" />
                Google / Apple / Outlook Calendar Autopilot
              </span>
              <span
                className={`text-[10px] font-mono-num px-2 py-0.5 rounded-full border ${
                  calConnected
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {calConnected ? 'CONNECTED' : 'NOT CONNECTED'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Connect your read-only calendar feed so Today&apos;s Plan automatically slots workouts into your real free windows, leaves calorie headroom for evening dinners, and adjusts bedtime for early mornings tomorrow.
            </p>
            <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-slate-300 space-y-1">
              <div className="font-semibold text-cyan-300">Google Calendar (15-second setup):</div>
              <div>1. Open <strong>calendar.google.com</strong> on desktop → click ⚙ <strong>Settings</strong>.</div>
              <div>2. Click your calendar on the left → scroll to <strong>Integrate calendar</strong>.</div>
              <div>3. Copy <strong>Secret address in iCal format</strong> (ends in <code className="text-emerald-300">basic.ics</code>) and paste below.</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Private Secret iCal (.ics) URL
              </label>
              <input
                type="password"
                value={calIcsUrl}
                onChange={(e) => setCalIcsUrl(e.target.value)}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white focus:border-cyan-400 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                  Timezone
                </label>
                <input
                  type="text"
                  value={calTimezone}
                  onChange={(e) => setCalTimezone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono-num text-white"
                />
              </div>
              <label className="flex items-start gap-2 text-[11px] text-slate-300 pt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={calShareTitles}
                  onChange={(e) => setCalShareTitles(e.target.checked)}
                  className="accent-cyan-400 mt-0.5"
                />
                <span>
                  Include event titles (leave unchecked to send only busy times &amp; generic labels like &quot;Meeting&quot; or &quot;Dining&quot;)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                disabled={calSaving || !calIcsUrl.trim()}
                onClick={() => handleSaveAndTestCalendar(false)}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-45"
              >
                {calSaving ? 'Testing Calendar…' : 'Save & Preview Schedule'}
              </button>
              <button
                disabled={calSaving || generating || !calIcsUrl.trim()}
                onClick={() => handleSaveAndTestCalendar(true)}
                className="flex-1 py-2 px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-display font-bold text-xs cursor-pointer disabled:opacity-45"
              >
                Save &amp; Build Calendar-Aware Plan
              </button>
              {calConnected && (
                <button
                  onClick={handleDisconnectCalendar}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-700 text-xs text-rose-300 cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {calPreview && (
            <div className="p-3.5 rounded-xl bg-slate-900/75 border border-emerald-500/30 space-y-2.5">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-emerald-300 font-bold">
                Live Schedule Preview ({calPreview.todayDate} · {calPreview.timezone})
              </div>

              <div>
                <div className="text-[11px] font-semibold text-white mb-1">
                  Open Workout Windows (06:00–19:00):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {calPreview.openWorkoutSlots.length > 0 ? (
                    calPreview.openWorkoutSlots.map((slot, i) => (
                      <span
                        key={i}
                        className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 font-mono-num text-[11px] text-emerald-200"
                      >
                        {slot.start}–{slot.end} ({slot.minutes}m)
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">Fully packed day — short 15m walk breaks recommended.</span>
                  )}
                </div>
              </div>

              {calPreview.todayBusyBlocks.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-white mb-1">Today&apos;s Busy Blocks:</div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    {calPreview.todayBusyBlocks.map((b, i) => (
                      <div key={i} className="font-mono-num">
                        • {b.start}–{b.end} — <span className="font-sans text-slate-400">{b.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {calPreview.eveningDiningAlert && (
                <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-200">
                  🍽️ {calPreview.eveningDiningAlert}
                </div>
              )}

              {calPreview.tomorrowFirstEvent && (
                <div className="text-[11px] text-indigo-200">
                  ⏰ Tomorrow&apos;s first event: <strong className="font-mono-num">{calPreview.tomorrowFirstEvent.start}</strong> ({calPreview.tomorrowFirstEvent.label})
                  {calPreview.recommendedBedtimeFromCalendar && (
                    <> · Suggested lights-out: <strong className="font-mono-num">{calPreview.recommendedBedtimeFromCalendar}</strong></>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: USER PREFERENCES ==================== */}
      {subTab === 'prefs' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Supermarket &amp; Region
              </label>
              <select
                value={prefs.supermarket}
                onChange={(e) => setPrefs({ ...prefs, supermarket: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="Australia — Woolworths (Woolies)">Australia — Woolworths (Woolies)</option>
                <option value="Australia — Coles">Australia — Coles</option>
                <option value="Australia — Woolworths & Aldi">Australia — Woolworths &amp; Aldi</option>
                <option value="Germany — REWE / Edeka">Germany — REWE / Edeka</option>
                <option value="US — Whole Foods / Trader Joe's">US — Whole Foods / Trader Joe&apos;s</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Meal Rhythm
              </label>
              <select
                value={prefs.mealRhythm}
                onChange={(e) => setPrefs({ ...prefs, mealRhythm: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="2 meals + 1 protein shake">2 meals + 1 protein shake (IF friendly)</option>
                <option value="3 meals">3 meals</option>
                <option value="3 meals + 1 protein snack">3 meals + 1 protein snack</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Cooking Effort
              </label>
              <select
                value={prefs.cookingEffort}
                onChange={(e) => setPrefs({ ...prefs, cookingEffort: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="Minimal prep (under 10 min, assembly & microwave)">Minimal prep (&lt;10 min)</option>
                <option value="Simple & fast (10–15 min max)">Simple &amp; fast (10–15 min)</option>
                <option value="Normal home cooking (20–30 min dinner)">Normal home cooking</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Usual Wake Time
              </label>
              <input
                type="time"
                value={prefs.wakeTime}
                onChange={(e) => setPrefs({ ...prefs, wakeTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
              Foods I Love / Staples
            </label>
            <textarea
              rows={2}
              value={prefs.likedFoods}
              onChange={(e) => setPrefs({ ...prefs, likedFoods: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="text-[10px] uppercase tracking-wider text-rose-300 block mb-1">
              Foods I NEVER Eat / Dislikes / Allergies
            </label>
            <textarea
              rows={2}
              value={prefs.neverEat}
              onChange={(e) => setPrefs({ ...prefs, neverEat: e.target.value })}
              placeholder="e.g. cottage cheese, tuna, avocado, pork, shellfish, sweet potato…"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Equipment
              </label>
              <input
                type="text"
                value={prefs.equipment}
                onChange={(e) => setPrefs({ ...prefs, equipment: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Preferred Workout Window
              </label>
              <input
                type="text"
                value={prefs.trainingWindow}
                onChange={(e) => setPrefs({ ...prefs, trainingWindow: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              disabled={savingPrefs || generating}
              onClick={() => handleSavePrefs(true)}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-display font-bold text-xs cursor-pointer disabled:opacity-45"
            >
              {savingPrefs || generating ? 'Saving & Building Plan…' : 'Save & Rebuild Today’s Plan'}
            </button>
            <button
              disabled={savingPrefs}
              onClick={() => handleSavePrefs(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold cursor-pointer"
            >
              Save Only
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
