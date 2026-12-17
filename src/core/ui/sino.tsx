"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { marcarNotificacoesLidas } from "@/core/acoes-nucleo";

type Notificacao = { id: string; titulo: string; texto: string | null; link: string | null; lida: boolean; criadoEm: Date };

export function Sino({ porLer, lista }: { porLer: number; lista: Notificacao[] }) {
  const [aberto, setAberto] = useState(false);
  const [, iniciar] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fechar = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setAberto(false);
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => {
          setAberto((a) => !a);
          if (!aberto && porLer > 0) iniciar(() => marcarNotificacoesLidas());
        }}
        className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100"
        aria-label={`Notificações${porLer ? ` (${porLer} por ler)` : ""}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {porLer > 0 && (
          <span key={porLer} className="animar-entrada absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
            {porLer}
          </span>
        )}
      </button>
      {aberto && (
        <div className="animar-entrada absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <p className="border-b border-slate-100 px-4 py-2 text-sm font-semibold">Notificações</p>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {lista.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Sem notificações.</li>}
            {lista.map((n) => (
              <li key={n.id} className={n.lida ? "" : "bg-primaria-suave"}>
                <Link href={n.link ?? "/"} onClick={() => setAberto(false)} className="block px-4 py-2.5 hover:bg-slate-50">
                  <p className="text-sm font-medium">{n.titulo}</p>
                  {n.texto && <p className="text-xs text-slate-500">{n.texto}</p>}
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short" }).format(new Date(n.criadoEm))}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
