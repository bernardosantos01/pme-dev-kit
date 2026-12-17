import { z } from "zod";
import { contextoAtual } from "@/core/auth/sessao";
import { marcarPresenca, sairPresenca } from "@/core/presenca";

const corpo = z.object({ recurso: z.string().regex(/^[a-z_]+:[0-9a-f-]{36}$/) });

export async function POST(request: Request) {
  const ctx = await contextoAtual();
  if (!ctx) return new Response("Sem sessão", { status: 401 });
  const r = corpo.safeParse(await request.json().catch(() => null));
  if (!r.success) return new Response("Pedido inválido", { status: 400 });
  return Response.json(await marcarPresenca(ctx, r.data.recurso));
}

export async function DELETE(request: Request) {
  const ctx = await contextoAtual();
  if (!ctx) return new Response("Sem sessão", { status: 401 });
  const r = corpo.safeParse(await request.json().catch(() => null));
  if (!r.success) return new Response("Pedido inválido", { status: 400 });
  await sairPresenca(ctx, r.data.recurso);
  return new Response(null, { status: 204 });
}
