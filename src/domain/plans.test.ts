import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { generateRulePlan, replaceAction } from './plans';
import { dailyPlanSchema } from './schemas';
import { emptyProfile, type DailyCheckIn } from './types';

const checkIn: DailyCheckIn = { date: '2026-08-25', sleepHours: 5.5, energy: 2, stress: 4, availableMinutes: 30 };

describe('daily rule plan', () => {
  it('always returns three traceable actions and lowers intensity after poor sleep', () => {
    const profile = { ...emptyProfile(), goal: 'energy' as const, ageBand: '25-34' as const, sexAtBirth: 'female' as const, heightCm: 165, weightKg: 62, activityLevel: 'light' as const, dietPattern: 'omnivore' as const };
    const plan = generateRulePlan(profile, checkIn, new Date('2026-08-25T08:00:00Z'));
    expect(v.safeParse(dailyPlanSchema, plan).success).toBe(true);
    expect(plan.actions).toHaveLength(3);
    expect(plan.actions.every((action) => action.evidenceRefs.length > 0)).toBe(true);
    expect(plan.actions.find((action) => action.kind === 'movement')?.title).toContain('轻松');
    expect(plan.actions.find((action) => action.kind === 'recovery')?.title).toContain('上床');
  });

  it('cycles replacement without changing action identity', () => {
    const plan = generateRulePlan(emptyProfile(), checkIn);
    const changed = replaceAction(plan, 'nutrition');
    expect(changed.actions[0]?.id).toBe('nutrition');
    expect(changed.actions[0]?.title).not.toBe(plan.actions[0]?.title);
  });

  it('keeps higher-risk plans deterministic and gentle', () => {
    const profile = { ...emptyProfile(), goal: 'fat_loss' as const, conditions: ['liver_disease'] };
    const plan = generateRulePlan(profile, checkIn);
    expect(plan.safety.mode).toBe('caution');
    expect(plan.computed.proteinTargetG).toBeNull();
    expect(plan.summary).toContain('安全');
  });
});
