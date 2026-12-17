"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function LinkMenu({ href, children }: { href: string; children: React.ReactNode }) {
  const p = usePathname();
  const ativo = href === "/" ? p === "/" : p === href || (p.startsWith(href + "/") && !["/ferias", "/despesas"].includes(href));
  return (
    <Link
      href={href}
      className={`block rounded-md px-2 py-1.5 text-sm transition ${ativo ? "bg-primaria-suave font-medium text-primaria" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
    >
      {children}
    </Link>
  );
}
