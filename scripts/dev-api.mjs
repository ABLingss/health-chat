// 本地运行云函数，供 `npm run dev` 的页面调用。用法：node --env-file=.env scripts/dev-api.mjs
import { Readable } from 'node:stream';
import { createServer } from 'node:http';
import { handleRequest } from '../functions/api/dist/index.mjs';

const port = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  console.error(`[dev-api] ${req.method} ${req.url}`);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(`http://127.0.0.1:${port}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
  });
  try {
    const response = await handleRequest(request, req.socket.remoteAddress ?? 'unknown');
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: String(error) }));
  }
}).listen(port, () => console.log(`cloud function ready at http://127.0.0.1:${port}/v1/daily-plan`));
