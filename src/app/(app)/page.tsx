import Link from "next/link";
import { exigirContexto } from "@/core/auth/sessao";
import { config, moduloAtivo } from "@/core/config";
import { tem } from "@/core/contexto";
import { db } from "@/core/db";
import { CabecalhoPagina, Cartao, Indicador } from "@/core/ui/componentes";
import { despesasParaTratar, formatarValor } from "@/modules/despesas/service";
import { formatarPeriodo, hoje, mapaDoMes, pedidosParaDecidir, saldo } from "@/modules/ferias/service";

export default async function Painel() {
  const ctx = await exigirContexto();
  const c = config();
  const d = hoje();
  const ferias = moduloAtivo("ferias");
  const despesas = moduloAtivo("despesas");
  const [s, porDecidir, despesasPendentes, mapa] = await Promise.all([
    ferias && ctx.pessoaId ? saldo(db, ctx.pessoaId, Number(d.slice(0, 4))) : null,
    ferias && (tem(ctx, "ferias.aprovar_equipa") || tem(ctx, "ferias.aprovar_todos")) ? pedidosParaDecidir(ctx) : null,
    despesas && ["despesas.aprovar_equipa", "despesas.aprovar_todos", "despesas.pagar"].some((p) => tem(ctx, p as never)) ? despesasParaTratar(ctx) : null,
    ferias && tem(ctx, "ferias.ver_mapa") ? mapaDoMes(ctx, Number(d.slice(0, 4)), Number(d.slice(5, 7))) : null,
  ]);
  const ausentesHoje = mapa?.ausencias.filter((a) => a.estado === "aprovado" && a.inicio <= d && a.fim >= d) ?? [];
  const proximas = mapa?.ausencias.filter((a) => a.estado === "aprovado" && a.inicio > d).slice(0, 5) ?? [];

  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${ctx.utilizador.nome.split(" ")[0]}`} descricao={c.nome} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {s && <Indicador rotulo={`${c.termos.ferias} disponíveis`} valor={s.disponiveis} detalhe={`de ${s.direito} dias em ${d.slice(0, 4)}`} href="/ferias" />}
        {porDecidir && <Indicador rotulo="Pedidos por decidir" valor={porDecidir.length} detalhe={c.termos.ferias} href="/ferias/aprovacoes" />}
        {despesasPendentes && (
          <Indicador
            rotulo="Despesas por tratar"
            valor={despesasPendentes.length}
            detalhe={formatarValor(despesasPendentes.reduce((t, x) => t + x.valorCentimos, 0))}
            href="/despesas/aprovacoes"
          />
        )}
        {mapa && <Indicador rotulo="Ausentes hoje" valor={ausentesHoje.length} detalhe={`de ${mapa.equipa.length} pessoas`} href="/ferias/mapa" />}
      </div>
      {mapa && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Cartao titulo="Ausentes hoje">
            {ausentesHoje.length === 0 ? (
              <p className="text-sm text-slate-500">Está toda a gente.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {ausentesHoje.map((a) => (
                  <li key={a.id} className="flex justify-between">
                    <span className="font-medium">{a.pessoaNome}</span>
                    <span className="text-slate-500">
                      {a.tipo} até {formatarPeriodo(a.fim, a.fim)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
          <Cartao titulo="Próximas ausências este mês" acoes={<Link href="/ferias/mapa" className="text-xs text-primaria hover:underline">Ver mapa</Link>}>
            {proximas.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma ausência aprovada para o resto do mês.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {proximas.map((a) => (
                  <li key={a.id} className="flex justify-between">
                    <span className="font-medium">{a.pessoaNome}</span>
                    <span className="text-slate-500">{formatarPeriodo(a.inicio, a.fim)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      )}
    </>
  );
}
