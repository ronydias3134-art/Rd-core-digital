import { NextRequest, NextResponse } from "next/server";

export const config = {
  matcher: ["/enzo", "/enzo/:path*", "/api/proxy-enzo", "/api/proxy-enzo/:path*"],
};

function unauthorizedResponse(): NextResponse {
  return new NextResponse("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Comando RD Enzo", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

function parseBasicAuth(
  authHeader: string | null
): { user: string; pass: string } | null {
  if (!authHeader) return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "basic") {
    return null;
  }

  try {
    const decoded = atob(parts[1]);
    const colonIndex = decoded.indexOf(":");
    if (colonIndex === -1) return null;
    const user = decoded.slice(0, colonIndex);
    const pass = decoded.slice(colonIndex + 1);
    return { user, pass };
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const expectedUser = process.env.ADMIN_USER?.trim();
  const expectedPass = process.env.ADMIN_PASSWORD?.trim();

  if (!expectedUser || !expectedPass) {
    return new NextResponse("Server auth configuration missing", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const credentials = parseBasicAuth(req.headers.get("authorization"));
  if (!credentials) {
    return unauthorizedResponse();
  }

  if (credentials.user !== expectedUser || credentials.pass !== expectedPass) {
    return unauthorizedResponse();
  }

  return NextResponse.next();
}
