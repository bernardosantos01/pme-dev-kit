import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { db } from "@/core/db";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, celula, Etiqueta, Indicador, Tabela } from "@/core/ui/componentes";
import { Aviso } from "@/core/ui/formulario";
import { CancelarFerias, FormPedidoFerias } from "@/modules/ferias/componentes";
import { formatarPeriodo, hoje, meusPedidos, saldo } from "@/modules/ferias/service";

export default async function PaginaFerias({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  garantirModulo("ferias");
  const ctx = await exigirContexto();
  const c = config();
  const ano = Number((await searchParams).ano) || Number(hoje().slice(0, 4));
  if (!ctx.pessoaId) return <Aviso>A sua conta não está ligada a uma ficha de pessoa. Peça aos Recursos Humanos para a ligar.</Aviso>;
  const [s, pedidos] = await Promise.all([saldo(db, ctx.pessoaId, ano), meusPedidos(ctx)]);

  return (
    <>
      <CabecalhoPagina
        titulo={`As minhas ${c.termos.ferias.toLowerCase()}`}
        descricao={
          <span>
            Saldo de {ano} ·{" "}
            <a className="text-primaria hover:underline" href={`?ano=${ano + 1}`}>
              ver {ano + 1}
            </a>
          </span>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Indicador rotulo="Direito" valor={s.direito} detalhe="dias úteis" />
        <Indicador rotulo="Aprovados" valor={s.aprovados} />
        <Indicador rotulo="Pendentes" valor={s.pendentes} />
        <Indicador rotulo="Disponíveis" valor={<span className={s.disponiveis < 0 ? "text-red-600" : "text-primaria"}>{s.disponiveis}</span>} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Novo pedido">
          <FormPedidoFerias
            tipos={c.ferias.tipos}
            tiposQueDescontam={c.ferias.tiposQueDescontam}
            disponiveis={s.disponiveis}
            municipais={c.ferias.feriadosMunicipais}
            carnaval={c.ferias.carnavalFeriado}
            rotulo={c.termos.ferias}
          />
        </Cartao>
        <Cartao titulo="Os meus pedidos" className="lg:col-span-2">
          <Tabela cabecalhos={["Período", "Tipo", "Dias", "Estado", ""]} vazio={pedidos.length === 0}>
            {pedidos.map((p) => (
              <tr key={`${p.id}-${p.versao}`} className="realce">
                <td className={celula}>
                  {formatarPeriodo(p.inicio, p.fim)}
                  {p.comentarioDecisao && <p className="text-xs text-slate-500">“{p.comentarioDecisao}”</p>}
                </td>
                <td className={celula}>{p.tipo}</td>
                <td className={celula}>{p.diasUteis}</td>
                <td className={celula}>
                  <Etiqueta estado={p.estado} />
                </td>
                <td className={`${celula} text-right`}>
                  {(p.estado === "pendente" || (p.estado === "aprovado" && p.inicio > hoje())) && <CancelarFerias id={p.id} versao={p.versao} />}
                </td>
              </tr>
            ))}
          </Tabela>
        </Cartao>
      </div>
    </>
  );
}
