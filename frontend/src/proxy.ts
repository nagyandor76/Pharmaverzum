import { NextResponse, type NextRequest } from "next/server";

/**
 * A böngésző a saját originjén hívja az /api/* végpontokat; ezeket futásidőben
 * továbbítjuk a C# API-hoz (a next.config rewrites build időben rögzülne).
 */
export function proxy(request: NextRequest) {
  const target = new URL(
    request.nextUrl.pathname + request.nextUrl.search,
    process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5080",
  );
  return NextResponse.rewrite(target);
}

export const config = {
  matcher: "/api/:path*",
};
