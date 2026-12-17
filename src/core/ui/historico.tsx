import type { LinhaHistorico } from "@/core/historico";
import { dataHoraPt } from "./componentes";

const ACOES: Record<string, string> = {
  criar: "criou",
  editar: "alterou",
  pedir: "registou o pedido",
  submeter: "submeteu",
  aprovar: "aprovou",
  rejeitar: "rejeitou",
  cancelar: "cancelou",
  pagar: "marcou como paga",
  desativar: "desativou",
  reativar: "reativou",
};

function valor(v: unknown) {
  if (v == null || v === "") return "—";
  if (typeof v === "object") return Object.entries(v as object).map(([k, x]) => `${k}: ${String(x)}`).join(", ") || "—";
  return String(v);
}

/** Lista de alterações campo a campo ("antes → depois"). */
export function ListaHistorico({ linhas, rotulos = {} }: { linhas: LinhaHistorico[]; rotulos?: Record<string, string> }) {
  if (linhas.length === 0) return <p className="text-sm text-slate-500">Sem alterações registadas.</p>;
  return (
    <ol className="space-y-3">
      {linhas.map((h) => {
        const depois = (h.depois ?? {}) as Record<string, unknown>;
        const antes = (h.antes ?? {}) as Record<string, unknown>;
        const mostrarCampos = h.acao === "editar" || h.acao === "aprovar" || h.acao === "rejeitar";
        return (
          <li key={h.id} className="relative border-l-2 border-slate-200 pl-4">
            <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-primaria" />
            <p className="text-sm">
              <strong>{h.utilizador ?? "Sistema"}</strong> {ACOES[h.acao] ?? h.acao}
              <span className="ml-2 text-xs text-slate-400">{dataHoraPt(h.criadoEm)}</span>
            </p>
            {mostrarCampos && (
              <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                {Object.keys(depois).map((k) => (
                  <li key={k}>
                    <span className="font-medium">{rotulos[k] ?? k}</span>: <span className="text-red-700 line-through decoration-red-300">{valor(antes[k])}</span> →{" "}
                    <span className="text-emerald-700">{valor(depois[k])}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
