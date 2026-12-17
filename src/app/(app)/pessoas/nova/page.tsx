import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { exigir, tem } from "@/core/contexto";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao } from "@/core/ui/componentes";
import { FormPessoa } from "@/modules/pessoas/form-pessoa";
import { opcoesGestores } from "@/modules/pessoas/service";

export default async function NovaPessoa() {
  garantirModulo("pessoas");
  const ctx = await exigirContexto();
  exigir(ctx, "pessoas.editar");
  const c = config();
  return (
    <>
      <CabecalhoPagina titulo={`Nova ${c.termos.pessoa.toLowerCase()}`} />
      <Cartao className="max-w-3xl">
        <FormPessoa
          pessoa={null}
          gestores={await opcoesGestores(ctx)}
          extras={c.camposExtra.pessoas}
          perfis={tem(ctx, "admin.utilizadores") ? Object.entries(c.perfis).map(([k, v]) => ({ id: k, nome: v.nome })) : null}
          podeEditar
          rotuloDepartamento={c.termos.departamento}
          rotuloEntidade={c.termos.pessoa}
        />
      </Cartao>
    </>
  );
}
