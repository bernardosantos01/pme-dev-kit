import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, celula, dataPt, Etiqueta, Indicador, Tabela } from "@/core/ui/componentes";
import { Aviso } from "@/core/ui/formulario";
import { FormDespesa } from "@/modules/despesas/componentes";
import { formatarValor, minhasDespesas, totaisDespesas } from "@/modules/despesas/service";
import { hoje } from "@/modules/ferias/service";

export default async function PaginaDespesas() {
  garantirModulo("despesas");
  const ctx = await exigirContexto();
  const c = config();
  if (!ctx.pessoaId) return <Aviso>A sua conta não está ligada a uma ficha de pessoa.</Aviso>;
  const [lista, totais] = await Promise.all([minhasDespesas(ctx), totaisDespesas(ctx)]);
  const t = (e: string) => totais.find((x) => x.estado === e)?.total ?? 0;

  return (
    <>
      <CabecalhoPagina titulo={`As minhas ${c.termos.despesas.toLowerCase()}`} descricao={`Até ${formatarValor(c.despesas.limiteGestorCentimos)} aprova o seu gestor; acima disso, o financeiro.`} />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Indicador rotulo="A aguardar" valor={formatarValor(t("submetida"))} />
        <Indicador rotulo="Aprovadas por pagar" valor={formatarValor(t("aprovada"))} />
        <Indicador rotulo="Pagas" valor={formatarValor(t("paga"))} />
        <Indicador rotulo="Rejeitadas" valor={formatarValor(t("rejeitada"))} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Nova despesa">
          <FormDespesa categorias={c.despesas.categorias} hoje={hoje()} />
        </Cartao>
        <Cartao titulo="Histórico" className="lg:col-span-2">
          <Tabela cabecalhos={["Data", "Descrição", "Categoria", "Valor", "Estado"]} vazio={lista.length === 0}>
            {lista.map((d) => (
              <tr key={`${d.id}-${d.versao}`} className="realce">
                <td className={celula}>{dataPt(d.data)}</td>
                <td className={celula}>
                  {d.descricao}
                  {d.comentarioDecisao && <p className="text-xs text-slate-500">“{d.comentarioDecisao}”</p>}
                </td>
                <td className={celula}>{d.categoria}</td>
                <td className={`${celula} text-right tabular-nums`}>{formatarValor(d.valorCentimos)}</td>
                <td className={celula}>
                  <Etiqueta estado={d.estado} />
                </td>
              </tr>
            ))}
          </Tabela>
        </Cartao>
      </div>
    </>
  );
}
