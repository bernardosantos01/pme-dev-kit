import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtro rápido: sem cookie de sessão, vai para o login com um redirect HTTP normal.
 * A validação a sério (sessão válida, utilizador ativo, permissões) é feita no servidor em cada página e ação.
 */
export function proxy(request: NextRequest) {
  const temSessao = request.cookies.has("authjs.session-token") || request.cookies.has("__Secure-authjs.session-token");
  if (!temSessao) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/auth|_next/static|_next/image|favicon.ico).*)"],
};
