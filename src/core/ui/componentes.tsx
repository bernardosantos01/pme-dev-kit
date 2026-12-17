import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const estilosBotao = {
  primario: "bg-primaria text-white hover:opacity-90 shadow-sm",
  secundario: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50",
  perigo: "bg-white text-red-700 border border-red-200 hover:bg-red-50",
  sucesso: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
  fantasma: "text-slate-600 hover:bg-slate-100",
};
export type VarianteBotao = keyof typeof estilosBotao;

export function classeBotao(v: VarianteBotao = "primario", pequeno = false) {
  return cx(
    "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:opacity-50 disabled:cursor-not-allowed",
    pequeno ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm",
    estilosBotao[v],
  );
}

export function Botao({ variante = "primario", pequeno, className, ...p }: ComponentProps<"button"> & { variante?: VarianteBotao; pequeno?: boolean }) {
  return <button {...p} className={cx(classeBotao(variante, pequeno), className)} />;
}

export function LinkBotao({ variante = "primario", pequeno, className, ...p }: ComponentProps<typeof Link> & { variante?: VarianteBotao; pequeno?: boolean }) {
  return <Link {...p} className={cx(classeBotao(variante, pequeno), className)} />;
}

export function Cartao({ titulo, acoes, children, className }: { titulo?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-slate-200 bg-white shadow-sm", className)}>
      {(titulo || acoes) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">{titulo}</h2>
          {acoes}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function CabecalhoPagina({ titulo, descricao, acoes }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-slate-500">{descricao}</p>}
      </div>
      {acoes && <div className="flex gap-2">{acoes}</div>}
    </div>
  );
}

const coresEstado: Record<string, string> = {
  pendente: "bg-amber-50 text-amber-800 ring-amber-200",
  submetida: "bg-amber-50 text-amber-800 ring-amber-200",
  aprovado: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  aprovada: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  paga: "bg-sky-50 text-sky-800 ring-sky-200",
  rejeitado: "bg-red-50 text-red-700 ring-red-200",
  rejeitada: "bg-red-50 text-red-700 ring-red-200",
  cancelado: "bg-slate-100 text-slate-600 ring-slate-200",
  inativo: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function Etiqueta({ estado, children }: { estado: string; children?: ReactNode }) {
  return (
    <span className={cx("inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", coresEstado[estado] ?? "bg-slate-100 text-slate-700 ring-slate-200")}>
      {children ?? estado}
    </span>
  );
}

export function Tabela({ cabecalhos, children, vazio }: { cabecalhos: ReactNode[]; children: ReactNode; vazio?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            {cabecalhos.map((c, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {vazio && <p className="px-3 py-8 text-center text-sm text-slate-500">Sem registos.</p>}
    </div>
  );
}

export const celula = "px-3 py-2.5 align-middle";

export function Indicador({ rotulo, valor, detalhe, href }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; href?: string }) {
  const corpo = (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-primaria">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </div>
  );
  return href ? <Link href={href}>{corpo}</Link> : corpo;
}

export function dataPt(d: string | Date | null | undefined) {
  if (!d) return "";
  const s = typeof d === "string" ? d : d.toISOString();
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
}

export function dataHoraPt(d: Date | string) {
  return new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Lisbon" }).format(new Date(d));
}

export function Carregando() {
  return (
    <div className="flex items-center gap-2 p-8 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-primaria" />A carregar…
    </div>
  );
}
