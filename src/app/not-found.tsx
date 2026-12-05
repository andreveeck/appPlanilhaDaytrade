import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-xl font-bold">Página não encontrada</h1>
      <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
        O endereço não existe neste app.
      </p>
      <Link href="/" className="btn btn-primary">
        Voltar ao dashboard
      </Link>
    </div>
  );
}
