import { createServerApi } from '../worker/server-api.mjs';
const api = createServerApi(process.env);
export default async function handler(req, res) {
  const host = req.headers.host;
  const body = req.method === 'POST' ? JSON.stringify(req.body) : undefined;
  if (body && Buffer.byteLength(body) > 2048) { res.status(413).end(); return; }
  const response = await api(new Request(`https://${host}${req.url}`, { method: req.method, headers: req.headers, ...(body ? { body } : {}) }));
  if (!response) { res.status(404).end(); return; }
  res.status(response.status);
  for (const [key, value] of response.headers) res.setHeader(key, value);
  res.end(Buffer.from(await response.arrayBuffer()));
}
