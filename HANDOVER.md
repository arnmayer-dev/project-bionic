# PROJECT BIONIC — Mac / Xcode Handover Guide

> **For the Antigravity agent on macOS:** Read this file first to resume Project Bionic with full architectural context. Zero personal health data or secret keys are stored in this repository.

---

## 1. Current State (Already Live & Working)

- **Web App (GitHub Pages):** `https://arnmayer-dev.github.io/project-bionic/`
  - Public visitors see **only 5 synthetic sham demo clients** (`src/data/demo_clients.json`) + an interactive "+ Add Sham Client" generator.
  - Signed-in owner unlocks **Private Cloud Vault** (`LIVE CLOUD VAULT`) backed by Supabase Postgres with strict owner-only Row-Level Security (`(select auth.uid()) = user_id`).
  - **7 Height-Scaled Target Physique Presets** (`src/data/presets.ts`): *Casino Royale (2006) — Beach Scene*, *American Psycho*, *Batman Begins*, *Fight Club*, *Troy — Achilles*, *The Wolverine*, and *Terminator 2 — Warrior Lean*.
  - **5 Interactive Views:** Command Center, Body Scan & Simulator (SVG segmental map + 52-week dynamic simulator), Sleep & Recovery Lab, Cardio & Clinical Telemetry, and 52-Week Protocol (with browser-persisted checklist & weigh-in logger).
- **Supabase Project (Sydney `ap-southeast-2`):**
  - URL: `https://zxeyvkchhixzcdaobbqq.supabase.co`
  - Publishable Key: `sb_publishable_7ph4iWL6iE0IF7y14AOzig_-4rSPu3g`
  - Owner's 11-year historical telemetry (`2016–2026`: 1,793 daily measurements, 130 segmental Body Scans, 1,031 sleep nights + HRV, 2,478 step days, 39 workouts) is **already seeded** into the owner's private RLS-protected tables.
  - Public signups should be disabled in Supabase Auth once the owner confirms lock-down.

---

## 2. Database Schema (Supabase Postgres — Owner-Only RLS)

| Table | Purpose | Upsert Conflict Key |
| :--- | :--- | :--- |
| `public.bionic_profiles` | Display name, DOB, gender, height_m, default_benchmark, last_synced_at | `user_id` |
| `public.bionic_ingest_keys` | Per-user secret `api_key` (`bionic_...`) used by iOS app via `x-bionic-key` header | `user_id` |
| `public.withings_measurements` | Daily body comp (`weight_kg`, `fat_mass_kg`, `fat_ratio_pct`, `muscle_mass_kg`, `bone_mass_kg`, `hydration_kg`, `ffm_kg`), `waist_cm`, `visceral_fat`, `pwv_ms`, `vascular_age`, `metabolic_age`, `bmr_kcal`, `nerve_health_score`, `nerve_left`, `nerve_right`, `ecw_kg`, `icw_kg`, `systolic_mmhg`, `diastolic_mmhg`, `heart_rate_bpm`, `vo2max`, `segments` (jsonb) | `(user_id, grpid)` |
| `public.withings_sleep` | Nightly sleep (`sleep_date`, `started_at`, `ended_at`, `total_hours`, `deep_hours`, `rem_hours`, `light_hours`, `awake_hours`, `wakeup_count`, `snoring_min`, `hr_avg`, `hr_min`, `hrv_rmssd`) | `(user_id, started_at)` |
| `public.withings_daily_activity` | Daily `activity_date`, `steps`, `distance_m`, `active_calories`, `total_calories`, `elevation_m`, `hr_average` | `(user_id, activity_date)` |
| `public.withings_workouts` | Workouts (`workout_id`, `started_at`, `ended_at`, `category_name`, `duration_min`, `calories`, `hr_avg`) | `(user_id, workout_id)` |

---

## 3. Live Ingest API Contract (Already Deployed)

- **Endpoint:** `POST https://zxeyvkchhixzcdaobbqq.supabase.co/functions/v1/apple-health-ingest`
- **Auth Header:** `x-bionic-key: <user's personal bionic_... key from Private Vault modal>`
- **Why Apple Health instead of Withings Direct API:** Withings' Oct 13, 2026 API Terms prohibit prompting AI models (`Section 11.2`), require Withings+, and impose B2B partner obligations. The user enabled Withings' in-app Apple Health export, so **Withings Body Scan, Withings Sleep Analyzer mat, Garmin Epix Pro Gen 2, Apple Watch 7, Polar H10, Garmin Chest Strap, Renpho Tape, and Hilo (via BpExtract)** all converge in **Apple Health** on iPhone 17 Pro.

### Accepted JSON Payload Formats
The Edge Function accepts **both**:

