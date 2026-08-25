import { describe, expect, it } from 'vitest';
import { calculateHealth } from './calculations';
import { evaluateSafety } from './safety';
import { emptyProfile } from './types';

describe('evaluateSafety', () => {
  it('disables aggressive targets for higher-risk answers', () => {
    const profile = { ...emptyProfile(), goal: 'fat_loss' as const, ageBand: '35-44' as const, sexAtBirth: 'male' as const, heightCm: 178, weightKg: 88, activityLevel: 'moderate' as const, conditions: ['kidney_disease'], takesPrescriptionMedicine: true };
    const safety = evaluateSafety(profile);
    const computed = calculateHealth(profile, safety);
    expect(safety.mode).toBe('caution');
    expect(safety.flags).toContain('kidney_or_liver');
    expect(computed.proteinTargetG).toBeNull();
    expect(computed.calorieTarget).toBeNull();
  });

  it('does not expose generic nutrition targets for pregnancy or eating-disorder risk', () => {
    const base = { ...emptyProfile(), ageBand: '25-34' as const, sexAtBirth: 'female' as const, heightCm: 165, weightKg: 62, activityLevel: 'light' as const };
    for (const profile of [{ ...base, pregnancyStatus: 'pregnant' as const }, { ...base, conditions: ['eating_disorder'] }]) {
      const computed = calculateHealth(profile, evaluateSafety(profile));
      expect(computed.calorieTarget).toBeNull();
      expect(computed.proteinTargetG).toBeNull();
    }
  });
});
