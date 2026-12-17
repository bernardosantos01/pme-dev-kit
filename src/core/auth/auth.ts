import { eq } from "drizzle-orm";
import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { config } from "@/core/config";
import { db } from "@/core/db";
import { utilizadores } from "@/core/db/schema";

/** Login sem palavra-passe para demonstrações e testes. Nunca ligar numa instalação real de um cliente. */
export const loginDemoAtivo = () => process.env.DEMO_LOGIN === "true";
export const loginMicrosoftAtivo = () => Boolean(process.env.AUTH_MICROSOFT_ENTRA_ID_ID);

function fornecedores(): Provider[] {
  const lista: Provider[] = [];
  if (loginMicrosoftAtivo()) lista.push(MicrosoftEntraID({}));
  if (loginDemoAtivo())
    lista.push(
      Credentials({
        id: "demo",
        name: "Demonstração",
        credentials: { email: {} },
        async authorize(c) {
          const email = String(c?.email ?? "").toLowerCase();
          const u = await db.query.utilizadores.findFirst({ where: eq(utilizadores.email, email) });
          return u && u.ativo ? { id: u.id, email: u.email, name: u.nome } : null;
        },
      }),
    );
  return lista;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: fornecedores(),
  session: { strategy: "jwt", maxAge: 60 * 60 * 10 },
  pages: { signIn: "/login" },
  trustHost: true,
  callbacks: {
    /**
     * Login Microsoft: a conta tem de pertencer ao tenant do cliente (restringido pelo issuer).
     * No primeiro login cria o utilizador com o perfil por omissão; um utilizador desativado não entra.
     */
    async signIn({ account, profile, user }) {
      if (account?.provider !== "microsoft-entra-id") return true;
      const email = String(profile?.email ?? user.email ?? "").toLowerCase();
      if (!email) return false;
      const oid = (profile as { oid?: string } | undefined)?.oid ?? null;
      const existente = await db.query.utilizadores.findFirst({ where: eq(utilizadores.email, email) });
      if (existente) {
        if (!existente.ativo) return false;
        if (oid && !existente.entraOid) await db.update(utilizadores).set({ entraOid: oid }).where(eq(utilizadores.id, existente.id));
        return true;
      }
      await db.insert(utilizadores).values({
        email,
        nome: String(profile?.name ?? user.name ?? email),
        perfil: config().perfilPorOmissao,
        entraOid: oid,
      });
      return true;
    },
  },
});
