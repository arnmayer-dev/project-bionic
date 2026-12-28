import os
import json
import math
import random
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(BASE_DIR, "src", "data", "demo_clients.json")


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def generate_client(spec):
    rng = random.Random(spec["seed"])
    height_m = spec["heightM"]
    age = spec["age"]

    # Monthly body comp: 2018-01 to 2026-12 (108 months)
    body_comp_monthly = []
    wt_cur = spec["curWeight"]
    bf_cur = spec["curBf"]
    mus_cur = spec["curMuscle"]
    wt_peak = spec["peakWeight"]
    bf_peak = spec["peakBf"]
    mus_peak = spec["peakMuscle"]

    months = []
    for y in range(2018, 2027):
        for m in range(1, 13):
            months.append(f"{y}-{m:02d}")

    for idx, ym in enumerate(months):
        t = idx / (len(months) - 1)
        # Smooth organic multi-year trajectory ending at spec's H1 peak + H2 drift or steady climb
        wave = math.sin(idx * 0.27 + spec["seed"]) * spec["volatility"]
        if ym < "2025-12":
            wt = spec["histWeight"] + wave + (rng.uniform(-0.6, 0.6))
            bf = spec["histBf"] + wave * 0.45 + rng.uniform(-0.4, 0.4)
            mus = spec["histMuscle"] + math.cos(idx * 0.19) * 0.6 + rng.uniform(-0.2, 0.2)
        else:
            # 2025-12 to 2026-12 (13 months): idx 95..107
            m_pos = idx - 95  # 0..12
            if spec["arc"] == "detraining":
                if m_pos <= 5:  # Dec -> May peak
                    p = m_pos / 5.0
                    wt = spec["histWeight"] + (wt_peak - spec["histWeight"]) * p + rng.uniform(-0.3, 0.3)
                    bf = spec["histBf"] + (bf_peak - spec["histBf"]) * p + rng.uniform(-0.3, 0.3)
                    mus = spec["histMuscle"] + (mus_peak - spec["histMuscle"]) * p + rng.uniform(-0.15, 0.15)
                else:  # Jun -> Dec regression
                    p = (m_pos - 5) / 7.0
                    wt = wt_peak + (wt_cur - wt_peak) * p + rng.uniform(-0.3, 0.3)
                    bf = bf_peak + (bf_cur - bf_peak) * p + rng.uniform(-0.3, 0.3)
                    mus = mus_peak + (mus_cur - mus_peak) * p + rng.uniform(-0.15, 0.15)
            elif spec["arc"] == "improving":
                p = m_pos / 12.0
                wt = spec["histWeight"] + (wt_cur - spec["histWeight"]) * p + rng.uniform(-0.25, 0.25)
                bf = spec["histBf"] + (bf_cur - spec["histBf"]) * p + rng.uniform(-0.25, 0.25)
                mus = spec["histMuscle"] + (mus_cur - spec["histMuscle"]) * p + rng.uniform(-0.15, 0.15)
            else:  # plateau/stress
                p = m_pos / 12.0
                wt = spec["histWeight"] + (wt_cur - spec["histWeight"]) * p + math.sin(m_pos) * 0.5
                bf = spec["histBf"] + (bf_cur - spec["histBf"]) * p + math.sin(m_pos) * 0.4
                mus = spec["histMuscle"] + (mus_cur - spec["histMuscle"]) * p + rng.uniform(-0.2, 0.2)

        if ym == "2026-12":
            wt, bf, mus = wt_cur, bf_cur, mus_cur

        fat_m = round(wt * bf / 100.0, 2)
        ffm = round(wt - fat_m, 2)
        ffmi = round(ffm / (height_m ** 2), 2)
        body_comp_monthly.append({
            "month": ym,
            "count": rng.randint(6, 28) if ym < "2026-08" or spec["arc"] != "detraining" else rng.randint(1, 5),
            "weight": round(wt, 2),
            "minWeight": round(wt - 0.7, 2),
            "maxWeight": round(wt + 0.7, 2),
            "bfPct": round(bf, 2),
            "fatMass": fat_m,
            "muscleMass": round(mus, 2),
            "ffm": ffm,
            "ffmi": ffmi,
        })

    # Recent daily weight (2025-12-01 to 2026-12-22, sampled realistically)
    recent_daily = []
    start_dt = datetime(2025, 12, 1)
    for d_off in range(0, 387, 3):
        dt = start_dt + timedelta(days=d_off)
        ym = dt.strftime("%Y-%m")
        m_ref = next((x for x in body_comp_monthly if x["month"] == ym), body_comp_monthly[-1])
        # Sparse weigh-ins late in year for detraining arc
        if spec["arc"] == "detraining" and ym >= "2026-09" and d_off % 18 != 0 and d_off < 384:
            continue
        w_j = round(m_ref["weight"] + rng.uniform(-0.55, 0.55), 2)
        bf_j = round(clamp(m_ref["bfPct"] + rng.uniform(-0.45, 0.45), 7.5, 38.0), 2)
        mus_j = round(m_ref["muscleMass"] + rng.uniform(-0.35, 0.35), 2)
        fat_j = round(w_j * bf_j / 100.0, 2)
        ffm_j = round(w_j - fat_j, 2)
        recent_daily.append({
            "date": dt.strftime("%Y-%m-%d"),
            "weight": w_j,
            "bfPct": bf_j,
            "fatMass": fat_j,
            "muscleMass": mus_j,
            "ffm": ffm_j,
            "ffmi": round(ffm_j / (height_m ** 2), 2),
        })
    # Ensure exact latest point
    cur_fat = round(wt_cur * bf_cur / 100.0, 2)
    cur_ffm = round(wt_cur - cur_fat, 2)
    cur_ffmi = round(cur_ffm / (height_m ** 2), 2)
    recent_daily.append({
        "date": "2026-12-22",
        "weight": wt_cur,
        "bfPct": bf_cur,
        "fatMass": cur_fat,
        "muscleMass": mus_cur,
        "ffm": cur_ffm,
        "ffmi": cur_ffmi,
    })

    # Biometrics monthly (2025-12 to 2026-12)
    biometrics_monthly = []
    bio_months = [f"2025-12"] + [f"2026-{m:02d}" for m in range(1, 13)]
    for i, ym in enumerate(bio_months):
        if spec["arc"] == "detraining":
            # improves till May (i=5), regresses to Dec (i=12)
            p = i / 5.0 if i <= 5 else 1.0 - (i - 5) / 7.0
        elif spec["arc"] == "improving":
            p = i / 12.0
        else:
            p = 0.35 + 0.25 * math.sin(i * 0.6)

        vf = round(spec["curVisceral"] - (spec["curVisceral"] - spec["peakVisceral"]) * p + rng.uniform(-0.1, 0.1), 2)
        met_age = round(spec["curMetAge"] - (spec["curMetAge"] - spec["peakMetAge"]) * p, 1)
        vasc_age = round(spec["curVascAge"] - (spec["curVascAge"] - spec["peakVascAge"]) * p, 1)
        nerve = round(spec["curNerve"] + (spec["peakNerve"] - spec["curNerve"]) * p + rng.uniform(-2, 2), 1)
        bmr = round(spec["bmr"] + (p * 45) + rng.uniform(-12, 12))
        pwv = round(spec["pwv"] - p * 0.4, 2)
        stand_hr = round(spec["standingHr"] - p * 7)
        if ym == "2026-12":
            vf = spec["curVisceral"]
            met_age = spec["curMetAge"]
            vasc_age = spec["curVascAge"]
            nerve = spec["curNerve"]
            bmr = spec["bmr"]
            pwv = spec["pwv"]
            stand_hr = spec["standingHr"]

        biometrics_monthly.append({
            "month": ym,
            "visceralFat": vf,
            "metabolicAge": met_age,
            "vascularAge": vasc_age,
            "nerveHealth": nerve,
            "nerveLeft": round(nerve + 1, 1),
            "nerveRight": round(nerve - 1, 1),
            "bmr": bmr,
            "ecw": spec["ecw"],
            "icw": spec["icw"],
            "pwv": pwv,
            "standingHr": stand_hr,
        })

    # Segmental body composition (current vs peak)
    def build_segments(total_fat, total_muscle, asym_arm=0.06):
        # Standard anatomical proportions
        t_m = round(total_muscle * 0.54, 1)
        ll_m = round(total_muscle * 0.163, 1)
        rl_m = round(total_muscle * 0.169, 1)
        la_m = round(total_muscle * (0.064 - asym_arm * 0.05), 1)
        ra_m = round(total_muscle * (0.064 + asym_arm * 0.05), 1)

        t_f = round(total_fat * 0.61, 1)
        ll_f = round(total_fat * 0.15, 1)
        rl_f = round(total_fat * 0.145, 1)
        la_f = round(total_fat * 0.048, 1)
        ra_f = round(total_fat * 0.047, 1)

        def seg(m, f):
            ffm = round(m * 1.05, 1)
            bf = round(f / (ffm + f) * 100.0, 1) if (ffm + f) > 0 else 0
            return {"muscle": m, "fat": f, "ffm": ffm, "bfPct": bf}

        return {
            "Torso": seg(t_m, t_f),
            "Left Arm": seg(la_m, la_f),
            "Right Arm": seg(ra_m, ra_f),
            "Left leg": seg(ll_m, ll_f),
            "Right leg": seg(rl_m, rl_f),
        }

    peak_fat = round(wt_peak * bf_peak / 100.0, 2)
    peak_ffm = round(wt_peak - peak_fat, 2)
    peak_ffmi = round(peak_ffm / (height_m ** 2), 2)

    # Sleep monthly (2026-01 to 2026-12)
    sleep_monthly = []
    for m_i in range(1, 13):
        ym = f"2026-{m_i:02d}"
        if spec["arc"] == "detraining":
            p = 1.0 - (m_i - 1) / 11.0
        elif spec["arc"] == "improving":
            p = (m_i - 1) / 11.0
        else:
            p = 0.4 + 0.3 * math.sin(m_i)
        tot = round(spec["curSleep"] + (spec["peakSleep"] - spec["curSleep"]) * p + rng.uniform(-0.18, 0.18), 2)
        deep = round(spec["curDeep"] + (spec["peakDeep"] - spec["curDeep"]) * p + rng.uniform(-0.08, 0.08), 2)
        rem = round(clamp(tot * 0.18 + rng.uniform(-0.1, 0.1), 0.5, 2.0), 2)
        light = round(max(1.5, tot - deep - rem), 2)
        awake = round(clamp(1.25 - p * 0.55 + rng.uniform(-0.15, 0.15), 0.25, 1.8), 2)
        snore = round(max(0.2, spec["curSnore"] * (1.15 - p * 0.75) + rng.uniform(-1.0, 1.5)), 1)
        hr = round(spec["sleepHr"] - p * 3.0 + rng.uniform(-1.0, 1.0), 1)
        hrv = round(spec["hrv"] + p * 5.0 + rng.uniform(-2.5, 2.5), 1)
        if m_i == 12:
            tot, deep, snore, hr, hrv = spec["curSleep"], spec["curDeep"], spec["curSnore"], spec["sleepHr"], spec["hrv"]
            light = round(max(1.5, tot - deep - rem), 2)
        sleep_monthly.append({
            "month": ym,
            "nights": rng.randint(22, 30),
            "total": tot,
            "deep": deep,
            "rem": rem,
            "light": light,
            "awake": awake,
            "wakes": round(2.2 + awake * 1.4, 1),
            "snoreMin": snore,
            "avgHr": hr,
            "efficiency": round(tot / (tot + awake) * 100.0, 1),
            "bedHour": round(spec["bedHour"] - p * 0.6, 2),
            "hrv": hrv,
            "respRate": round(15.2 + rng.uniform(-0.6, 0.8), 1),
        })

    # Recent 60 nights
    sleep_recent_90 = []
    base_n = datetime(2026, 10, 27)
    for d in range(60):
        dt = base_n + timedelta(days=d)
        tot = round(clamp(spec["curSleep"] + rng.uniform(-1.1, 1.15), 3.4, 8.8), 2)
        deep = round(clamp(spec["curDeep"] + rng.uniform(-0.35, 0.42), 0.2, 1.9), 2)
        rem = round(clamp(tot * 0.17 + rng.uniform(-0.25, 0.3), 0.3, 2.2), 2)
        light = round(max(1.2, tot - deep - rem), 2)
        awake = round(clamp(rng.uniform(0.3, 1.5), 0.2, 2.0), 2)
        sleep_recent_90.append({
            "date": dt.strftime("%Y-%m-%d"),
            "start": dt.strftime("%Y-%m-%dT23:40:00+00:00"),
            "total": tot,
            "light": light,
            "deep": deep,
            "rem": rem,
            "awake": awake,
            "wakes": rng.randint(1, 6),
            "snoreMin": round(max(0, spec["curSnore"] + rng.uniform(-4, 6)), 1),
            "avgHr": round(spec["sleepHr"] + rng.uniform(-4, 5), 1),
            "minHr": round(spec["sleepHr"] - 10 + rng.uniform(-3, 3), 1),
            "bedHour": round(spec["bedHour"] + rng.uniform(-0.7, 0.9), 2),
            "efficiency": round(tot / (tot + awake) * 100, 1),
            "hrv": round(clamp(spec["hrv"] + rng.uniform(-9, 11), 18, 92), 1),
        })

    # Steps monthly (last 18 months: 2025-07 to 2026-12)
    steps_monthly = []
    step_months = [f"2025-{m:02d}" for m in range(7, 13)] + [f"2026-{m:02d}" for m in range(1, 13)]
    for ym in step_months:
        if spec["blackoutDays"] > 0 and ym >= "2026-07":
            steps_monthly.append({"month": ym, "avg": 0, "days": 0, "blackout": True})
        else:
            val = int(clamp(spec["stepsAvg"] + rng.randint(-1200, 1350), 2800, 14500))
            steps_monthly.append({"month": ym, "avg": val, "days": rng.randint(26, 31)})

    # Recent workouts & hour distribution
    workout_types = spec["workoutTypes"]
    workouts_recent = []
    hour_counts = {h: 0 for h in range(6, 24)}
    w_start = datetime(2026, 1, 5)
    for k in range(18):
        dt = w_start + timedelta(days=k * spec["workoutGapDays"])
        if spec["blackoutDays"] > 0 and dt > datetime(2026, 6, 12):
            break
        if dt > datetime(2026, 12, 24):
            break
        hr_s = rng.choice(spec["workoutHoursPool"])
        hour_counts[hr_s] = hour_counts.get(hr_s, 0) + 1
        wtype = workout_types[k % len(workout_types)]
        dur = round(rng.uniform(32, 68), 1)
        workouts_recent.append({
            "date": dt.strftime("%Y-%m-%d"),
            "time": f"{hr_s:02d}:{rng.choice(['05','15','30','45'])}",
            "hour": hr_s,
            "type": wtype,
            "durationMin": dur,
            "calories": round(dur * rng.uniform(6.2, 9.8)),
            "hrAvg": rng.randint(118, 148),
        })

    # Pillars & Bionic Score
    pillars = spec["pillars"]
    cur_score = round(sum(p["current"] for p in pillars) / len(pillars))
    peak_score = round(sum(p["peak"] for p in pillars) / len(pillars))

    return {
        "clientId": spec["clientId"],
        "isDemo": True,
        "archetype": spec["archetype"],
        "headline": spec["headline"],
        "narrative": spec["narrative"],
        "defaultBenchmark": spec["defaultBenchmark"],
        "diagnostics": spec["diagnostics"],
        "generatedAt": "2026-12-28",
        "profile": {
            "name": spec["name"],
            "firstName": spec["name"].split()[0],
            "dob": spec["dob"],
            "age": age,
            "gender": spec["gender"],
            "heightM": height_m,
            "heightCm": round(height_m * 100),
            "dataSpan": "2018-2026",
            "totalWeighIns": spec["totalWeighIns"],
            "totalSleepNights": spec["totalSleepNights"],
            "totalActivities": spec["totalActivities"],
            "totalStepDays": 2140,
        },
        "snapshots": {
            "current": {
                "date": "2026-12-22",
                "datetime": "2026-12-22 07:45:00",
                "weight": wt_cur,
                "fatMass": cur_fat,
                "bfPct": bf_cur,
                "muscleMass": mus_cur,
                "boneMass": spec["boneMass"],
                "hydration": round(cur_ffm * 0.71, 2),
                "ffm": cur_ffm,
                "ffmi": cur_ffmi,
                "visceralFat": spec["curVisceral"],
                "metabolicAge": spec["curMetAge"],
                "vascularAge": spec["curVascAge"],
                "nerveHealth": spec["curNerve"],
                "nerveLeft": spec["curNerve"] + 1,
                "nerveRight": spec["curNerve"] - 1,
                "bmr": spec["bmr"],
                "ecw": spec["ecw"],
                "icw": spec["icw"],
                "pwv": spec["pwv"],
                "bpSystolic": spec["bpSys"],
                "bpDiastolic": spec["bpDia"],
                "vo2max": spec["vo2max"],
                "vo2Date": "2026-11-18",
                "sleepHours": spec["curSleep"],
                "deepHours": spec["curDeep"],
                "remHours": round(spec["curSleep"] * 0.17, 2),
                "sleepHr": spec["sleepHr"],
                "hrv": spec["hrv"],
                "snoreMin": spec["curSnore"],
                "standingHr": spec["standingHr"],
                "lastStepDate": "2026-06-24" if spec["blackoutDays"] > 0 else "2026-12-26",
                "blackoutDays": spec["blackoutDays"],
                "bionicScore": cur_score,
            },
            "peak": {
                "date": "2026-05-14",
                "datetime": "2026-05-14 07:10:00",
                "weight": wt_peak,
                "fatMass": peak_fat,
                "bfPct": bf_peak,
                "muscleMass": mus_peak,
                "ffm": peak_ffm,
                "ffmi": peak_ffmi,
                "visceralFat": spec["peakVisceral"],
                "metabolicAge": spec["peakMetAge"],
                "vascularAge": spec["peakVascAge"],
                "nerveHealth": spec["peakNerve"],
                "bmr": spec["bmr"] + 45,
                "sleepHours": spec["peakSleep"],
                "deepHours": spec["peakDeep"],
                "remHours": round(spec["peakSleep"] * 0.19, 2),
                "sleepHr": spec["sleepHr"] - 3,
                "stepsAvg": spec["stepsAvg"] + 1400,
                "bionicScore": peak_score,
            },
            "allTime": {
                "maxWeight": {"date": "2023-03-11", "weight": round(max(wt_cur, spec["histWeight"]) + 4.2, 1)},
                "minWeight": {"date": "2026-05-14", "weight": wt_peak},
                "maxMuscle": {"date": "2026-02-19", "muscleMass": round(max(mus_cur, mus_peak) + 0.9, 1)},
                "avg2026Sleep": round((spec["curSleep"] + spec["peakSleep"]) / 2, 2),
                "avg2026Deep": round((spec["curDeep"] + spec["peakDeep"]) / 2, 2),
                "avg2026Hrv": spec["hrv"],
                "afibReadings": {"0": 184, "9": 42},
            },
        },
        "pillars": pillars,
        "segmental": {
            "current": {"datetime": "2026-12-22 07:45:00", "date": "2026-12-22", "segments": build_segments(cur_fat, mus_cur)},
            "peak": {"datetime": "2026-05-14 07:10:00", "date": "2026-05-14", "segments": build_segments(peak_fat, mus_peak, 0.04)},
            "baseline": {"datetime": "2025-12-10 07:30:00", "date": "2025-12-10", "segments": build_segments(cur_fat * 0.96, mus_cur + 0.4)},
        },
        "series": {
            "bodyCompMonthly": body_comp_monthly,
            "bodyCompRecentDaily": recent_daily,
            "biometricsMonthly": biometrics_monthly,
            "sleepMonthly": sleep_monthly,
            "sleepRecent90": sleep_recent_90,
            "bpMonthly": [{"month": f"2026-{m:02d}", "systolic": spec["bpSys"], "diastolic": spec["bpDia"], "count": 4} for m in range(1, 13)],
            "vo2Monthly": [{"month": f"2026-{m:02d}", "value": spec["vo2max"]} for m in range(1, 12)],
            "stepsMonthly": steps_monthly,
            "stepsYearly": [{"year": str(y), "avg": spec["stepsAvg"] + ((y % 3) - 1) * 650, "days": 320} for y in range(2018, 2027)],
            "activitiesYearly": [{"year": str(y), "walking": 140, "cycling": 22, "weights": 28, "running": 12, "other": 4} for y in range(2018, 2027)],
            "workoutsRecent": workouts_recent,
            "workoutHours": [{"hour": h, "count": hour_counts[h]} for h in range(6, 24)],
        },
    }


