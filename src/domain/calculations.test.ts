import { describe, expect, it } from 'vitest';
import { calculateHealth } from './calculations';
import { evaluateSafety } from './safety';
import { emptyProfile } from './types';

describe('calculateHealth', () => {
  it('calculates deterministic body and target ranges', () => {
    const profile = { ...emptyProfile(), goal: 'fat_loss' as const, ageBand: '25-34' as const, sexAtBirth: 'female' as const, heightCm: 165, weightKg: 62, activityLevel: 'moderate' as const };
    const result = calculateHealth(profile, evaluateSafety(profile));
    expect(result.bmi).toBe(22.8);
    expect(result.bmrKcal).toBe(1340);
    expect(result.tdeeKcal).toBe(2077);
    expect(result.calorieTarget).toEqual([1650, 1850]);
    expect(result.proteinTargetG).toEqual([100, 125]);
  });

  it('preserves unknown values instead of inventing estimates', () => {
    expect(calculateHealth(emptyProfile(), evaluateSafety(emptyProfile()))).toEqual({ bmi: null, bmrKcal: null, tdeeKcal: null, calorieTarget: null, proteinTargetG: null });
  });
});
