"use client";

import type { ComponentProps, ReactNode } from "react";

const base =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none transition focus:border-primaria focus:ring-2 focus:ring-primaria/20 disabled:bg-slate-50";

export function Campo({ rotulo, erro, ajuda, children, className }: { rotulo: string; erro?: string; ajuda?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{rotulo}</span>
      {children}
      {erro ? <span className="mt-1 block text-xs text-red-600">{erro}</span> : ajuda ? <span className="mt-1 block text-xs text-slate-500">{ajuda}</span> : null}
    </label>
  );
}

export function Entrada({ invalido, ...p }: ComponentProps<"input"> & { invalido?: boolean }) {
  return <input {...p} className={`${base} ${invalido ? "border-red-400" : ""} ${p.className ?? ""}`} />;
}

export function Seletor({ invalido, ...p }: ComponentProps<"select"> & { invalido?: boolean }) {
  return <select {...p} className={`${base} ${invalido ? "border-red-400" : ""} ${p.className ?? ""}`} />;
}

export function AreaTexto(p: ComponentProps<"textarea">) {
  return <textarea {...p} className={`${base} ${p.className ?? ""}`} />;
}

export function Aviso({ tipo = "erro", children }: { tipo?: "erro" | "sucesso" | "info"; children: ReactNode }) {
  const c = { erro: "border-red-200 bg-red-50 text-red-800", sucesso: "border-emerald-200 bg-emerald-50 text-emerald-800", info: "border-sky-200 bg-sky-50 text-sky-800" }[tipo];
  return <div className={`animar-entrada rounded-md border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
