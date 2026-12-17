/** Iniciais para avatares ("Ana Costa" → "AC"). Usável no servidor e no browser. */
export function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p.at(-1)![0] : "")).toUpperCase();
}
