"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/core/ui/componentes";
import { alternarAtivo } from "./actions";

export function BotaoAtivo({ id, versao, ativo }: { id: string; versao: number; ativo: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {erro && <span className="text-xs text-red-600">{erro}</span>}
      <Botao
        variante={ativo ? "perigo" : "secundario"}
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await alternarAtivo(id, versao, !ativo);
            setErro(r.ok ? null : r.erro);
          })
        }
      >
        {ativo ? "Desativar" : "Reativar"}
      </Botao>
    </div>
  );
}
