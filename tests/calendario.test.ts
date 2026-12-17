import { describe, expect, it } from "vitest";
import { diasUteis, feriados } from "@/modules/ferias/calendario";
import { paraCentimos } from "@/modules/despesas/service";

describe("calendário de férias", () => {
  it("calcula os feriados móveis de 2026", () => {
    const f = feriados(2026);
    expect(f.get("2026-04-03")).toBe("Sexta-feira Santa");
    expect(f.get("2026-04-05")).toBe("Páscoa");
    expect(f.get("2026-06-04")).toBe("Corpo de Deus");
    expect(f.has("2026-02-17")).toBe(false);
    expect(feriados(2026, { carnaval: true }).get("2026-02-17")).toBe("Carnaval");
  });

  it("conta só dias úteis, sem fins de semana nem feriados", () => {
    // 21 a 31 de dezembro de 2026: 9 dias de semana, menos o Natal (sexta, 25)
    expect(diasUteis("2026-12-21", "2026-12-31")).toBe(8);
    expect(diasUteis("2026-12-26", "2026-12-27")).toBe(0);
    expect(diasUteis("2026-06-12", "2026-06-15")).toBe(2);
    expect(diasUteis("2026-06-12", "2026-06-15", { municipais: ["06-13", "06-15"] })).toBe(1);
    expect(diasUteis("2026-12-31", "2026-12-21")).toBe(0);
  });
});

describe("valores de despesas", () => {
  it("aceita o formato português", () => {
    expect(paraCentimos("12,50")).toBe(1250);
    expect(paraCentimos("1.234,5")).toBe(123450);
    expect(paraCentimos("7")).toBe(700);
    expect(paraCentimos("12,505")).toBeNull();
    expect(paraCentimos("abc")).toBeNull();
  });
});
