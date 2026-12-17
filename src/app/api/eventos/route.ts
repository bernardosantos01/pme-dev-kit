import { contextoAtual } from "@/core/auth/sessao";
import { ouvinte, type EventoTempoReal } from "@/core/realtime/ouvinte";

/**
 * Server-Sent Events: cada browser mantém esta ligação aberta e recebe as alterações
 * feitas por outros utilizadores, em tempo real.
 */
export async function GET(request: Request) {
  const ctx = await contextoAtual();
  if (!ctx) return new Response("Sem sessão", { status: 401 });
  const o = ouvinte();
  await o.iniciar();

  const enc = new TextEncoder();
  let limpar = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const enviar = (dados: unknown) => controller.enqueue(enc.encode(`data: ${JSON.stringify(dados)}\n\n`));
      const aoEvento = (e: EventoTempoReal) => {
        if (e.tipo === "notificacao") {
          if (e.utilizadores.includes(ctx.utilizador.id)) enviar({ tipo: "notificacao" });
          return;
        }
        enviar(e);
      };
      o.on("evento", aoEvento);
      const batimento = setInterval(() => controller.enqueue(enc.encode(": ping\n\n")), 25_000);
      enviar({ tipo: "ligado" });
      limpar = () => {
        clearInterval(batimento);
        o.off("evento", aoEvento);
      };
      request.signal.addEventListener("abort", () => {
        limpar();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      limpar();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
