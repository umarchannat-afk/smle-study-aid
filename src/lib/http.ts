import { NextResponse } from "next/server";
/** JSON helpers without session imports (usable by public routes and unit tests). */
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
export const err = (status: number, error: string, extra: object = {}) => json({ error, ...extra }, status);
