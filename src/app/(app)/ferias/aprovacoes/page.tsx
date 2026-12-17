import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { db } from "@/core/db";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, celula, dataHoraPt, Tabela } from "@/core/ui/componentes";
import { DecisaoFerias } from "@/modules/ferias/componentes";
import { formatarPeriodo, pedidosParaDecidir, saldo } from "@/modules/ferias/service";

export default async function AprovacoesFerias() {
  garantirModulo("ferias");
  const ctx = await exigirContexto();
  const pedidos = await pedidosParaDecidir(ctx);
  const saldos = new Map(
    await Promise.all(
      [...new Set(pedidos.map((p) => `${p.pessoaId}|${p.inicio.slice(0, 4)}`))].map(
        async (k) => [k, await saldo(db, k.split("|")[0], Number(k.split("|")[1]))] as const,
      ),
    ),
  );
  return (
    <>
      <CabecalhoPagina
        titulo={`Aprovações de ${config().termos.ferias.toLowerCase()}`}
        descricao="Pedidos pendentes da sua equipa. Se outra pessoa decidir primeiro, a lista atualiza-se sozinha."
      />
      <Cartao>
        <Tabela cabecalhos={["Pessoa", "Período", "Tipo", "Dias", "Saldo no ano", "Pedido em", ""]} vazio={pedidos.length === 0}>
          {pedidos.map((p) => {
            const s = saldos.get(`${p.pessoaId}|${p.inicio.slice(0, 4)}`)!;
            return (
              <tr key={`${p.id}-${p.versao}`} className="realce">
                <td className={celula}>
                  <p className="font-medium">{p.pessoaNome}</p>
                  <p className="text-xs text-slate-500">{p.departamento}</p>
                </td>
                <td className={celula}>
                  {formatarPeriodo(p.inicio, p.fim)}
                  {p.observacoes && <p className="text-xs text-slate-500">“{p.observacoes}”</p>}
                </td>
                <td className={celula}>{p.tipo}</td>
                <td className={celula}>{p.diasUteis}</td>
                <td className={`${celula} text-xs text-slate-600`}>
                  {s.disponiveis + s.pendentes} livres · {s.pendentes} pendentes
                </td>
                <td className={`${celula} text-xs text-slate-500`}>{dataHoraPt(p.criadoEm)}</td>
                <td className={celula}>
                  <DecisaoFerias id={p.id} versao={p.versao} />
                </td>
              </tr>
            );
          })}
        </Tabela>
      </Cartao>
    </>
  );
}
