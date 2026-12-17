import { and, desc, eq, inArray, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import { config } from "./config";
import type { Contexto } from "./contexto";
import { db, type Tx } from "./db";
import { notificacoes, utilizadores } from "./db/schema";
import type { DepoisDoCommit } from "./alteracoes";

export const CANAL_NOTIFICACOES = "pme_notificacoes";

export type Mensagem = { evento: string; titulo: string; texto?: string; link?: string };

/**
 * Cria notificações internas (o sino) para os utilizadores indicados e, depois do commit,
 * envia pelos canais externos configurados para o cliente (email, webhooks Teams/Slack).
 */
export async function notificar(tx: Tx, depois: DepoisDoCommit, para: string[], m: Mensagem) {
  const ids = [...new Set(para)].filter(Boolean);
  if (ids.length > 0) {
    await tx.insert(notificacoes).values(ids.map((utilizadorId) => ({ utilizadorId, ...m })));
    await tx.execute(sql`select pg_notify(${CANAL_NOTIFICACOES}, ${JSON.stringify({ utilizadores: ids })})`);
  }
  const emails =
    ids.length > 0
      ? (await tx.select({ email: utilizadores.email }).from(utilizadores).where(inArray(utilizadores.id, ids))).map((u) => u.email)
      : [];
  depois(() => enviarExternos(m, emails));
}

export async function listarNotificacoes(ctx: Contexto, limite = 20) {
  return db
    .select()
    .from(notificacoes)
    .where(eq(notificacoes.utilizadorId, ctx.utilizador.id))
    .orderBy(desc(notificacoes.criadoEm))
    .limit(limite);
}

export async function contarPorLer(ctx: Contexto) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notificacoes)
    .where(and(eq(notificacoes.utilizadorId, ctx.utilizador.id), eq(notificacoes.lida, false)));
  return r?.n ?? 0;
}

export async function marcarTodasLidas(ctx: Contexto) {
  await db
    .update(notificacoes)
    .set({ lida: true })
    .where(and(eq(notificacoes.utilizadorId, ctx.utilizador.id), eq(notificacoes.lida, false)));
}

// ---------- Canais externos (adaptadores) ----------

let transporte: nodemailer.Transporter | undefined;

async function enviarExternos(m: Mensagem, emails: string[]) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const link = m.link ? new URL(m.link, base).toString() : undefined;
  for (const canal of config().notificacoes.canais) {
    if (canal.tipo === "email") {
      if (!process.env.SMTP_URL || emails.length === 0) continue;
      transporte ??= nodemailer.createTransport(process.env.SMTP_URL);
      await transporte.sendMail({
        from: canal.de,
        to: emails,
        subject: m.titulo,
        text: [m.texto, link].filter(Boolean).join("\n\n"),
      });
    } else {
      const url = process.env[canal.urlEnv];
      if (!url) continue;
      if (canal.eventos.length > 0 && !canal.eventos.includes(m.evento)) continue;
      await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(formatarWebhook(canal.formato, m, link)),
      });
    }
  }
}

/** Formato de cada destino. Teams usa um Adaptive Card (webhook da app Workflows). */
export function formatarWebhook(formato: "teams" | "slack" | "generico", m: Mensagem, link?: string) {
  if (formato === "slack") return { text: [`*${m.titulo}*`, m.texto, link].filter(Boolean).join("\n") };
  if (formato === "teams")
    return {
      type: "message",
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          content: {
            $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
            type: "AdaptiveCard",
            version: "1.4",
            body: [
              { type: "TextBlock", text: m.titulo, weight: "Bolder", wrap: true },
              ...(m.texto ? [{ type: "TextBlock", text: m.texto, wrap: true }] : []),
            ],
            actions: link ? [{ type: "Action.OpenUrl", title: "Abrir na plataforma", url: link }] : [],
          },
        },
      ],
    };
  return { ...m, link };
}
