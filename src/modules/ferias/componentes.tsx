"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/core/ui/componentes";
import { AreaTexto, Aviso, Campo, Entrada, Seletor } from "@/core/ui/formulario";
import { acaoCancelarFerias, acaoDecidirFerias, acaoPedirFerias } from "./actions";
import { diasUteis } from "./calendario";

export function FormPedidoFerias({
  tipos,
  tiposQueDescontam,
  disponiveis,
  municipais,
  carnaval,
  rotulo,
}: {
  tipos: string[];
  tiposQueDescontam: string[];
  disponiveis: number;
  municipais: string[];
  carnaval: boolean;
  rotulo: string;
}) {
  const [v, setV] = useState({ tipo: tipos[0], inicio: "", fim: "", observacoes: "" });
  const [msg, setMsg] = useState<{ ok: boolean; texto: string; campos?: Record<string, string> } | null>(null);
  const [pendente, iniciar] = useTransition();
  const dias = v.inicio && v.fim ? diasUteis(v.inicio, v.fim, { municipais, carnaval }) : 0;
  const desconta = tiposQueDescontam.includes(v.tipo);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value, ...(k === "inicio" && !x.fim ? { fim: e.target.value } : {}) }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await acaoPedirFerias(v);
          if (r.ok) {
            setMsg({ ok: true, texto: `Pedido enviado (${r.dados} dias úteis). O seu gestor foi notificado.` });
            setV({ tipo: tipos[0], inicio: "", fim: "", observacoes: "" });
          } else setMsg({ ok: false, texto: r.erro, campos: r.campos });
        });
      }}
    >
      {msg && <Aviso tipo={msg.ok ? "sucesso" : "erro"}>{msg.texto}</Aviso>}
      <Campo rotulo="Tipo">
        <Seletor value={v.tipo} onChange={set("tipo")}>
          {tipos.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Seletor>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="De" erro={msg?.campos?.inicio}>
          <Entrada type="date" value={v.inicio} onChange={set("inicio")} required />
        </Campo>
        <Campo rotulo="Até" erro={msg?.campos?.fim}>
          <Entrada type="date" value={v.fim} min={v.inicio} onChange={set("fim")} required />
        </Campo>
      </div>
      <Campo rotulo="Observações">
        <AreaTexto rows={2} value={v.observacoes} onChange={set("observacoes")} />
      </Campo>
      <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-sm">
        <span>
          <strong>{dias}</strong> dias úteis{dias > 0 && " (sem fins de semana nem feriados)"}
        </span>
        {desconta && (
          <span className={dias > disponiveis ? "font-medium text-red-600" : "text-slate-500"}>
            {disponiveis - dias} disponíveis depois
          </span>
        )}
      </div>
      <Botao type="submit" disabled={pendente || dias === 0} className="w-full">
        {pendente ? "A enviar…" : `Pedir ${rotulo.toLowerCase()}`}
      </Botao>
    </form>
  );
}

export function DecisaoFerias({ id, versao }: { id: string; versao: number }) {
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const decidir = (d: "aprovado" | "rejeitado") =>
    iniciar(async () => {
      const r = await acaoDecidirFerias(id, versao, d, comentario);
      setErro(r.ok ? null : r.erro);
    });
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-1.5">
        <input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Comentário (opcional)" className="w-40 rounded-md border border-slate-300 px-2 py-1 text-xs" />
        <Botao pequeno variante="sucesso" disabled={pendente} onClick={() => decidir("aprovado")}>
          Aprovar
        </Botao>
        <Botao pequeno variante="perigo" disabled={pendente} onClick={() => decidir("rejeitado")}>
          Rejeitar
        </Botao>
      </div>
      {erro && <span className="max-w-xs text-right text-xs text-red-600">{erro}</span>}
    </div>
  );
}

export function CancelarFerias({ id, versao }: { id: string; versao: number }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <span className="flex items-center gap-2">
      {erro && <span className="text-xs text-red-600">{erro}</span>}
      <Botao
        pequeno
        variante="fantasma"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await acaoCancelarFerias(id, versao);
            setErro(r.ok ? null : r.erro);
          })
        }
      >
        Cancelar
      </Botao>
    </span>
  );
}
