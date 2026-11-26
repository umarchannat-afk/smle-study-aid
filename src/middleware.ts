import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";

/** Redirect signed-out visitors away from app pages. Entitlements are checked again server-side per page/route. */
export async function middleware(req: NextRequest) {
  const ok = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!ok) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/lectures/:path*", "/upload/:path*", "/revision/:path*", "/atlas/:path*", "/games/:path*", "/keywords/:path*", "/flashcards/:path*", "/qbank/:path*", "/clinical/:path*", "/tutor/:path*", "/weaknesses/:path*", "/smle/:path*", "/progress/:path*", "/settings/:path*", "/admin/:path*", "/onboarding/:path*"],
};
