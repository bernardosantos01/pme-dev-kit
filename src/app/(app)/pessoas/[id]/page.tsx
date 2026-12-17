import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { tem } from "@/core/contexto";
import { ErroNaoEncontrado } from "@/core/erros";
import { historicoDoRegisto } from "@/core/historico";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, Etiqueta } from "@/core/ui/componentes";
import { ListaHistorico } from "@/core/ui/historico";
import { Presenca } from "@/core/ui/presenca";
import { BotaoAtivo } from "@/modules/pessoas/botao-ativo";
import { FormPessoa } from "@/modules/pessoas/form-pessoa";
import { obterPessoa, opcoesGestores } from "@/modules/pessoas/service";
import { notFound } from "next/navigation";

export default async function PaginaPessoa({ params }: { params: Promise<{ id: string }> }) {
  garantirModulo("pessoas");
  const ctx = await exigirContexto();
  const { id } = await params;
  const pessoa = await obterPessoa(ctx, id).catch((e) => {
    if (e instanceof ErroNaoEncontrado) notFound();
    throw e;
  });
  const podeEditar = tem(ctx, "pessoas.editar");
  const [gestores, historico] = await Promise.all([
    opcoesGestores(ctx),
    podeEditar || tem(ctx, "historico.ver") ? historicoDoRegisto(ctx, "pessoas", id, "pessoas.editar") : Promise.resolve(null),
  ]);
  const c = config();
  const rotulos: Record<string, string> = {
    nome: "Nome",
    email: "Email",
    telefone: "Telefone",
    cargo: "Cargo",
    departamento: c.termos.departamento,
    gestorId: "Gestor",
    dataAdmissao: "Admissão",
    diasFeriasAno: "Dias de férias",
    perfil: "Perfil",
    ativo: "Ativo",
  };

  return (
    <>
      <CabecalhoPagina
        titulo={pessoa.nome}
        descricao={
          <span className="flex items-center gap-2">
            Nº {pessoa.numero} · {pessoa.cargo ?? "Sem cargo"} {!pessoa.ativo && <Etiqueta estado="inativo">Inativo</Etiqueta>}
          </span>
        }
        acoes={podeEditar && <BotaoAtivo id={pessoa.id} versao={pessoa.versao} ativo={pessoa.ativo} />}
      />
      <div className="mb-4">
        <Presenca recurso={`pessoas:${pessoa.id}`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo={`Ficha de ${c.termos.pessoa.toLowerCase()}`} className="lg:col-span-2">
          <FormPessoa
            pessoa={{ ...pessoa, extra: pessoa.extra }}
            gestores={gestores}
            extras={c.camposExtra.pessoas}
            perfis={tem(ctx, "admin.utilizadores") ? Object.entries(c.perfis).map(([k, v]) => ({ id: k, nome: v.nome })) : null}
            podeEditar={podeEditar}
            rotuloDepartamento={c.termos.departamento}
            rotuloEntidade={c.termos.pessoa}
          />
        </Cartao>
        {historico && (
          <Cartao titulo="Histórico de alterações">
            <ListaHistorico linhas={historico} rotulos={{ ...rotulos, ...Object.fromEntries(c.camposExtra.pessoas.map((x) => [x.chave, x.rotulo])) }} />
          </Cartao>
        )}
      </div>
    </>
  );
}
