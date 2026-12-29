import Link from "next/link";

const SECTIONS = [
  {
    href: "/tuner",
    title: "Afinador",
    body: "Guitarras de 6, 7 y 8 cuerdas, bajos de 4 a 6 cuerdas y modo cromático libre.",
    ready: true,
  },
  {
    href: "/harmonica",
    title: "Armónica",
    body: "Mapa de celdas, detector de bends y diagnóstico de lengüetas.",
    ready: true,
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 px-4 py-12">
      <h1 className="rise font-display text-[clamp(3.5rem,14vw,8rem)] leading-[0.85] font-black tracking-tight uppercase">
        Afina
        <br />
        <span className="text-in-tune">al cent.</span>
      </h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((s, i) => (
          <li key={s.href} className="rise" style={{ animationDelay: `${120 + i * 90}ms` }}>
            {s.ready ? (
              <Link
                href={s.href}
                className="group flex min-h-40 flex-col justify-between rounded-md border border-line bg-panel-raised p-6 transition-colors hover:border-ink"
              >
                <span className="font-display text-4xl font-black uppercase">{s.title} →</span>
                <span className="text-lg text-muted">{s.body}</span>
              </Link>
            ) : (
              <div aria-disabled="true" className="flex min-h-40 flex-col justify-between rounded-md border border-dashed border-line p-6">
                <span className="font-display text-4xl font-black uppercase text-muted">{s.title}</span>
                <span className="text-lg text-muted">{s.body} Próximamente.</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
