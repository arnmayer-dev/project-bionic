/**
 * Verified Reference-Population Norms & Percentile Engine
 *
 * Sources:
 * - Body Fat % & FFMI quantiles by sex/age: NHANES (CDC DXA reference tables, Kelly et al. / Schutz et al.)
 * - Relative Fat Mass (RFM) body-fat estimation from height + waist: Woolcott & Bergman (2018, Scientific Reports)
 * - VO2max percentiles by sex/age: FRIEND Registry / Cooper Institute (ACSM Guidelines)
 * - Waist-to-Height Ratio (WHtR): NICE / WHO cardiometabolic thresholds (<0.50 optimal)
 */

export type BiologicalSex = 'male' | 'female';

export interface PercentileResult {
  metric: string;
  valueText: string;
  percentile: number; // 1..99 (higher = healthier / better rank vs age- & sex-matched peers!)
  topPercent: number; // 100 - percentile (e.g. "Top 18%")
  tier: 'Elite' | 'Strong' | 'Above Avg' | 'Average' | 'Priority';
  peerMedianText: string;
  note: string;
}

export interface PopulationBaselineAssessment {
  overallHealthPercentile: number;
  summaryHeadline: string;
  metrics: PercentileResult[];
  estimatedBfFromRfm: number | null;
  waistToHeightRatio: number | null;
}

/**
 * Woolcott & Bergman (2018) Relative Fat Mass (RFM) formula.
 * Validated against NHANES DXA across diverse adult heights & ages.
 */
export function estimateBodyFatRFM(
  sex: BiologicalSex,
  heightCm: number,
  waistCm: number
): number | null {
  if (heightCm < 120 || heightCm > 230 || waistCm < 45 || waistCm > 180) return null;
  const base = sex === 'female' ? 76 : 64;
  const rfm = base - 20 * (heightCm / waistCm);
  return Math.max(5, Math.min(58, Number(rfm.toFixed(1))));
}

type AgeBand = '20s' | '30s' | '40s' | '50s' | '60plus';

function getAgeBand(age: number): AgeBand {
  if (age < 30) return '20s';
  if (age < 40) return '30s';
  if (age < 50) return '40s';
  if (age < 60) return '50s';
  return '60plus';
}

/**
 * Piecewise-linear interpolation along reference quantiles [p10, p25, p50, p75, p90].
 * If `lowerIsBetter` is true (e.g., body fat %, WHtR), the array is ordered best->worst (low->high)
 * and returned percentile is 1..99 where 99 = leanest/best.
 */
function interpolatePercentile(
  val: number,
  quantiles: [number, number, number, number, number],
  lowerIsBetter: boolean
): number {
  const pcts = lowerIsBetter ? [90, 75, 50, 25, 10] : [10, 25, 50, 75, 90];

  if (val <= quantiles[0]) {
    if (lowerIsBetter) {
      const extra = ((quantiles[0] - val) / Math.max(1, quantiles[1] - quantiles[0])) * 8;
      return Math.min(99, Math.round(90 + extra));
    }
    const extra = ((quantiles[0] - val) / Math.max(1, quantiles[1] - quantiles[0])) * 8;
    return Math.max(1, Math.round(10 - extra));
  }

  if (val >= quantiles[4]) {
    if (lowerIsBetter) {
      const extra = ((val - quantiles[4]) / Math.max(1, quantiles[4] - quantiles[3])) * 8;
      return Math.max(1, Math.round(10 - extra));
    }
    const extra = ((val - quantiles[4]) / Math.max(1, quantiles[4] - quantiles[3])) * 8;
    return Math.min(99, Math.round(90 + extra));
  }

  for (let i = 0; i < 4; i++) {
    const lo = quantiles[i];
    const hi = quantiles[i + 1];
    if (val >= lo && val <= hi) {
      const frac = hi === lo ? 0.5 : (val - lo) / (hi - lo);
      return Math.round(pcts[i] + frac * (pcts[i + 1] - pcts[i]));
    }
  }
  return 50;
}

function tierFromPercentile(p: number): PercentileResult['tier'] {
  if (p >= 85) return 'Elite';
  if (p >= 68) return 'Strong';
  if (p >= 50) return 'Above Avg';
  if (p >= 30) return 'Average';
  return 'Priority';
}