SPECS = [
    {
        "clientId": "marcus-vance",
        "seed": 101,
        "name": "Marcus Vance",
        "dob": "1972-06-14",
        "age": 54,
        "gender": "male",
        "heightM": 1.83,
        "archetype": "The Comeback Executive",
        "defaultBenchmark": "casinoRoyale",
        "arc": "detraining",
        "volatility": 1.4,
        "histWeight": 91.2,
        "histBf": 25.2,
        "histMuscle": 64.9,
        "peakWeight": 84.6,
        "peakBf": 17.6,
        "peakMuscle": 66.8,
        "curWeight": 89.8,
        "curBf": 24.1,
        "curMuscle": 64.9,
        "boneMass": 3.4,
        "curVisceral": 4.5,
        "peakVisceral": 3.3,
        "curMetAge": 58,
        "peakMetAge": 51,
        "curVascAge": 56,
        "peakVascAge": 51,
        "curNerve": 38,
        "peakNerve": 52,
        "bmr": 1975,
        "ecw": 20.1,
        "icw": 27.3,
        "pwv": 7.6,
        "bpSys": 118,
        "bpDia": 78,
        "vo2max": 32,
        "curSleep": 5.6,
        "peakSleep": 6.5,
        "curDeep": 0.6,
        "peakDeep": 1.1,
        "sleepHr": 63,
        "hrv": 44,
        "curSnore": 8.4,
        "standingHr": 90,
        "bedHour": 24.4,
        "stepsAvg": 6700,
        "blackoutDays": 185,
        "totalWeighIns": 2410,
        "totalSleepNights": 980,
        "totalActivities": 1340,
        "workoutTypes": ["Weights", "Indoor Cycling", "Weights"],
        "workoutGapDays": 9,
        "workoutHoursPool": [20, 21, 21, 22, 19, 12],
        "headline": "Bleak Q4 drift — but your May peak proves the chassis responds fast.",
        "narrative": "After dropping to 17.6% BF in May, a 6-month wearable blackout and late-night lifting habit triggered a +5.2 kg rebound. Strong BP (118/78) and solid FFMI (20.4) make a Casino Royale 007 rebuild highly achievable.",
        "pillars": [
            {"pillar": "Leanness", "current": 38, "peak": 67, "target": 95, "detail": "24.1% BF vs 11% target"},
            {"pillar": "Lean Muscle", "current": 74, "peak": 83, "target": 95, "detail": "FFMI 20.4 (64.9 kg) vs 22.8 target"},
            {"pillar": "Sleep & Deep", "current": 62, "peak": 84, "target": 95, "detail": "5.6h total / 36m deep"},
            {"pillar": "Cardio & VO2", "current": 51, "peak": 66, "target": 92, "detail": "VO2max 32, BP 118/78"},
            {"pillar": "Consistency", "current": 20, "peak": 79, "target": 95, "detail": "Tracker silent 185 days"},
        ],
        "diagnostics": [
            {"severity": "critical", "title": "H2 Detraining Rebound", "metric": "+5.2 kg / +6.5% BF", "detail": "Weight rebounded from 84.6 kg (May) to 89.8 kg (Dec) as fat climbed +6.7 kg and muscle slipped -1.9 kg.", "action": "Restart Protocol", "targetTab": "protocol"},
            {"severity": "critical", "title": "Torso Fat Surge", "metric": "13.2 kg Torso Fat", "detail": "Midsection absorbed >65% of regained fat, lifting visceral fat from 3.3 to 4.5 and Metabolic Age to 58.", "action": "Inspect Body Scan", "targetTab": "body"},
            {"severity": "critical", "title": "Deep Sleep Erosion", "metric": "36 min / night", "detail": "Late 21:00+ training and post-midnight bedtimes cut deep sleep from 66m to 36m/night.", "action": "Open Sleep Lab", "targetTab": "sleep"},
            {"severity": "warning", "title": "185-Day Wearable Silence", "metric": "Last sync: Jun 24", "detail": "Zero logged steps or resistance workouts since late June—mirroring the exact start of fat regain.", "action": "Audit Activity", "targetTab": "cardio"},
            {"severity": "warning", "title": "Aerobic Engine Bottleneck", "metric": "VO2max 32", "detail": "Low aerobic ceiling limits fat oxidation and recovery despite optimal 118/78 blood pressure.", "action": "Cardio Telemetry", "targetTab": "cardio"},
            {"severity": "clinical", "title": "Borderline Nerve Score", "metric": "38 / 100 (<50)", "detail": "Foot electrochemical score dropped from 52 (Spring) to 38. Recommend routine HbA1c & B12 panel.", "action": "Clinical Watchlist", "targetTab": "cardio"},
        ],
    },
    {
        "clientId": "julian-mercer",
        "seed": 202,
        "name": "Julian Mercer",
        "dob": "1987-09-03",
        "age": 39,
        "gender": "male",
        "heightM": 1.79,
        "archetype": "The Burned-Out Founder",
        "defaultBenchmark": "fightClub",
        "arc": "stress",
        "volatility": 1.1,
        "histWeight": 77.5,
        "histBf": 20.5,
        "histMuscle": 59.0,
        "peakWeight": 76.2,
        "peakBf": 18.2,
        "peakMuscle": 60.4,
        "curWeight": 79.4,
        "curBf": 22.8,
        "curMuscle": 58.3,
        "boneMass": 3.0,
        "curVisceral": 4.9,
        "peakVisceral": 3.6,
        "curMetAge": 45,
        "peakMetAge": 38,
        "curVascAge": 44,
        "peakVascAge": 39,
        "curNerve": 64,
        "peakNerve": 72,
        "bmr": 1810,
        "ecw": 18.2,
        "icw": 24.1,
        "pwv": 7.9,
        "bpSys": 134,
        "bpDia": 86,
        "vo2max": 35,
        "curSleep": 5.2,
        "peakSleep": 6.6,
        "curDeep": 0.52,
        "peakDeep": 1.05,
        "sleepHr": 69,
        "hrv": 28,
        "curSnore": 5.1,
        "standingHr": 96,
        "bedHour": 25.1,
        "stepsAvg": 4300,
        "blackoutDays": 0,
        "totalWeighIns": 1120,
        "totalSleepNights": 740,
        "totalActivities": 480,
        "workoutTypes": ["Running", "Weights"],
        "workoutGapDays": 18,
        "workoutHoursPool": [21, 22, 22, 7, 20],
        "headline": "High-cortisol 'skinny-fat' profile — fix sleep & BP before cutting hard.",
        "narrative": "At 79.4 kg and 22.8% BF, Julian's primary limiter is chronic sympathetic overdrive: 5.2h sleep, 28 ms HRV, and Stage-1 elevated BP (134/86). Building lean tissue while restoring sleep unlocks the razor-sharp Fight Club look.",
        "pillars": [
            {"pillar": "Leanness", "current": 44, "peak": 64, "target": 95, "detail": "22.8% BF vs 8.5% Tyler Durden target"},
            {"pillar": "Lean Muscle", "current": 57, "peak": 68, "target": 92, "detail": "FFMI 19.1 (58.3 kg) — needs hypertrophy"},
            {"pillar": "Sleep & Deep", "current": 49, "peak": 78, "target": 95, "detail": "5.2h total / 31m deep · HRV 28ms"},
            {"pillar": "Cardio & VO2", "current": 46, "peak": 61, "target": 90, "detail": "BP 134/86 elevated · Sleep HR 69"},
            {"pillar": "Consistency", "current": 52, "peak": 71, "target": 95, "detail": "4,300 steps/day · sporadic lifting"},
        ],
        "diagnostics": [
            {"severity": "critical", "title": "Severe Sympathetic Stress", "metric": "HRV 28 ms · HR 69", "detail": "Nighttime HRV at 28 ms and 69 bpm sleep HR signal chronic cortisol overload from 01:00+ bedtimes.", "action": "Open Sleep Lab", "targetTab": "sleep"},
            {"severity": "critical", "title": "Elevated Blood Pressure", "metric": "134 / 86 mmHg", "detail": "Stage-1 hypertension trend alongside Vascular Age 44 (+5 yrs over chronological 39).", "action": "Cardio Telemetry", "targetTab": "cardio"},
            {"severity": "warning", "title": "Low Muscle Reserve (FFMI 19.1)", "metric": "58.3 kg Muscle", "detail": "Needs +4.5 kg lean mass alongside fat loss to avoid looking gaunt at sub-10% BF.", "action": "Simulate Build", "targetTab": "body"},
            {"severity": "warning", "title": "Desk-Bound NEAT Deficit", "metric": "4,300 steps/day", "detail": "Daily movement sits less than half the 10k target, suppressing insulin sensitivity and mood.", "action": "Audit Activity", "targetTab": "cardio"},
            {"severity": "warning", "title": "Visceral Fat Creep", "metric": "Index 4.9", "detail": "Stress-driven central adiposity despite moderate scale weight (79.4 kg).", "action": "Inspect Body Scan", "targetTab": "body"},
            {"severity": "clinical", "title": "GP Cardiovascular Check", "metric": "BP + ApoB Panel", "detail": "Confirm home BP cuff protocol and evaluate fasting lipids, morning cortisol, and sodium intake.", "action": "Clinical Watchlist", "targetTab": "cardio"},
        ],
    },
    {
        "clientId": "devon-brooks",
        "seed": 303,
        "name": "Devon Brooks",
        "dob": "1979-02-18",
        "age": 47,
        "gender": "male",
        "heightM": 1.88,
        "archetype": "The Former Athlete Rebuild",
        "defaultBenchmark": "batmanBegins",
        "arc": "improving",
        "volatility": 1.9,
        "histWeight": 111.0,
        "histBf": 30.4,
        "histMuscle": 74.1,
        "peakWeight": 102.5,
        "peakBf": 25.1,
        "peakMuscle": 73.8,
        "curWeight": 103.8,
        "curBf": 26.2,
        "curMuscle": 73.2,
        "boneMass": 3.8,
        "curVisceral": 5.7,
        "peakVisceral": 5.1,
        "curMetAge": 52,
        "peakMetAge": 49,
        "curVascAge": 49,
        "peakVascAge": 47,
        "curNerve": 68,
        "peakNerve": 74,
        "bmr": 2290,
        "ecw": 23.4,
        "icw": 31.8,
        "pwv": 7.5,
        "bpSys": 124,
        "bpDia": 80,
        "vo2max": 36,
        "curSleep": 6.4,
        "peakSleep": 7.1,
        "curDeep": 0.92,
        "peakDeep": 1.22,
        "sleepHr": 58,
        "hrv": 51,
        "curSnore": 23.5,
        "standingHr": 76,
        "bedHour": 23.3,
        "stepsAvg": 7800,
        "blackoutDays": 0,
        "totalWeighIns": 1890,
        "totalSleepNights": 1050,
        "totalActivities": 1910,
        "workoutTypes": ["Weights", "Indoor Cycling", "Weights"],
        "workoutGapDays": 6,
        "workoutHoursPool": [7, 8, 17, 18, 17],
        "headline": "Massive collegiate muscle chassis (73.2 kg) — just strip the armor off.",
        "narrative": "At 1.88 m with an FFMI of 21.7 already under the hood, Devon already owns Bruce Wayne's lean mass. A clean 16 kg fat-loss phase will reveal an extraordinary Batman Begins physique and slash 23 min/night snoring.",
        "pillars": [
            {"pillar": "Leanness", "current": 31, "peak": 38, "target": 95, "detail": "26.2% BF (27.2 kg fat) vs 11.5% target"},
            {"pillar": "Lean Muscle", "current": 91, "peak": 93, "target": 96, "detail": "FFMI 21.7 (73.2 kg) — elite base!"},
            {"pillar": "Sleep & Deep", "current": 74, "peak": 85, "target": 95, "detail": "6.4h sleep · 23.5m snoring"},
            {"pillar": "Cardio & VO2", "current": 64, "peak": 71, "target": 92, "detail": "Sleep HR 58 · HRV 51 · VO2max 36"},
            {"pillar": "Consistency", "current": 78, "peak": 84, "target": 95, "detail": "7,800 steps · consistent morning lifter"},
        ],
        "diagnostics": [
            {"severity": "critical", "title": "Heavy Snoring & Airway Load", "metric": "23.5 min / night", "detail": "Neck & torso fat burden drives significant nightly snoring. Losing 10+ kg typically cuts apnea/snoring >60%.", "action": "Open Sleep Lab", "targetTab": "sleep"},
            {"severity": "critical", "title": "Elevated Visceral Fat", "metric": "Index 5.7 (>5.0)", "detail": "Highest metabolic risk marker on Body Scan; responds rapidly to a sustained -550 kcal deficit.", "action": "Inspect Body Scan", "targetTab": "body"},
            {"severity": "warning", "title": "16 kg Pure Fat Cut Needed", "metric": "26.2% → 11.5%", "detail": "Muscle retention is priority #1: hold 200g protein/day and keep heavy morning lifting locked in.", "action": "Simulate Cut", "targetTab": "body"},
            {"severity": "warning", "title": "VO2max Weight Drag", "metric": "36 mL/kg/min", "detail": "Simply shedding 15 kg of non-functional fat automatically boosts relative VO2max by ~15%.", "action": "Cardio Telemetry", "targetTab": "cardio"},
            {"severity": "warning", "title": "BMR Advantage (2,290 kcal)", "metric": "TDEE ~3,100 kcal", "detail": "Huge lean mass lets Devon cut comfortably on ~2,500 kcal/day without starvation.", "action": "Open Protocol", "targetTab": "protocol"},
            {"severity": "clinical", "title": "Sleep Apnea Screening", "metric": "Consider Home Study", "detail": "Given 23+ min nightly snoring at 104 kg, discuss a baseline sleep apnea screen with your physician.", "action": "Clinical Watchlist", "targetTab": "cardio"},
        ],
    },
    {
        "clientId": "elena-rostova",
        "seed": 404,
        "name": "Elena Rostova",
        "dob": "1984-05-21",
        "age": 42,
        "gender": "female",
        "heightM": 1.70,
        "archetype": "The Marathoner Adding Armor",
        "defaultBenchmark": "warriorLean",
        "arc": "improving",
        "volatility": 0.7,
        "histWeight": 60.2,
        "histBf": 24.4,
        "histMuscle": 43.2,
        "peakWeight": 61.0,
        "peakBf": 21.8,
        "peakMuscle": 45.1,
        "curWeight": 61.4,
        "curBf": 23.2,
        "curMuscle": 44.5,
        "boneMass": 2.6,
        "curVisceral": 2.1,
        "peakVisceral": 1.9,
        "curMetAge": 36,
        "peakMetAge": 34,
        "curVascAge": 35,
        "peakVascAge": 34,
        "curNerve": 82,
        "peakNerve": 86,
        "bmr": 1445,
        "ecw": 13.8,
        "icw": 19.6,
        "pwv": 6.2,
        "bpSys": 108,
        "bpDia": 68,
        "vo2max": 49,
        "curSleep": 7.1,
        "peakSleep": 7.6,
        "curDeep": 1.25,
        "peakDeep": 1.48,
        "sleepHr": 51,
        "hrv": 68,
        "curSnore": 0.4,
        "standingHr": 66,
        "bedHour": 22.6,
        "stepsAvg": 11400,
        "blackoutDays": 0,
        "totalWeighIns": 1640,
        "totalSleepNights": 1190,
        "totalActivities": 2210,
        "workoutTypes": ["Running", "Running", "Weights"],
        "workoutGapDays": 4,
        "workoutHoursPool": [6, 7, 7, 17, 18],
        "headline": "Elite aerobic & vascular engine — trade junk miles for lean muscle armor.",
        "narrative": "With a 49 VO2max, 51 bpm sleep HR, and 35-year Vascular Age, Elena is metabolically elite. Shifting 30% of running volume into progressive upper/lower hypertrophy unlocks sculpted athletic tone and longevity bone density.",
        "pillars": [
            {"pillar": "Leanness", "current": 74, "peak": 81, "target": 92, "detail": "23.2% BF vs 18.0% Warrior Lean target"},
            {"pillar": "Lean Muscle", "current": 64, "peak": 69, "target": 94, "detail": "FFMI 16.3 (44.5 kg) — add +3.5 kg lean"},
            {"pillar": "Sleep & Deep", "current": 89, "peak": 95, "target": 96, "detail": "7.1h sleep · 75m deep · HRV 68ms"},
            {"pillar": "Cardio & VO2", "current": 96, "peak": 98, "target": 98, "detail": "VO2max 49 · BP 108/68 · VA 35"},
            {"pillar": "Consistency", "current": 92, "peak": 95, "target": 96, "detail": "11,400 steps/day · 2,210 sessions"},
        ],
        "diagnostics": [
            {"severity": "warning", "title": "Upper-Body Muscle Deficit", "metric": "44.5 kg Muscle", "detail": "Endurance-heavy split left arms and upper torso under-stimulated. Add 3x progressive hypertrophy.", "action": "Inspect Body Scan", "targetTab": "body"},
            {"severity": "warning", "title": "Under-Fueling Protein", "metric": "Raise to 135g/day", "detail": "High step volume (11.4k/d) requires 2.0–2.2 g/kg protein and creatine 5g to accrue lean mass.", "action": "Open Protocol", "targetTab": "protocol"},
            {"severity": "clinical", "title": "Endurance Ferritin & Bone Check", "metric": "Bone 2.6 kg", "detail": "Routine ferritin, Vitamin D, and calcium check is smart for female distance runners transitioning to heavy lifting.", "action": "Clinical Watchlist", "targetTab": "cardio"},
        ],
    },
    {
        "clientId": "liam-chen",
        "seed": 505,
        "name": "Liam Chen",
        "dob": "1995-11-08",
        "age": 31,
        "gender": "male",
        "heightM": 1.76,
        "archetype": "The Near-Apex Optimizer",
        "defaultBenchmark": "americanPsycho",
        "arc": "improving",
        "volatility": 0.6,
        "histWeight": 81.4,
        "histBf": 18.1,
        "histMuscle": 63.1,
        "peakWeight": 77.6,
        "peakBf": 13.2,
        "peakMuscle": 64.2,
        "curWeight": 77.8,
        "curBf": 13.4,
        "curMuscle": 64.1,
        "boneMass": 3.2,
        "curVisceral": 2.5,
        "peakVisceral": 2.4,
        "curMetAge": 26,
        "peakMetAge": 25,
        "curVascAge": 27,
        "peakVascAge": 26,
        "curNerve": 84,
        "peakNerve": 86,
        "bmr": 1890,
        "ecw": 18.5,
        "icw": 27.6,
        "pwv": 6.0,
        "bpSys": 114,
        "bpDia": 72,
        "vo2max": 47,
        "curSleep": 7.4,
        "peakSleep": 7.7,
        "curDeep": 1.35,
        "peakDeep": 1.5,
        "sleepHr": 52,
        "hrv": 71,
        "curSnore": 0.8,
        "standingHr": 64,
        "bedHour": 22.8,
        "stepsAvg": 10400,
        "blackoutDays": 0,
        "totalWeighIns": 1480,
        "totalSleepNights": 910,
        "totalActivities": 1720,
        "workoutTypes": ["Weights", "Weights", "Indoor Cycling", "Running"],
        "workoutGapDays": 3,
        "workoutHoursPool": [7, 8, 17, 18],
        "headline": "Already 84/100 Bionic — 8 weeks from razor-sharp American Psycho definition.",
        "narrative": "Liam has nailed sleep (7.4h), HRV (71 ms), VO2max (47), and 10.4k daily steps. Only 2.5 kg of final subcutaneous fat separates him from sub-10.5% Patrick Bateman conditioning.",
        "pillars": [
            {"pillar": "Leanness", "current": 86, "peak": 88, "target": 96, "detail": "13.4% BF — just 2.9% from target"},
            {"pillar": "Lean Muscle", "current": 85, "peak": 86, "target": 95, "detail": "FFMI 21.7 (64.1 kg) — dense frame"},
            {"pillar": "Sleep & Deep", "current": 94, "peak": 97, "target": 97, "detail": "7.4h total / 81m deep · HRV 71ms"},
            {"pillar": "Cardio & VO2", "current": 91, "peak": 93, "target": 96, "detail": "VO2max 47 · BP 114/72 · VA 27"},
            {"pillar": "Consistency", "current": 93, "peak": 95, "target": 96, "detail": "10,400 steps/day · 4x/wk lifting"},
        ],
        "diagnostics": [
            {"severity": "warning", "title": "Final 2.5 kg Cut Precision", "metric": "13.4% → 10.5%", "detail": "Use a gentle -300 kcal deficit with 2.3 g/kg protein so hard-earned FFMI 21.7 stays locked in.", "action": "Simulate Final Cut", "targetTab": "body"},
            {"severity": "warning", "title": "Arm Symmetry Fine-Tune", "metric": "93% L/R Balance", "detail": "Include unilateral cable rows & single-arm lateral raises to equalize L/R arm lean mass.", "action": "Inspect Body Scan", "targetTab": "body"},
            {"severity": "clinical", "title": "Peak Optimization Labs", "metric": "All Markers Green", "detail": "Metabolic Age 26, Vascular Age 27, Nerve Score 84. Maintain annual ApoB & micronutrient check.", "action": "Clinical Watchlist", "targetTab": "cardio"},
        ],
    },
]


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    clients = [generate_client(s) for s in SPECS]
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"clients": clients}, f, indent=2)
    print(f"Generated {len(clients)} demo clients -> {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes)")
    for c in clients:
        s = c["snapshots"]["current"]
        print(f"  - {c['profile']['name']} ({c['profile']['age']}{c['profile']['gender'][0].upper()}, {c['profile']['heightM']}m): {s['weight']}kg @ {s['bfPct']}% BF | Muscle {s['muscleMass']}kg | FFMI {s['ffmi']} | Bionic {s['bionicScore']}")


if __name__ == "__main__":
    main()
