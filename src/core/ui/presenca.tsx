"use client";

import { useEffect, useState } from "react";
import { useTempoReal } from "./tempo-real";
import { iniciais } from "./texto";

/** Mostra quem mais está a ver o mesmo registo, para evitar trabalho em duplicado. */
export function Presenca({ recurso }: { recurso: string }) {
  const { subscrever } = useTempoReal();
  const [outros, setOutros] = useState<{ id: string; nome: string }[]>([]);

  useEffect(() => {
    let ativo = true;
    const marcar = () =>
      fetch("/api/presenca", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recurso }) })
        .then((r) => (r.ok ? r.json() : []))
        .then((l) => ativo && setOutros(l))
        .catch(() => {});
    marcar();
    const t = setInterval(marcar, 15_000);
    const sair = subscrever((e) => {
      if (e.tipo === "presenca" && e.recurso === recurso) marcar();
    });
    const aoSair = () =>
      navigator.sendBeacon?.("/api/presenca/sair", new Blob([JSON.stringify({ recurso })], { type: "application/json" }));
    window.addEventListener("pagehide", aoSair);
    return () => {
      ativo = false;
      clearInterval(t);
      sair();
      window.removeEventListener("pagehide", aoSair);
      fetch("/api/presenca", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ recurso }), keepalive: true }).catch(() => {});
    };
  }, [recurso, subscrever]);

  if (outros.length === 0) return null;
  return (
    <div className="animar-entrada flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
      <div className="flex -space-x-1.5">
        {outros.map((o) => (
          <span key={o.id} title={o.nome} className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-[10px] font-semibold text-white ring-2 ring-amber-50">
            {iniciais(o.nome)}
          </span>
        ))}
      </div>
      Também a ver: {outros.map((o) => o.nome).join(", ")}
    </div>
  );
}
