import Link from "next/link";
import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { tem } from "@/core/contexto";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao, celula, Etiqueta, LinkBotao, Tabela } from "@/core/ui/componentes";
import { listarPessoas, textoExtra } from "@/modules/pessoas/service";

export default async function PaginaPessoas({ searchParams }: { searchParams: Promise<{ q?: string; inativos?: string }> }) {
  garantirModulo("pessoas");
  const ctx = await exigirContexto();
  const { q, inativos } = await searchParams;
  const lista = await listarPessoas(ctx, { pesquisa: q, incluirInativos: inativos === "1" });
  const c = config();
  const colunasExtra = c.camposExtra.pessoas.filter((x) => x.naLista);

  return (
    <>
      <CabecalhoPagina
        titulo={c.termos.pessoas}
        descricao={`${lista.length} registos`}
        acoes={
          <>
            <a href={`/api/exportar/pessoas${q ? `?q=${encodeURIComponent(q)}` : ""}`} className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Exportar Excel
            </a>
            {tem(ctx, "pessoas.editar") && <LinkBotao href="/pessoas/nova">Nova {c.termos.pessoa.toLowerCase()}</LinkBotao>}
          </>
        }
      />
      <Cartao>
        <form className="mb-4 flex flex-wrap items-center gap-3">
          <input name="q" defaultValue={q} placeholder="Pesquisar por nome, email, cargo…" className="w-72 rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" name="inativos" value="1" defaultChecked={inativos === "1"} /> Incluir inativos
          </label>
          <button className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white">Filtrar</button>
        </form>
        <Tabela cabecalhos={["Nº", "Nome", "Cargo", c.termos.departamento, "Gestor", ...colunasExtra.map((x) => x.rotulo), ""]} vazio={lista.length === 0}>
          {lista.map((p) => (
            <tr key={`${p.id}-${p.versao}`} className="realce hover:bg-slate-50">
              <td className={`${celula} text-slate-400`}>{p.numero}</td>
              <td className={celula}>
                <Link href={`/pessoas/${p.id}`} className="font-medium text-primaria hover:underline">
                  {p.nome}
                </Link>
                <p className="text-xs text-slate-500">{p.email}</p>
              </td>
              <td className={celula}>{p.cargo}</td>
              <td className={celula}>{p.departamento}</td>
              <td className={celula}>{p.gestorNome}</td>
              {colunasExtra.map((x) => (
                <td key={x.chave} className={celula}>
                  {textoExtra(p.extra[x.chave])}
                </td>
              ))}
              <td className={celula}>{!p.ativo && <Etiqueta estado="inativo">Inativo</Etiqueta>}</td>
            </tr>
          ))}
        </Tabela>
      </Cartao>
    </>
  );
}
