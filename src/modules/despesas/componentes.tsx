"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/core/ui/componentes";
import { Aviso, Campo, Entrada, Seletor } from "@/core/ui/formulario";
import { acaoDecidirDespesa, acaoPagarDespesa, acaoRegistarDespesa } from "./actions";

export function FormDespesa({ categorias, hoje }: { categorias: string[]; hoje: string }) {
  const vazio = { data: hoje, categoria: categorias[0], descricao: "", valor: "" };
  const [v, setV] = useState(vazio);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string; campos?: Record<string, string> } | null>(null);
  const [pendente, iniciar] = useTransition();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await acaoRegistarDespesa(v);
          if (r.ok) {
            setMsg({ ok: true, texto: "Despesa submetida para aprovação." });
            setV(vazio);
          } else setMsg({ ok: false, texto: r.erro, campos: r.campos });
        });
      }}
    >
      {msg && <Aviso tipo={msg.ok ? "sucesso" : "erro"}>{msg.texto}</Aviso>}
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Data" erro={msg?.campos?.data}>
          <Entrada type="date" max={hoje} value={v.data} onChange={set("data")} required />
        </Campo>
        <Campo rotulo="Valor (€)" erro={msg?.campos?.valor}>
          <Entrada inputMode="decimal" placeholder="0,00" value={v.valor} onChange={set("valor")} required />
        </Campo>
      </div>
      <Campo rotulo="Categoria" erro={msg?.campos?.categoria}>
        <Seletor value={v.categoria} onChange={set("categoria")}>
          {categorias.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Seletor>
      </Campo>
      <Campo rotulo="Descrição" erro={msg?.campos?.descricao}>
        <Entrada value={v.descricao} onChange={set("descricao")} placeholder="Ex.: almoço com cliente X" required />
      </Campo>
      <Botao type="submit" disabled={pendente} className="w-full">
        {pendente ? "A submeter…" : "Submeter despesa"}
      </Botao>
    </form>
  );
}

export function AcoesDespesa({ id, versao, estado }: { id: string; versao: number; estado: string }) {
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const correr = (f: () => Promise<{ ok: boolean; erro?: string }>) =>
    iniciar(async () => {
      const r = await f();
      setErro(r.ok ? null : (r.erro ?? "Erro"));
    });
  return (
    <div className="flex flex-col items-end gap-1.5">
      {estado === "submetida" ? (
        <div className="flex gap-1.5">
          <input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Comentário" className="w-32 rounded-md border border-slate-300 px-2 py-1 text-xs" />
          <Botao pequeno variante="sucesso" disabled={pendente} onClick={() => correr(() => acaoDecidirDespesa(id, versao, "aprovada", comentario))}>
            Aprovar
          </Botao>
          <Botao pequeno variante="perigo" disabled={pendente} onClick={() => correr(() => acaoDecidirDespesa(id, versao, "rejeitada", comentario))}>
            Rejeitar
          </Botao>
        </div>
      ) : (
        <Botao pequeno disabled={pendente} onClick={() => correr(() => acaoPagarDespesa(id, versao))}>
          Marcar como paga
        </Botao>
      )}
      {erro && <span className="max-w-xs text-right text-xs text-red-600">{erro}</span>}
    </div>
  );
}
