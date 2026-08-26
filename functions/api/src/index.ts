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

const maxTokens = Number(process.env.DEEPSEEK_MAX_TOKENS ?? 8192);
const providerTimeoutMs = Number(process.env.DEEPSEEK_TIMEOUT_MS ?? 120_000);
const reasoningEffort = process.env.DEEPSEEK_REASONING_EFFORT ?? 'high';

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

function providerRequestBody(record: v.InferOutput<typeof apiRequestSchema>, stream: boolean) {
  return JSON.stringify({
    model: process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash',
    response_format: { type: 'json_object' },
    temperature: 0.3,
    max_tokens: maxTokens,
    thinking: { type: 'enabled' },
    reasoning_effort: reasoningEffort,
    stream,
    messages: [
      {
        role: 'system',
        content: '你是一般健康教育产品的中文编辑。只优化给定规则建议的表达，不诊断，不引入新数字、补剂剂量、治疗或新事实。必须返回 JSON：{summary:string,actions:[{id:"nutrition"|"movement"|"recovery",title:string,why:string,how:string}]}，三类各一条。保持具体、温和、简短。',
      },
      {
        role: 'user',
        content: JSON.stringify({ healthContext: record.healthContext, baselinePlan: record.baselinePlan }),
      },
    ],
  });
}

async function callProvider(record: v.InferOutput<typeof apiRequestSchema>, stream: boolean, signal: AbortSignal): Promise<Response> {
  return fetch(`${process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com'}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, 'content-type': 'application/json' },
    body: providerRequestBody(record, stream),
    signal,
  });
}

function validateCandidate(baseline: DailyPlan, copy: v.InferOutput<typeof aiCopySchema>): DailyPlan | null {
  if (new Set(copy.actions.map((action) => action.id)).size !== 3) return null;
  const candidate = mergeSafeCopy(baseline, copy);
  return v.safeParse(dailyPlanSchema, candidate).success ? candidate : null;
}

function sseResponse(stream: ReadableStream) {
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function streamPlan(baseline: DailyPlan, record: v.InferOutput<typeof apiRequestSchema>, cacheKey: string, allowProvider = true): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const finish = () => { try { controller.close(); } catch { /* client already gone */ } };
      try {
        const cached = cache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          send('done', cached.plan);
          finish();
          return;
        }
        if (!allowProvider) {
          send('done', baseline);
          finish();
          return;
        }
        const controllerAbort = new AbortController();
        const timeout = setTimeout(() => controllerAbort.abort(), providerTimeoutMs);
        let content = '';
        try {
          const providerResponse = await callProvider(record, true, controllerAbort.signal);
          if (!providerResponse.ok || !providerResponse.body) {
            send('fallback', baseline);
            finish();
            return;
          }
          const reader = providerResponse.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let newline;
            while ((newline = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, newline).trim();
              buffer = buffer.slice(newline + 1);
              if (!line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (data === '[DONE]') continue;
              let chunk: { choices?: Array<{ delta?: { reasoning_content?: string; content?: string } }> };
              try { chunk = JSON.parse(data); } catch { continue; }
              const delta = chunk.choices?.[0]?.delta;
              if (!delta) continue;
              if (delta.reasoning_content) send('reasoning', { text: delta.reasoning_content });
              if (delta.content) {
                content += delta.content;
                send('delta', { text: delta.content });
              }
            }
          }
          let copy: v.InferOutput<typeof aiCopySchema> | null = null;
          try {
            const parsed = parseProviderContent(content);
            const result = v.safeParse(aiCopySchema, parsed);
            copy = result.success ? result.output : null;
          } catch { copy = null; }
          const candidate = copy ? validateCandidate(baseline, copy) : null;
          if (candidate) {
            cache.set(cacheKey, { expiresAt: Date.now() + 86_400_000, plan: candidate });
            send('done', candidate);
          } else {
            send('fallback', baseline);
          }
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        send('fallback', baseline);
      }
      finish();
    },
  });
  return sseResponse(stream);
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

  const bodyText = JSON.stringify(raw);
  if (bodyText.length > 48_000) return json({ error: 'payload_too_large' }, 413);
  const cacheKey = createHash('sha256').update(`${baseline.date}:${bodyText}`).digest('hex');
  const isStream = (request.headers.get('accept') ?? '').includes('text/event-stream');

  // High-risk profiles stay entirely deterministic: the model never gets their health context.
  if (baseline.safety.mode === 'caution') {
    return isStream ? streamPlan(baseline, record, cacheKey, false) : json(baseline);
  }

  if (isStream) return streamPlan(baseline, record, cacheKey);

  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return json(cached.plan);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);
  try {
    const providerResponse = await callProvider(record, false, controller.signal);
    if (!providerResponse.ok) return json(baseline);
    const providerJson = await providerResponse.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = providerJson.choices?.[0]?.message?.content;
    if (!content) return json(baseline);
    const copyResult = v.safeParse(aiCopySchema, parseProviderContent(content));
    if (!copyResult.success) return json(baseline);
    const candidate = validateCandidate(baseline, copyResult.output);
    if (!candidate) return json(baseline);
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
