"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { CampoExtra } from "@/core/config/schema";
import type { Resultado } from "@/core/erros";
import { Botao } from "@/core/ui/componentes";
import { AreaTexto, Aviso, Campo, Entrada, Seletor } from "@/core/ui/formulario";
import { useTempoReal } from "@/core/ui/tempo-real";
import { guardarPessoa } from "./actions";

type Valores = Record<string, string>;

export type PessoaForm = {
  id: string;
  versao: number;
  nome: string;
  email: string;
  telefone: string | null;
  cargo: string | null;
  departamento: string | null;
  gestorId: string | null;
  dataAdmissao: string | null;
  diasFeriasAno: number | null;
  extra: Record<string, unknown>;
  perfil: string | null;
};

const CAMPOS_BASE = ["nome", "email", "telefone", "cargo", "departamento", "gestorId", "dataAdmissao", "diasFeriasAno"] as const;

function paraValores(p: Partial<PessoaForm> | Record<string, unknown> | null, extras: CampoExtra[]): Valores {
  const v: Valores = {};
  const src = (p ?? {}) as Record<string, unknown>;
  for (const k of CAMPOS_BASE) v[k] = src[k] == null ? "" : String(src[k]);
  const extra = (src.extra ?? {}) as Record<string, unknown>;
  for (const c of extras) v[`extra.${c.chave}`] = extra[c.chave] == null ? "" : String(extra[c.chave]);
  v.perfil = src.perfil == null ? "" : String(src.perfil);
  return v;
}

function paraDados(v: Valores, extras: CampoExtra[]) {
  const d: Record<string, unknown> = {};
  for (const k of CAMPOS_BASE) d[k] = v[k];
  d.extra = Object.fromEntries(extras.map((c) => [c.chave, v[`extra.${c.chave}`]]));
  return d;
}

