import Link from "next/link";
import { Suspense } from "react";
import { sair } from "@/core/acoes-nucleo";
import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { menu } from "@/core/modulos";
import { contarPorLer, listarNotificacoes } from "@/core/notificacoes";
import { Carregando } from "@/core/ui/componentes";
import { LinkMenu } from "@/core/ui/link-menu";
import { iniciais } from "@/core/ui/texto";
import { Sino } from "@/core/ui/sino";
import { EstadoLigacao, TempoReal } from "@/core/ui/tempo-real";

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Carregando />}>
      <Moldura>{children}</Moldura>
    </Suspense>
  );
}

async function Moldura({ children }: { children: React.ReactNode }) {
  const ctx = await exigirContexto();
  const [porLer, notificacoes] = await Promise.all([contarPorLer(ctx), listarNotificacoes(ctx)]);
  const c = config();
  const perfil = c.perfis[ctx.utilizador.perfil]?.nome ?? ctx.utilizador.perfil;

  return (
    <TempoReal utilizadorId={ctx.utilizador.id}>
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white md:flex md:flex-col">
          <Link href="/" className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primaria text-sm font-bold text-white">{c.nome[0]}</span>
            <span className="text-sm font-semibold leading-tight">{c.tema.nomeAplicacao}</span>
          </Link>
          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
            <LinkMenu href="/">Painel</LinkMenu>
            {menu(ctx).map((g) => (
              <div key={g.titulo}>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.titulo}</p>
                {g.entradas.map((e) => (
                  <LinkMenu key={e.href} href={e.href}>
                    {e.rotulo}
                  </LinkMenu>
                ))}
              </div>
            ))}
          </nav>
          <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">PME-dev-kit · cliente “{c.id}”</div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-end gap-3 border-b border-slate-200 bg-white px-6 py-2.5">
            <EstadoLigacao />
            <Sino porLer={porLer} lista={notificacoes} />
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primaria-suave text-xs font-semibold text-primaria">{iniciais(ctx.utilizador.nome)}</span>
              <div className="leading-tight">
                <p className="text-sm font-medium">{ctx.utilizador.nome}</p>
                <p className="text-xs text-slate-500">{perfil}</p>
              </div>
            </div>
            <form action={sair}>
              <button className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100">Sair</button>
            </form>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
        </div>
      </div>
    </TempoReal>
  );
}