// NHANES Body Fat % quantiles [p10(leanest), p25, p50(median), p75, p90(highest)]
const BF_NORMS: Record<BiologicalSex, Record<AgeBand, [number, number, number, number, number]>> = {
  male: {
    '20s': [13.5, 17.5, 22.0, 27.0, 32.0],
    '30s': [15.5, 19.5, 24.0, 28.5, 33.5],
    '40s': [17.0, 21.0, 25.5, 30.0, 34.5],
    '50s': [18.5, 22.5, 26.8, 31.2, 35.8],
    '60plus': [19.5, 23.5, 28.0, 32.5, 37.0],
  },
  female: {
    '20s': [22.0, 26.5, 32.0, 37.5, 43.0],
    '30s': [23.5, 28.0, 33.5, 39.0, 44.5],
    '40s': [25.0, 29.8, 35.2, 40.8, 46.0],
    '50s': [26.8, 31.5, 37.2, 42.5, 47.5],
    '60plus': [27.5, 32.5, 38.0, 43.2, 48.2],
  },
};

// Schutz / NHANES FFMI quantiles [p10(lowest), p25, p50(median), p75, p90(highest)]
const FFMI_NORMS: Record<BiologicalSex, Record<AgeBand, [number, number, number, number, number]>> = {
  male: {
    '20s': [17.2, 18.4, 19.6, 20.9, 22.2],
    '30s': [17.3, 18.5, 19.7, 21.0, 22.3],
    '40s': [17.1, 18.3, 19.5, 20.8, 22.0],
    '50s': [16.8, 17.9, 19.1, 20.3, 21.6],
    '60plus': [16.2, 17.3, 18.5, 19.7, 21.0],
  },
  female: {
    '20s': [13.6, 14.5, 15.5, 16.6, 17.7],
    '30s': [13.6, 14.5, 15.6, 16.7, 17.8],
    '40s': [13.5, 14.4, 15.4, 16.5, 17.6],
    '50s': [13.2, 14.1, 15.1, 16.2, 17.3],
    '60plus': [12.8, 13.7, 14.7, 15.8, 16.9],
  },
};

// FRIEND / Cooper Institute VO2max quantiles [p10, p25, p50, p75, p90] (mL/kg/min)
const VO2_NORMS: Record<BiologicalSex, Record<AgeBand, [number, number, number, number, number]>> = {
  male: {
    '20s': [35, 40, 45, 51, 56],
    '30s': [33, 37, 42, 47, 52],
    '40s': [30, 34, 39, 44, 49],
    '50s': [26, 30, 35, 40, 45],
    '60plus': [22, 26, 31, 36, 41],
  },
  female: {
    '20s': [28, 32, 37, 42, 47],
    '30s': [26, 30, 35, 40, 45],
    '40s': [24, 28, 32, 37, 42],
    '50s': [21, 25, 29, 34, 39],
    '60plus': [19, 22, 26, 30, 35],
  },
};

// Waist-to-Height Ratio quantiles [p10(leanest), p25, p50, p75, p90]
const WHTR_NORMS: [number, number, number, number, number] = [0.44, 0.48, 0.53, 0.59, 0.65];

export function computeBodyFatPercentile(sex: BiologicalSex, age: number, bfPct: number): number {
  const band = getAgeBand(age);
  return interpolatePercentile(bfPct, BF_NORMS[sex][band], true);
}

export function computeFfmiPercentile(sex: BiologicalSex, age: number, ffmi: number): number {
  const band = getAgeBand(age);
  return interpolatePercentile(ffmi, FFMI_NORMS[sex][band], false);
}

