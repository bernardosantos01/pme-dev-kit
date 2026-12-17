import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
      <p className="text-5xl font-semibold text-slate-300">404</p>
      <p className="text-slate-600">Esta página não existe ou o módulo não está ativo para esta empresa.</p>
      <Link href="/" className="text-sm text-primaria hover:underline">
        Voltar ao painel
      </Link>
    </div>
  );
}
