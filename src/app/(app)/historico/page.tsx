import Link from "next/link";
import { exigirContexto } from "@/core/auth/sessao";
import { historicoGeral } from "@/core/historico";
import { CabecalhoPagina, Cartao, celula, dataHoraPt, Tabela } from "@/core/ui/componentes";

const TABELAS: Record<string, string> = { pessoas: "Pessoas", pedidos_ferias: "Férias", despesas: "Despesas" };

export default async function PaginaHistorico({ searchParams }: { searchParams: Promise<{ tabela?: string }> }) {
  const ctx = await exigirContexto();
  const { tabela } = await searchParams;
  const linhas = await historicoGeral(ctx, { tabela: tabela && TABELAS[tabela] ? tabela : undefined });
  return (
    <>
      <CabecalhoPagina titulo="Histórico" descricao="Todas as alterações, por ordem. O histórico não pode ser alterado nem apagado." />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/historico" className={!tabela ? "font-semibold text-primaria" : "text-slate-600"}>
          Tudo
        </Link>
        {Object.entries(TABELAS).map(([k, v]) => (
          <Link key={k} href={`?tabela=${k}`} className={tabela === k ? "font-semibold text-primaria" : "text-slate-600"}>
            {v}
          </Link>
        ))}
      </div>
      <Cartao>
        <Tabela cabecalhos={["Quando", "Quem", "Área", "Ação", "Alterações"]} vazio={linhas.length === 0}>
          {linhas.map((h) => (
            <tr key={h.id}>
              <td className={`${celula} whitespace-nowrap text-xs text-slate-500`}>{dataHoraPt(h.criadoEm)}</td>
              <td className={celula}>{h.utilizador ?? "Sistema"}</td>
              <td className={celula}>
                {h.tabela === "pessoas" ? (
                  <Link className="text-primaria hover:underline" href={`/pessoas/${h.registoId}`}>
                    {TABELAS[h.tabela]}
                  </Link>
                ) : (
                  (TABELAS[h.tabela] ?? h.tabela)
                )}
              </td>
              <td className={celula}>{h.acao}</td>
              <td className={`${celula} max-w-md truncate font-mono text-xs text-slate-600`} title={JSON.stringify(h.depois)}>
                {h.acao === "editar" ? Object.keys((h.depois ?? {}) as object).join(", ") : ""}
              </td>
            </tr>
          ))}
        </Tabela>
      </Cartao>
    </>
  );
}
