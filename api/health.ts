import type { IncomingMessage, ServerResponse } from 'http';
import { isGeminiConfigured } from './_lib/aiAnalyze.js';

type ServerlessRequest = IncomingMessage & { method?: string };
type ServerlessResponse = ServerResponse & {
  status?: (code: number) => ServerlessResponse;
  json?: (payload: unknown) => ServerlessResponse | void;
};

function sendJson(res: ServerlessResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed. Use GET /api/health.' });
    return;
  }

  sendJson(res, 200, { ok: true, aiConfigured: isGeminiConfigured() });
}
