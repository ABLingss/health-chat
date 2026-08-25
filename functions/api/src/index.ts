import * as v from 'valibot';
import { createHash } from 'node:crypto';
import { dailyPlanSchema, healthContextSchema } from '../../../src/domain/schemas';
import type { DailyPlan } from '../../../src/domain/types';

const aiCopySchema = v.strictObject({
  summary: v.pipe(v.string(), v.maxLength(120)),
  actions: v.pipe(v.array(v.strictObject({
    id: v.picklist(['nutrition', 'movement', 'recovery']),
    title: v.pipe(v.string(), v.maxLength(80)),
    why: v.pipe(v.string(), v.maxLength(180)),
    how: v.pipe(v.string(), v.maxLength(240)),
  })), v.length(3)),
});

const apiRequestSchema = v.strictObject({
  contextVersion: v.literal(1),
  promptVersion: v.literal('mvp-1'),
  locale: v.literal('zh-CN'),
  healthContext: healthContextSchema,
  baselinePlan: dailyPlanSchema,
});

interface CloudEvent {
  httpMethod?: string;
  path?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext?: { identity?: { sourceIp?: string } };
}

const cache = new Map<string, { expiresAt: number; plan: DailyPlan }>();
const rateWindows = new Map<string, { startedAt: number; count: number }>();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function allowed(ip: string) {
  const now = Date.now();
  const current = rateWindows.get(ip);
  if (!current || now - current.startedAt > 60_000) {
    rateWindows.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= 8;
}

function parseProviderContent(content: string): unknown {
  const trimmed = content.trim().replace(/^```json\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(trimmed);
}

function mergeSafeCopy(baseline: DailyPlan, copy: v.InferOutput<typeof aiCopySchema>): DailyPlan {
  return {
    ...baseline,
    source: 'ai',
    summary: copy.summary,
    actions: baseline.actions.map((action) => {
      const next = copy.actions.find((candidate) => candidate.id === action.id);
      return next ? { ...action, title: next.title, why: next.why, how: next.how } : action;
    }),
  };
}

export async function handleRequest(request: Request, sourceIp = 'unknown'): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== 'POST' || !url.pathname.endsWith('/v1/daily-plan')) return json({ error: 'not_found' }, 404);
  if (!allowed(sourceIp)) return json({ error: 'rate_limited' }, 429);
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 48_000) return json({ error: 'payload_too_large' }, 413);

  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return json({ error: 'provider_not_configured' }, 503);

  let raw: unknown;
  try { raw = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const requestResult = v.safeParse(apiRequestSchema, raw);
  if (!requestResult.success) return json({ error: 'invalid_request' }, 400);
  const record = requestResult.output;
  const baseline = record.baselinePlan as DailyPlan;

  // High-risk profiles stay entirely deterministic: the model never gets their health context.
  if (baseline.safety.mode === 'caution') return json(baseline);

  const bodyText = JSON.stringify(raw);
  if (bodyText.length > 48_000) return json({ error: 'payload_too_large' }, 413);
  const cacheKey = createHash('sha256').update(`${baseline.date}:${bodyText}`).digest('hex');
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return json(cached.plan);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const providerResponse = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com'}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL ?? 'deepseek-chat',
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 900,
        messages: [
          {
            role: 'system',
            content: '你是一般健康教育产品的中文编辑。只优化给定规则建议的表达，不诊断，不引入新数字、补剂剂量、治疗或新事实。必须返回 JSON：{summary:string,actions:[{id:"nutrition"|"movement"|"recovery",title:string,why:string,how:string}]}，三类各一条。保持具体、温和、简短。',
          },
          {
            role: 'user',
            content: JSON.stringify({ healthContext: record.healthContext, baselinePlan: baseline }),
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!providerResponse.ok) return json(baseline);
    const providerJson = await providerResponse.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = providerJson.choices?.[0]?.message?.content;
    if (!content) return json(baseline);
    const copyResult = v.safeParse(aiCopySchema, parseProviderContent(content));
    if (!copyResult.success || new Set(copyResult.output.actions.map((action) => action.id)).size !== 3) return json(baseline);
    const candidate = mergeSafeCopy(baseline, copyResult.output);
    const finalResult = v.safeParse(dailyPlanSchema, candidate);
    if (!finalResult.success) return json(baseline);
    cache.set(cacheKey, { expiresAt: Date.now() + 86_400_000, plan: candidate });
    return json(candidate);
  } catch {
    return json(baseline);
  } finally {
    clearTimeout(timeout);
  }
}

export async function handler(event: CloudEvent) {
  const method = event.httpMethod ?? 'GET';
  const path = event.path ?? '/';
  const headers = new Headers();
  for (const [key, value] of Object.entries(event.headers ?? {})) if (value !== undefined) headers.set(key, value);
  const body = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body) : undefined;
  const request = new Request(`https://health-chat.local${path}`, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body });
  const response = await handleRequest(request, event.requestContext?.identity?.sourceIp ?? 'unknown');
  return { statusCode: response.status, headers: Object.fromEntries(response.headers.entries()), body: await response.text() };
}

export default handler;
