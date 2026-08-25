import type { ComputedHealth, HealthProfile, SafetyResult } from './types';

const ageMidpoints: Record<NonNullable<HealthProfile['ageBand']>, number> = {
  '18-24': 21,
  '25-34': 30,
  '35-44': 40,
  '45-54': 50,
  '55-64': 60,
  '65+': 68,
};

const activityFactors: Record<NonNullable<HealthProfile['activityLevel']>, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
};

const roundedRange = (low: number, high: number, step = 10): [number, number] => [
  Math.round(low / step) * step,
  Math.round(high / step) * step,
];

export function calculateHealth(profile: HealthProfile, safety: SafetyResult): ComputedHealth {
  const { heightCm, weightKg, ageBand, sexAtBirth, activityLevel, goal } = profile;
  const bmi = heightCm && weightKg
    ? Math.round((weightKg / ((heightCm / 100) ** 2)) * 10) / 10
    : null;

  const bmr = heightCm && weightKg && ageBand && sexAtBirth
    ? 10 * weightKg + 6.25 * heightCm - 5 * ageMidpoints[ageBand] + (sexAtBirth === 'male' ? 5 : -161)
    : null;
  const bmrKcal = bmr ? Math.round(bmr) : null;
  const tdeeKcal = bmr && activityLevel ? Math.round(bmr * activityFactors[activityLevel]) : null;

  let calorieTarget: [number, number] | null = null;
  const nutritionTargetsRestricted = safety.flags.some((flag) => ['kidney_or_liver', 'eating_disorder', 'pregnancy'].includes(flag));
  if (tdeeKcal && !nutritionTargetsRestricted) {
    if (goal === 'fat_loss' && safety.mode === 'general_wellness') {
      calorieTarget = roundedRange(Math.max(1200, tdeeKcal - 450), Math.max(1350, tdeeKcal - 250), 50);
    } else if (goal === 'muscle_gain' && safety.mode === 'general_wellness') {
      calorieTarget = roundedRange(tdeeKcal + 150, tdeeKcal + 300, 50);
    } else {
      calorieTarget = roundedRange(tdeeKcal - 100, tdeeKcal + 100, 50);
    }
  }

  let proteinTargetG: [number, number] | null = null;
  if (weightKg && !nutritionTargetsRestricted) {
    const multiplier: [number, number] = goal === 'fat_loss' || goal === 'muscle_gain' ? [1.6, 2] : [1.2, 1.6];
    proteinTargetG = roundedRange(weightKg * multiplier[0], weightKg * multiplier[1], 5);
  }

  return { bmi, bmrKcal, tdeeKcal, calorieTarget, proteinTargetG };
}