export function FormPessoa(props: {
  pessoa: PessoaForm | null;
  gestores: { id: string; nome: string }[];
  extras: CampoExtra[];
  perfis: { id: string; nome: string }[] | null;
  podeEditar: boolean;
  rotuloDepartamento: string;
  rotuloEntidade: string;
}) {
  const { pessoa, extras } = props;
  const router = useRouter();
  const { subscrever } = useTempoReal();
  const inicial = useMemo(() => paraValores(pessoa, extras), [pessoa, extras]);
  const [valores, setValores] = useState<Valores>(inicial);
  const [base, setBase] = useState<Valores>(inicial);
  const [versao, setVersao] = useState(pessoa?.versao ?? 0);
  const [criarAcesso, setCriarAcesso] = useState(true);
  const [resultado, setResultado] = useState<Resultado<{ id: string; versao: number }> | null>(null);
  const [alteradoPorOutro, setAlteradoPorOutro] = useState<string | null>(null);
  const [aGravar, iniciar] = useTransition();
  const sujo = CAMPOS_BASE.some((k) => valores[k] !== base[k]) || Object.keys(valores).some((k) => valores[k] !== base[k]);

  // Quando o servidor traz uma versão nova (outra pessoa gravou): se não há edições por gravar, atualiza o
  // formulário; se há, mantém o que o utilizador escreveu e avisa. O conflito é resolvido ao gravar.
  // (Ajuste de estado durante a renderização, o padrão recomendado pelo React para reagir a props.)
  const [versaoServidor, setVersaoServidor] = useState(pessoa?.versao);
  if (pessoa && pessoa.versao !== versaoServidor) {
    setVersaoServidor(pessoa.versao);
    if (!sujo && pessoa.versao !== versao) {
      setValores(inicial);
      setBase(inicial);
      setVersao(pessoa.versao);
    }
  }

  useEffect(() => {
    if (!pessoa) return;
    return subscrever((e) => {
      if (e.tipo === "alteracao" && e.tabela === "pessoas" && e.id === pessoa.id) setAlteradoPorOutro(e.porNome);
    });
  }, [pessoa, subscrever]);

  const conflito = resultado && !resultado.ok ? resultado.conflito : undefined;
  const atualRemoto = conflito ? paraValores(conflito.atual as Record<string, unknown>, extras) : null;
  const diferentes = atualRemoto ? Object.keys(valores).filter((k) => k !== "perfil" && atualRemoto[k] !== valores[k] && atualRemoto[k] !== base[k]) : [];
  const erros = resultado && !resultado.ok ? (resultado.campos ?? {}) : {};

  function gravar(versaoAUsar = versao) {
    setResultado(null);
    iniciar(async () => {
      const r = await guardarPessoa({
        id: pessoa?.id,
        versao: versaoAUsar,
        dados: paraDados(valores, extras),
        perfil: props.perfis ? valores.perfil || null : undefined,
        criarAcesso: !pessoa && criarAcesso,
      });
      setResultado(r);
      if (r.ok) {
        setAlteradoPorOutro(null);
        if (!pessoa) return router.push(`/pessoas/${r.dados.id}`);
        setVersao(r.dados.versao);
        setBase(valores);
      }
    });
  }

  function usarAtuais() {
    if (!atualRemoto || !conflito) return;
    setValores(atualRemoto);
    setBase(atualRemoto);
    setVersao(conflito.versaoAtual);
    setResultado(null);
    setAlteradoPorOutro(null);
  }

  const rotulo: Record<string, string> = {
    nome: "Nome",
    email: "Email",
    telefone: "Telefone",
    cargo: "Cargo",
    departamento: props.rotuloDepartamento,
    gestorId: "Gestor direto",
    dataAdmissao: "Data de admissão",
    diasFeriasAno: "Dias de férias por ano",
    ...Object.fromEntries(extras.map((c) => [`extra.${c.chave}`, c.rotulo])),
  };
  const mostrar = (k: string, v: string) => (k === "gestorId" ? (props.gestores.find((g) => g.id === v)?.nome ?? "—") : v || "—");
  const campo = (k: string) => ({
    value: valores[k] ?? "",
    disabled: !props.podeEditar,
    invalido: Boolean(erros[k]),
    onChange: (e: { target: { value: string } }) => setValores((v) => ({ ...v, [k]: e.target.value })),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        gravar();
      }}
      className="space-y-5"
    >
      {alteradoPorOutro && !conflito && sujo && (
        <Aviso tipo="info">
          <strong>{alteradoPorOutro}</strong> gravou alterações nesta ficha enquanto editava. As suas edições estão guardadas no ecrã; ao gravar
          mostramos as diferenças.
        </Aviso>
      )}
      {conflito && (
        <div className="animar-entrada rounded-md border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-semibold text-amber-900">
            {conflito.alteradoPor ?? "Outra pessoa"} alterou esta ficha às{" "}
            {new Intl.DateTimeFormat("pt-PT", { timeStyle: "short" }).format(new Date(conflito.alteradoEm))}. Nada foi gravado.
          </p>
          {diferentes.length > 0 && (
            <table className="mt-3 w-full text-left">
              <thead className="text-xs text-amber-800">
                <tr>
                  <th className="py-1">Campo</th>
                  <th>Valor atual (gravado)</th>
                  <th>O seu valor</th>
                </tr>
              </thead>
              <tbody>
                {diferentes.map((k) => (
                  <tr key={k} className="border-t border-amber-200">
                    <td className="py-1 pr-3 font-medium">{rotulo[k] ?? k}</td>
                    <td className="pr-3">{mostrar(k, atualRemoto![k])}</td>
                    <td>{mostrar(k, valores[k])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mt-3 flex gap-2">
            <Botao type="button" variante="secundario" pequeno onClick={usarAtuais}>
              Descartar as minhas e ver valores atuais
            </Botao>
            <Botao type="button" pequeno onClick={() => gravar(conflito.versaoAtual)}>
              Gravar os meus valores por cima
            </Botao>
          </div>
        </div>
      )}
      {resultado && !resultado.ok && !conflito && <Aviso>{resultado.erro}</Aviso>}
      {resultado?.ok && pessoa && <Aviso tipo="sucesso">Alterações gravadas.</Aviso>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" erro={erros.nome}>
          <Entrada {...campo("nome")} required />
        </Campo>
        <Campo rotulo="Email" erro={erros.email}>
          <Entrada type="email" {...campo("email")} required />
        </Campo>
        <Campo rotulo="Telefone" erro={erros.telefone}>
          <Entrada {...campo("telefone")} />
        </Campo>
        <Campo rotulo="Cargo" erro={erros.cargo}>
          <Entrada {...campo("cargo")} />
        </Campo>
        <Campo rotulo={props.rotuloDepartamento} erro={erros.departamento}>
          <Entrada {...campo("departamento")} />
        </Campo>
        <Campo rotulo="Gestor direto" erro={erros.gestorId}>
          <Seletor {...campo("gestorId")}>
            <option value="">— Sem gestor —</option>
            {props.gestores
              .filter((g) => g.id !== pessoa?.id)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
          </Seletor>
        </Campo>
        <Campo rotulo="Data de admissão" erro={erros.dataAdmissao}>
          <Entrada type="date" {...campo("dataAdmissao")} />
        </Campo>
        <Campo rotulo="Dias de férias por ano" erro={erros.diasFeriasAno} ajuda="Vazio = valor da empresa">
          <Entrada type="number" min={0} max={60} {...campo("diasFeriasAno")} />
        </Campo>
      </div>

      {extras.length > 0 && (
        <fieldset className="rounded-md border border-dashed border-slate-300 p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Campos próprios desta empresa</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {extras.map((c) => {
              const k = `extra.${c.chave}`;
              return (
                <Campo key={k} rotulo={c.rotulo + (c.obrigatorio ? " *" : "")} erro={erros[k]}>
                  {c.tipo === "opcao" ? (
                    <Seletor {...campo(k)}>
                      <option value="">—</option>
                      {c.opcoes?.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </Seletor>
                  ) : c.tipo === "texto" && c.chave === "notas" ? (
                    <AreaTexto {...campo(k)} />
                  ) : (
                    <Entrada type={c.tipo === "data" ? "date" : c.tipo === "numero" ? "number" : "text"} {...campo(k)} />
                  )}
                </Campo>
              );
            })}
          </div>
        </fieldset>
      )}

      {props.perfis && (pessoa?.perfil || !pessoa) && (
        <fieldset className="rounded-md border border-slate-200 p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Acesso à plataforma</legend>
          {!pessoa && (
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={criarAcesso} onChange={(e) => setCriarAcesso(e.target.checked)} /> Criar conta de acesso (login com o email acima)
            </label>
          )}
          {(pessoa || criarAcesso) && (
            <Campo rotulo="Perfil" erro={erros.perfil}>
              <Seletor {...campo("perfil")} required={!pessoa && criarAcesso}>
                <option value="">— Escolha —</option>
                {props.perfis.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </Seletor>
            </Campo>
          )}
        </fieldset>
      )}

      {props.podeEditar && (
        <div className="flex items-center gap-3">
          <Botao type="submit" disabled={aGravar || (Boolean(pessoa) && !sujo)}>
            {aGravar ? "A gravar…" : pessoa ? "Gravar alterações" : `Criar ${props.rotuloEntidade.toLowerCase()}`}
          </Botao>
          {pessoa && sujo && (
            <Botao type="button" variante="fantasma" onClick={() => setValores(base)}>
              Desfazer
            </Botao>
          )}
          {pessoa && <span className="text-xs text-slate-400">Versão {versao}</span>}
        </div>
      )}
    </form>
  );
}
