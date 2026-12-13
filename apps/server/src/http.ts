/** Small helpers for the Worker's JSON API. */

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Request bodies are small; anything bigger is refused unread. */
const MAX_BODY_BYTES = 4096;

/** The JSON body of a request as an object, or a ready error response. */
export async function readBody(request: Request): Promise<Record<string, unknown> | Response> {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) return json({ error: 'Too big.' }, 413);
  let text: string;
  try {
    text = await request.text();
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  // Content-Length can be missing (chunked uploads), so check the real size too.
  if (text.length > MAX_BODY_BYTES) return json({ error: 'Too big.' }, 413);
  try {
    const body = JSON.parse(text || '{}');
    return body && typeof body === 'object' && !Array.isArray(body) ? body : json({ error: 'Send a JSON object.' }, 400);
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
}

/** The bearer token from the Authorization header, if any. */
export const bearerToken = (request: Request) => request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
