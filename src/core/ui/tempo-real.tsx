"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export type EventoCliente =
  | { tipo: "ligado" }
  | { tipo: "notificacao" }
  | { tipo: "presenca"; recurso: string }
  | { tipo: "alteracao"; tabela: string; id: string; acao: string; porId: string; porNome: string };

type Ouvinte = (e: EventoCliente) => void;

const Ctx = createContext<{ subscrever: (f: Ouvinte) => () => void; ligado: boolean }>({
  subscrever: () => () => {},
  ligado: false,
});

const DESCRICAO: Record<string, string> = {
  pessoas: "uma ficha de pessoa",
  pedidos_ferias: "um pedido de férias",
  despesas: "uma despesa",
};

const ACOES: Record<string, string> = {
  criar: "criou",
  editar: "alterou",
  pedir: "registou",
  submeter: "submeteu",
  aprovar: "aprovou",
  rejeitar: "rejeitou",
  cancelar: "cancelou",
  pagar: "pagou",
  desativar: "desativou",
  reativar: "reativou",
};

/**
 * Mantém uma ligação aberta ao servidor (Server-Sent Events). Quando outra pessoa altera dados,
 * a página atual é atualizada sozinha e aparece um aviso discreto.
 */
export function TempoReal({ utilizadorId, children }: { utilizadorId: string; children: ReactNode }) {
  const router = useRouter();
  const ouvintes = useRef(new Set<Ouvinte>());
  const [ligado, setLigado] = useState(false);
  const [avisos, setAvisos] = useState<{ id: number; texto: string }[]>([]);
  const atualizar = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/eventos");
    es.onopen = () => setLigado(true);
    es.onerror = () => setLigado(false); // o EventSource volta a ligar sozinho
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as EventoCliente;
      ouvintes.current.forEach((f) => f(e));
      const deOutro = e.tipo === "alteracao" && e.porId !== utilizadorId;
      if (deOutro || e.tipo === "notificacao") {
        // Agrupa rajadas de alterações num só refresh.
        if (atualizar.current) clearTimeout(atualizar.current);
        atualizar.current = setTimeout(() => router.refresh(), 250);
      }
      if (deOutro) {
        const id = Date.now() + Math.random();
        const texto = `${e.porNome} ${ACOES[e.acao] ?? "alterou"} ${DESCRICAO[e.tabela] ?? "um registo"}`;
        setAvisos((a) => [...a.slice(-3), { id, texto }]);
        setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4000);
      }
    };
    return () => es.close();
  }, [router, utilizadorId]);

  const subscrever = useCallback((f: Ouvinte) => {
    ouvintes.current.add(f);
    return () => {
      ouvintes.current.delete(f);
    };
  }, []);

  return (
    <Ctx.Provider value={{ subscrever, ligado }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className="animar-entrada rounded-md bg-slate-900 px-3 py-2 text-sm text-white shadow-lg">
            {a.texto}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useTempoReal() {
  return useContext(Ctx);
}

export function EstadoLigacao() {
  const { ligado } = useTempoReal();
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500" title={ligado ? "Atualizações em tempo real ativas" : "A ligar…"}>
      <span className={`h-2 w-2 rounded-full ${ligado ? "bg-emerald-500" : "bg-slate-300"}`} />
      {ligado ? "Em direto" : "A ligar…"}
    </span>
  );
}