export function computePopulationComparison(input: {
  sex: BiologicalSex;
  age: number;
  heightM: number;
  weightKg: number;
  bfPct?: number | null;
  waistCm?: number | null;
  vo2max?: number | null;
  bpSystolic?: number | null;
  bpDiastolic?: number | null;
}): PopulationBaselineAssessment {
  const band = getAgeBand(input.age);
  const heightCm = input.heightM * 100;
  const rfm = input.waistCm ? estimateBodyFatRFM(input.sex, heightCm, input.waistCm) : null;
  const effectiveBf = input.bfPct && input.bfPct > 4 ? input.bfPct : rfm;
  const whtr = input.waistCm ? Number((input.waistCm / heightCm).toFixed(2)) : null;

  const metrics: PercentileResult[] = [];

  if (effectiveBf !== null && effectiveBf !== undefined) {
    const bfPctile = computeBodyFatPercentile(input.sex, input.age, effectiveBf);
    const ffm = input.weightKg * (1 - effectiveBf / 100);
    const ffmi = Number((ffm / input.heightM ** 2).toFixed(1));
    const ffmiPctile = computeFfmiPercentile(input.sex, input.age, ffmi);

    metrics.push({
      metric: 'Body Fat %',
      valueText: `${effectiveBf.toFixed(1)}%`,
      percentile: bfPctile,
      topPercent: Math.max(1, 100 - bfPctile),
      tier: tierFromPercentile(bfPctile),
      peerMedianText: `Age median ${BF_NORMS[input.sex][band][2]}%`,
      note:
        bfPctile >= 75
          ? 'Leaner than 3 in 4 peers your age.'
          : 'Fat loss here unlocks the fastest visual & metabolic upgrade.',
    });

    metrics.push({
      metric: 'Lean Muscle (FFMI)',
      valueText: `${ffmi.toFixed(1)}`,
      percentile: ffmiPctile,
      topPercent: Math.max(1, 100 - ffmiPctile),
      tier: tierFromPercentile(ffmiPctile),
      peerMedianText: `Age median ${FFMI_NORMS[input.sex][band][2]}`,
      note:
        ffmiPctile >= 70
          ? 'Strong lean foundation — cutting fat will reveal real definition.'
          : 'Progressive strength training + high protein will add crisp athletic shape.',
    });
  }

  if (whtr !== null) {
    const whtrPctile = interpolatePercentile(whtr, WHTR_NORMS, true);
    metrics.push({
      metric: 'Waist-to-Height',
      valueText: `${whtr.toFixed(2)}`,
      percentile: whtrPctile,
      topPercent: Math.max(1, 100 - whtrPctile),
      tier: tierFromPercentile(whtrPctile),
      peerMedianText: 'Optimal < 0.50',
      note:
        whtr < 0.5
          ? 'Inside the clinical longevity zone (<0.50).'
          : 'Bringing waist below half your height strongly cuts visceral risk.',
    });
  }

  if (input.vo2max && input.vo2max >= 15) {
    const vo2Pctile = interpolatePercentile(input.vo2max, VO2_NORMS[input.sex][band], false);
    metrics.push({
      metric: 'Cardio Fitness (VO2max)',
      valueText: `${input.vo2max} mL/kg`,
      percentile: vo2Pctile,
      topPercent: Math.max(1, 100 - vo2Pctile),
      tier: tierFromPercentile(vo2Pctile),
      peerMedianText: `Age median ${VO2_NORMS[input.sex][band][2]}`,
      note:
        vo2Pctile >= 75
          ? 'Top-quartile aerobic longevity reserve.'
          : '2× Zone 2 + 1× 4×4 intervals rapidly lifts VO2max.',
    });
  }

  if (input.bpSystolic && input.bpDiastolic) {
    const bpPctile =
      input.bpSystolic <= 118 && input.bpDiastolic <= 78
        ? 88
        : input.bpSystolic <= 125 && input.bpDiastolic <= 82
          ? 72
          : input.bpSystolic <= 135 && input.bpDiastolic <= 88
            ? 45
            : 22;
    metrics.push({
      metric: 'Blood Pressure',
      valueText: `${Math.round(input.bpSystolic)}/${Math.round(input.bpDiastolic)}`,
      percentile: bpPctile,
      topPercent: Math.max(1, 100 - bpPctile),
      tier: tierFromPercentile(bpPctile),
      peerMedianText: 'Optimal < 120/80',
      note: bpPctile >= 70 ? 'Healthy vascular baseline.' : 'Elevated — monitor with Hilo / GP.',
    });
  }

  const overallHealthPercentile =
    metrics.length > 0
      ? Math.round(metrics.reduce((s, m) => s + m.percentile, 0) / metrics.length)
      : 50;

  const summaryHeadline =
    overallHealthPercentile >= 78
      ? `Strong baseline — already ahead of ${overallHealthPercentile}% of age-matched peers.`
      : overallHealthPercentile >= 55
        ? `Solid starting point (${overallHealthPercentile}th percentile) with clear upside to reach top 10%.`
        : `High-upside baseline (${overallHealthPercentile}th percentile) — structured consistency will transform both look and longevity.`;

  return {
    overallHealthPercentile,
    summaryHeadline,
    metrics,
    estimatedBfFromRfm: rfm,
    waistToHeightRatio: whtr,
  };
}
