/** Cálculos de datas para férias, sem dependências externas. Datas no formato AAAA-MM-DD. */

function pascoa(ano: number): Date {
  // Algoritmo de Meeus/Jones/Butcher (calendário gregoriano).
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const somarDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Feriados nacionais de Portugal, mais os municipais e o Carnaval se a configuração o pedir. */
export function feriados(ano: number, opcoes: { municipais?: string[]; carnaval?: boolean } = {}): Map<string, string> {
  const p = pascoa(ano);
  const f = new Map<string, string>([
    [`${ano}-01-01`, "Ano Novo"],
    [iso(somarDias(p, -2)), "Sexta-feira Santa"],
    [iso(p), "Páscoa"],
    [`${ano}-04-25`, "Dia da Liberdade"],
    [`${ano}-05-01`, "Dia do Trabalhador"],
    [iso(somarDias(p, 60)), "Corpo de Deus"],
    [`${ano}-06-10`, "Dia de Portugal"],
    [`${ano}-08-15`, "Assunção de Nossa Senhora"],
    [`${ano}-10-05`, "Implantação da República"],
    [`${ano}-11-01`, "Dia de Todos os Santos"],
    [`${ano}-12-01`, "Restauração da Independência"],
    [`${ano}-12-08`, "Imaculada Conceição"],
    [`${ano}-12-25`, "Natal"],
  ]);
  if (opcoes.carnaval) f.set(iso(somarDias(p, -47)), "Carnaval");
  for (const md of opcoes.municipais ?? []) if (!f.has(`${ano}-${md}`)) f.set(`${ano}-${md}`, "Feriado municipal");
  return f;
}

/** Dias úteis entre duas datas (inclusive), sem fins de semana nem feriados. */
export function diasUteis(inicio: string, fim: string, opcoes: { municipais?: string[]; carnaval?: boolean } = {}): number {
  let d = new Date(`${inicio}T00:00:00Z`);
  const f = new Date(`${fim}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || Number.isNaN(f.getTime()) || f < d) return 0;
  const cache = new Map<number, Map<string, string>>();
  let n = 0;
  while (d <= f) {
    const dia = d.getUTCDay();
    const ano = d.getUTCFullYear();
    if (!cache.has(ano)) cache.set(ano, feriados(ano, opcoes));
    if (dia !== 0 && dia !== 6 && !cache.get(ano)!.has(iso(d))) n++;
    d = somarDias(d, 1);
  }
  return n;
}
