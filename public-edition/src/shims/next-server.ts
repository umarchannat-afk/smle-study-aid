/** next/server and next/headers: plain web responses, no cookies. */
export const NextResponse = {
  json: (data: unknown, init?: ResponseInit) => Response.json(data, init),
  redirect: (url: string | URL, status = 302) => new Response(null, { status, headers: { location: String(url) } }),
};
export type NextResponse = Response;
export const cookies = async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined });
export const headers = async () => new Headers();
