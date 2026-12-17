import Link from "next/link";
import { exigirContexto } from "@/core/auth/sessao";
import { config } from "@/core/config";
import { garantirModulo } from "@/core/modulos";
import { CabecalhoPagina, Cartao } from "@/core/ui/componentes";
import { feriados } from "@/modules/ferias/calendario";
import { hoje, mapaDoMes } from "@/modules/ferias/service";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];

export default async function MapaFerias({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  garantirModulo("ferias");
  const ctx = await exigirContexto();
  const c = config();
  const param = (await searchParams).mes ?? hoje().slice(0, 7);
  const [ano, mes] = /^\d{4}-\d{2}$/.test(param) ? param.split("-").map(Number) : hoje().slice(0, 7).split("-").map(Number);
  const { ausencias, equipa } = await mapaDoMes(ctx, ano, mes);
  const nDias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dias = Array.from({ length: nDias }, (_, i) => {
    const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    return { iso, n: i + 1, dSemana: new Date(`${iso}T00:00:00Z`).getUTCDay() };
  });
  const fer = feriados(ano, { municipais: c.ferias.feriadosMunicipais, carnaval: c.ferias.carnavalFeriado });
  const mover = (d: number) => {
    const x = new Date(Date.UTC(ano, mes - 1 + d, 1));
    return `?mes=${x.toISOString().slice(0, 7)}`;
  };
  const porPessoa = new Map<string, typeof ausencias>();
  for (const a of ausencias) porPessoa.set(a.pessoaId, [...(porPessoa.get(a.pessoaId) ?? []), a]);
  const dHoje = hoje();

  return (
    <>
      <CabecalhoPagina
        titulo="Mapa da equipa"
        descricao={`${c.termos.ferias} e ausências de ${MESES[mes - 1]} de ${ano}`}
        acoes={
          <div className="flex gap-1">
            <Link href={mover(-1)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50">
              ←
            </Link>
            <Link href="?" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50">
              Hoje
            </Link>
            <Link href={mover(1)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50">
              →
            </Link>
          </div>
        }
      />
      <Cartao>
        <div className="mb-3 flex gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-primaria" /> Aprovado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-amber-400 bg-amber-100" /> Pendente
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-slate-200" /> Fim de semana ou feriado
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-44 bg-white pb-1 pr-3 text-left font-medium text-slate-500">Pessoa</th>
                {dias.map((d) => (
                  <th key={d.iso} title={fer.get(d.iso)} className={`w-7 pb-1 text-center font-normal ${d.iso === dHoje ? "font-bold text-primaria" : "text-slate-500"}`}>
                    <div>{DIAS[d.dSemana]}</div>
                    <div>{d.n}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {equipa.map((p) => {
                const aus = porPessoa.get(p.id) ?? [];
                return (
                  <tr key={p.id}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-t border-slate-100 bg-white py-1 pr-3">
                      <span className="font-medium text-slate-800">{p.nome}</span>
                      <span className="ml-1 text-slate-400">{p.departamento}</span>
                    </td>
                    {dias.map((d) => {
                      const a = aus.find((x) => x.inicio <= d.iso && x.fim >= d.iso);
                      const naoUtil = d.dSemana === 0 || d.dSemana === 6 || fer.has(d.iso);
                      const cls = a
                        ? a.estado === "aprovado"
                          ? "bg-primaria"
                          : "bg-amber-100 ring-1 ring-inset ring-amber-400"
                        : naoUtil
                          ? "bg-slate-200"
                          : "bg-slate-50";
                      return (
                        <td key={d.iso} className="border-t border-slate-100 p-0.5">
                          <div title={a ? `${a.tipo} (${a.estado})` : fer.get(d.iso)} className={`h-6 rounded-sm ${cls}`} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Cartao>
    </>
  );
}
