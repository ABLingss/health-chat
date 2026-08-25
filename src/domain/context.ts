import type { DailyCheckIn, DailyPlan, HealthProfile } from './types';

export interface HealthContext {
  contextVersion: 1;
  stableProfile: Pick<HealthProfile, 'goal' | 'ageBand' | 'sexAtBirth' | 'heightCm' | 'weightKg' | 'activityLevel' | 'trainingDaysPerWeek' | 'dietPattern' | 'allergies' | 'avoidedFoods' | 'hardHabit' | 'conditions' | 'takesPrescriptionMedicine' | 'pregnancyStatus' | 'injuries'>;
  today: DailyCheckIn;
  computed: DailyPlan['computed'];
  safety: DailyPlan['safety'];
}

export function buildHealthContext(profile: HealthProfile, today: DailyCheckIn, plan: DailyPlan): HealthContext {
  const { schemaVersion: _schemaVersion, updatedAt: _updatedAt, cloudAiConsent: _consent, ...stableProfile } = profile;
  return { contextVersion: 1, stableProfile, today, computed: plan.computed, safety: plan.safety };
}
