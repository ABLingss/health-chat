import * as v from 'valibot';
import { buildHealthContext } from '../domain/context';
import { dailyPlanSchema } from '../domain/schemas';
import type { DailyCheckIn, DailyPlan, HealthProfile } from '../domain/types';

export interface AiStreamEvent { type: 'reasoning' | 'delta'; text: string; }

function acceptPlan(baselinePlan: DailyPlan, candidate: DailyPlan): DailyPlan | null {
  if (candidate.date !== baselinePlan.date || candidate.safety.mode !== baselinePlan.safety.mode) return null;
  if (candidate.actions.some((action) => action.evidenceRefs.length === 0)) return null;
  return candidate;
}

async function consumeSse(
  body: ReadableStream<Uint8Array>,
  baselinePlan: DailyPlan,
  onStream?: (event: AiStreamEvent) => void,
): Promise<DailyPlan> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = 'message';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separator;
    while ((separator = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue;
      if (eventName === 'reasoning' || eventName === 'delta') {
        try {
          const { text } = JSON.parse(data) as { text?: string };
          if (text) onStream?.({ type: eventName, text });
        } catch { /* ignore malformed chunk */ }
      } else if (eventName === 'done') {
        try {
          const parsed = v.safeParse(dailyPlanSchema, JSON.parse(data));
          if (parsed.success) {
            const candidate = parsed.output as DailyPlan;
            if (acceptPlan(baselinePlan, candidate)) return candidate;
          }
        } catch { /* fall through to baseline */ }
        return baselinePlan;
      } else if (eventName === 'fallback') {
        return baselinePlan;
      }
    }
  }
  return baselinePlan;
}

export async function enhancePlanWithAi(
  profile: HealthProfile,
  checkIn: DailyCheckIn,
  baselinePlan: DailyPlan,
  onStream?: (event: AiStreamEvent) => void,
): Promise<DailyPlan> {
  if (!profile.cloudAiConsent) return baselinePlan;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 120_000);

  try {
    const response = await fetch('/v1/daily-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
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
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('text/event-stream') && response.body) {
      return consumeSse(response.body, baselinePlan, onStream);
    }
    const parsed = v.safeParse(dailyPlanSchema, await response.json());
    if (!parsed.success) return baselinePlan;
    const candidate = parsed.output as DailyPlan;
    return acceptPlan(baselinePlan, candidate) ?? baselinePlan;
  } catch {
    return baselinePlan;
  } finally {
    window.clearTimeout(timeout);
  }
}