1. **Structured Multi-Day HealthKit JSON (Recommended for Native iOS App):**
```json
{
  "data": {
    "metrics": [
      { "name": "weight_body_mass", "units": "kg", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 88.2 }] },
      { "name": "body_fat_percentage", "units": "%", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 22.4 }] },
      { "name": "lean_body_mass", "units": "kg", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 68.4 }] },
      { "name": "waist_circumference", "units": "cm", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 92.0 }] },
      { "name": "vo2_max", "units": "mL/kg·min", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 33.5 }] },
      { "name": "resting_heart_rate", "units": "bpm", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 61 }] },
      { "name": "heart_rate_variability", "units": "ms", "data": [{ "date": "2027-01-01T07:30:00Z", "qty": 46.2 }] },
      { "name": "blood_pressure", "units": "mmHg", "data": [{ "date": "2027-01-01T07:30:00Z", "systolic": 118, "diastolic": 77 }] },
      { "name": "step_count", "units": "count", "data": [{ "date": "2027-01-01T21:00:00Z", "qty": 9420 }] },
      {
        "name": "sleep_analysis",
        "units": "hr",
        "data": [{
          "date": "2027-01-01T07:10:00Z",
          "sleepStart": "2026-12-31T23:30:00Z",
          "sleepEnd": "2027-01-01T07:10:00Z",
          "totalSleep": 7.1,
          "deep": 1.15,
          "rem": 1.35,
          "core": 4.6,
          "awake": 0.55
        }]
      }
    ],
    "workouts": [
      { "id": "uuid", "name": "Traditional Strength Training", "start": "2027-01-01T17:30:00Z", "end": "2027-01-01T18:20:00Z", "duration": 3000, "calories": 310 }
    ]
  }
}
```
2. **Flat Single-Day JSON** (also supported for Apple Shortcuts / quick tests).

---

## 4. Next Goal on macOS (M5 Pro MacBook Pro + Xcode)

Build a **100% private native SwiftUI iOS App** inside `ios/ProjectBionic/` targeting **iOS 18+ / iPhone 17 Pro**:

### Recommended Architecture (Option A — Fastest, Single Dashboard UI)
1. **`HealthKitManager.swift`:**
   - Requests read-only HealthKit permissions for: `bodyMass`, `bodyFatPercentage`, `leanBodyMass`, `waistCircumference`, `sleepAnalysis`, `stepCount`, `restingHeartRate`, `heartRateVariabilitySDNN`, `bloodPressureSystolic`, `bloodPressureDiastolic`, `vo2Max`, and `HKWorkoutType`.
   - Uses **`HKObserverQuery`** + **`enableBackgroundDelivery`** + persisted **`HKQueryAnchor`** (`HKAnchoredObjectQuery`) so iOS silently wakes the app whenever new weigh-ins, sleep nights, or workouts arrive.
   - Aggregates `sleepAnalysis` intervals per night into `deep`, `rem`, `core`, `awake`, `totalSleep`, `sleepStart`, `sleepEnd`.
   - POSTs normalized JSON to `https://zxeyvkchhixzcdaobbqq.supabase.co/functions/v1/apple-health-ingest` with header `x-bionic-key` stored securely in **iOS Keychain**.
2. **`BionicWebView.swift`:**
   - Full-screen dark-themed `WKWebView` displaying `https://arnmayer-dev.github.io/project-bionic/` (keeping one unified UI across Web and iOS).
3. **`SyncSettingsView.swift`:**
   - Native SwiftUI sheet to enter/save the user's `x-bionic-key` into Keychain, toggle background sync, trigger a **Manual Backfill (Last 30 / 90 Days)**, and view last sync status + counts.
4. **Xcode Capabilities Required:**
   - Enable **HealthKit** (with **Background Delivery** checked)
   - Add `NSHealthShareUsageDescription` in `Info.plist`

### Future Roadmap (After Live iOS Sync Works)
- **AI Bionic Coach Edge Function (`bionic-analyze`):** Weekly or on-demand LLM interpretation of anonymized 30/90/365-day numeric trends stored in a `bionic_insights` table so the dashboard's narrative and recommendations evolve dynamically with every new week of progress.
- **Commercial Option B:** Pure native SwiftUI views + Home/Lock Screen Widgets if launched on the App Store under the user's future company Organization Developer Account.

---

## 5. Privacy Guardrails (Mandatory)

- **NEVER** commit personal health exports, real names, real DOBs, or `bionic_...` ingest keys into this Git repository.
- Keep `src/data/privateClientStub.ts` as the default `@private-client` alias in `vite.config.ts` so `npm run build` / GitHub Pages **always** ships sham demo data only.
