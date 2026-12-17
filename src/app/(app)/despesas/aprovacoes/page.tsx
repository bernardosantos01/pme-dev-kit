import { exigirContexto } from "@/core/auth/sessao";
import { tem } from "@/core/contexto";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, celula, dataPt, Etiqueta, Tabela } from "@/core/ui/componentes";
import { AcoesDespesa } from "@/modules/despesas/componentes";
import { despesasParaTratar, formatarValor } from "@/modules/despesas/service";

export default async function AprovacoesDespesas() {
  garantirModulo("despesas");
  const ctx = await exigirContexto();
  const lista = await despesasParaTratar(ctx);
  const total = lista.reduce((s, d) => s + d.valorCentimos, 0);
  return (
    <>
      <CabecalhoPagina
        titulo="Aprovar e pagar despesas"
        descricao={`${lista.length} despesas · ${formatarValor(total)}`}
        acoes={
          (tem(ctx, "despesas.aprovar_todos") || tem(ctx, "despesas.pagar")) && (
            // Download de ficheiro: um <a> normal, não navegação entre páginas.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/api/exportar/despesas" className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Exportar Excel
            </a>
          )
        }
      />
      <Cartao>
        <Tabela cabecalhos={["Pessoa", "Data", "Descrição", "Valor", "Estado", ""]} vazio={lista.length === 0}>
          {lista.map((d) => (
            <tr key={`${d.id}-${d.versao}`} className="realce">
              <td className={`${celula} font-medium`}>{d.pessoaNome}</td>
              <td className={celula}>{dataPt(d.data)}</td>
              <td className={celula}>
                {d.descricao}
                <p className="text-xs text-slate-500">{d.categoria}</p>
              </td>
              <td className={`${celula} text-right tabular-nums`}>{formatarValor(d.valorCentimos)}</td>
              <td className={celula}>
                <Etiqueta estado={d.estado} />
              </td>
              <td className={celula}>
                <AcoesDespesa id={d.id} versao={d.versao} estado={d.estado} />
              </td>
            </tr>
          ))}
        </Tabela>
      </Cartao>
    </>
  );
}
