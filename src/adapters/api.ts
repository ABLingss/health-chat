import * as v from 'valibot';
import { buildHealthContext } from '../domain/context';
import { dailyPlanSchema } from '../domain/schemas';
import type { DailyCheckIn, DailyPlan, HealthProfile } from '../domain/types';

export async function enhancePlanWithAi(profile: HealthProfile, checkIn: DailyCheckIn, baselinePlan: DailyPlan): Promise<DailyPlan> {
  if (!profile.cloudAiConsent) return baselinePlan;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch('/v1/daily-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contextVersion: 1,
        promptVersion: 'mvp-1',
        locale: 'zh-CN',
        healthContext: buildHealthContext(profile, checkIn, baselinePlan),
        baselinePlan,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return baselinePlan;
    const parsed = v.safeParse(dailyPlanSchema, await response.json());
    if (!parsed.success) return baselinePlan;
    const candidate = parsed.output as DailyPlan;
    if (candidate.date !== baselinePlan.date || candidate.safety.mode !== baselinePlan.safety.mode) return baselinePlan;
    if (candidate.actions.some((action) => action.evidenceRefs.length === 0)) return baselinePlan;
    return candidate;
  } catch {
    return baselinePlan;
  } finally {
    window.clearTimeout(timeout);
  }
}
