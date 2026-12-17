import ExcelJS from "exceljs";
import { contextoAtual } from "@/core/auth/sessao";
import { config, moduloAtivo } from "@/core/config";
import { ErroPermissao } from "@/core/erros";
import { todasDespesas } from "@/modules/despesas/service";
import { listarPessoas } from "@/modules/pessoas/service";

/** Exporta uma lista para .xlsx com cabeçalhos legíveis, datas e valores como tipos Excel. */
export async function GET(request: Request, { params }: { params: Promise<{ recurso: string }> }) {
  const ctx = await contextoAtual();
  if (!ctx) return new Response("Sem sessão", { status: 401 });
  const { recurso } = await params;
  const c = config();
  const wb = new ExcelJS.Workbook();
  wb.creator = c.tema.nomeAplicacao;

  try {
    if (recurso === "pessoas" && moduloAtivo("pessoas")) {
      const q = new URL(request.url).searchParams.get("q") ?? undefined;
      const lista = await listarPessoas(ctx, { pesquisa: q, incluirInativos: true });
      const ws = wb.addWorksheet(c.termos.pessoas);
      ws.columns = [
        { header: "Nº", key: "numero", width: 6 },
        { header: "Nome", key: "nome", width: 28 },
        { header: "Email", key: "email", width: 28 },
        { header: "Cargo", key: "cargo", width: 22 },
        { header: c.termos.departamento, key: "departamento", width: 20 },
        { header: "Gestor", key: "gestorNome", width: 24 },
        ...c.camposExtra.pessoas.map((x) => ({ header: x.rotulo, key: `extra_${x.chave}`, width: 20 })),
        { header: "Ativo", key: "ativo", width: 8 },
      ];
      for (const p of lista)
        ws.addRow({ ...p, ativo: p.ativo ? "Sim" : "Não", ...Object.fromEntries(c.camposExtra.pessoas.map((x) => [`extra_${x.chave}`, p.extra[x.chave] ?? ""])) });
      ws.getRow(1).font = { bold: true };
      ws.views = [{ state: "frozen", ySplit: 1 }];
    } else if (recurso === "despesas" && moduloAtivo("despesas")) {
      const lista = await todasDespesas(ctx);
      const ws = wb.addWorksheet(c.termos.despesas);
      ws.columns = [
        { header: "Data", key: "data", width: 12, style: { numFmt: "dd/mm/yyyy" } },
        { header: "Pessoa", key: "pessoaNome", width: 26 },
        { header: "Categoria", key: "categoria", width: 16 },
        { header: "Descrição", key: "descricao", width: 40 },
        { header: "Valor (€)", key: "valor", width: 12, style: { numFmt: "#,##0.00 €" } },
        { header: "Estado", key: "estado", width: 12 },
      ];
      for (const d of lista) ws.addRow({ ...d, data: new Date(`${d.data}T00:00:00Z`), valor: d.valorCentimos / 100 });
      ws.getRow(1).font = { bold: true };
      ws.views = [{ state: "frozen", ySplit: 1 }];
    } else {
      return new Response("Não encontrado", { status: 404 });
    }
  } catch (e) {
    if (e instanceof ErroPermissao) return new Response(e.message, { status: 403 });
    throw e;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const nome = `${recurso}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${nome}"`,
    },
  });
}
