import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { Suspense } from "react";
import { entrarDemo, entrarMicrosoft } from "@/core/acoes-nucleo";
import { loginDemoAtivo, loginMicrosoftAtivo } from "@/core/auth/auth";
import { config } from "@/core/config";
import { db } from "@/core/db";
import { utilizadores } from "@/core/db/schema";
import { Carregando } from "@/core/ui/componentes";
import { iniciais } from "@/core/ui/texto";

export default function PaginaLogin() {
  return (
    <Suspense fallback={<Carregando />}>
      <Login />
    </Suspense>
  );
}

/** Lido em cada pedido: os métodos de login dependem das variáveis de ambiente da instalação. */
async function Login() {
  await connection();
  const c = config();
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primaria text-lg font-bold text-white">{c.nome[0]}</span>
          <div>
            <h1 className="text-lg font-semibold">{c.tema.nomeAplicacao}</h1>
            <p className="text-sm text-slate-500">{c.nome}</p>
          </div>
        </div>
        {loginMicrosoftAtivo() && (
          <form action={entrarMicrosoft}>
            <button className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50">
              <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden>
                <rect width="10" height="10" fill="#f25022" />
                <rect x="11" width="10" height="10" fill="#7fba00" />
                <rect y="11" width="10" height="10" fill="#00a4ef" />
                <rect x="11" y="11" width="10" height="10" fill="#ffb900" />
              </svg>
              Entrar com Microsoft
            </button>
          </form>
        )}
        {loginDemoAtivo() && (
          <UtilizadoresDemo />
        )}
        {!loginDemoAtivo() && !loginMicrosoftAtivo() && (
          <p className="text-sm text-red-700">Nenhum método de login configurado. Veja o ficheiro .env.example.</p>
        )}
      </div>
    </div>
  );
}

async function UtilizadoresDemo() {
  const c = config();
  const lista = await db.select().from(utilizadores).where(eq(utilizadores.ativo, true)).orderBy(asc(utilizadores.nome));
  return (
    <div className="mt-6">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Modo demonstração: escolha um utilizador</p>
      <p className="mb-3 text-xs text-slate-500">Abra outra janela (ou janela privada) com outro utilizador para ver a edição em simultâneo.</p>
      <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
        {lista.map((u) => (
          <li key={u.id}>
            <form action={entrarDemo.bind(null, u.email)}>
              <button className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primaria-suave text-xs font-semibold text-primaria">{iniciais(u.nome)}</span>
                <span className="flex-1">
                  <span className="block text-sm font-medium">{u.nome}</span>
                  <span className="block text-xs text-slate-500">{u.email}</span>
                </span>
                <span className="text-xs text-slate-500">{c.perfis[u.perfil]?.nome ?? u.perfil}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
      {lista.length === 0 && <p className="text-sm text-slate-500">Sem utilizadores. Corra npm run db:semear.</p>}
    </div>
  );
}
