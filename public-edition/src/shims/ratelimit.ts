/** Rate limits protect a shared server. Here every student has the app to themselves; Google's own limits apply. */
export const clientIp = () => "local";
export const limited = () => null;
export const resetRateLimits = () => undefined;
