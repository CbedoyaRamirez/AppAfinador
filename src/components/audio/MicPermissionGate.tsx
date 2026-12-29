"use client";

import type { ReactNode } from "react";
import type { MicErrorKind } from "@/audio/permissions";
import { useEngineStore } from "@/state/engine";

const ERRORS: Record<MicErrorKind, { title: string; help: string }> = {
  denied: {
    title: "Permiso de micrófono denegado",
    help: "Abre los permisos del sitio (icono junto a la dirección), permite el micrófono y vuelve a intentarlo.",
  },
  "not-found": {
    title: "No se encontró ningún micrófono",
    help: "Conecta un micrófono o revisa que el dispositivo esté habilitado en el sistema.",
  },
  busy: {
    title: "El micrófono está en uso",
    help: "Cierra otras apps que estén usando el micrófono (llamadas, grabadoras) y vuelve a intentarlo.",
  },
  "insecure-context": {
    title: "Conexión no segura",
    help: "El navegador solo permite el micrófono en sitios HTTPS. Abre la app desde su dirección segura.",
  },
  unsupported: {
    title: "Navegador no compatible",
    help: "Usa una versión reciente de Chrome, Edge, Safari (iOS 16+) o Firefox.",
  },
};

/** Explains mic use before asking, and handles every failure state (RF-U06). */
export function MicPermissionGate({
  onStart,
  hideGate = false,
  children,
}: {
  onStart: () => void;
  /** Render nothing (instead of the prompt) while the mic is off. */
  hideGate?: boolean;
  children: ReactNode;
}) {
  const status = useEngineStore((s) => s.status);
  const error = useEngineStore((s) => s.error);

  if (status === "running" || status === "suspended") return <>{children}</>;
  if (hideGate) return null;

  const info = status === "error" && error ? ERRORS[error] : null;
  return (
    <section className="rise mx-auto flex w-full max-w-md flex-col items-center gap-6 px-4 py-16 text-center">
      <svg viewBox="0 0 48 48" className="h-16 w-16 text-ink" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x="17" y="5" width="14" height="24" rx="7" />
        <path d="M10 23a14 14 0 0 0 28 0M24 37v6M16 43h16" strokeLinecap="round" />
      </svg>
      {info ? (
        <div role="alert" className="flex flex-col gap-2">
          <h2 className="font-display text-3xl font-black tracking-wide uppercase text-sharp">{info.title}</h2>
          <p className="text-lg text-muted">{info.help}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-4xl font-black tracking-wide uppercase">Necesito escucharte</h2>
          <p className="text-lg text-muted">
            El afinador usa el micrófono para detectar la nota. El audio se procesa en tu dispositivo y nunca sale de él.
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={onStart}
        disabled={status === "requesting-permission"}
        className="min-h-14 rounded-md bg-ink px-8 text-lg font-semibold tracking-[0.2em] uppercase text-panel disabled:opacity-60"
      >
        {status === "requesting-permission" ? "Esperando permiso…" : info ? "Reintentar" : "Activar micrófono"}
      </button>
    </section>
  );
}
