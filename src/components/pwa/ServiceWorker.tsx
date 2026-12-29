"use client";

import { useEffect, useState } from "react";
import { withBase } from "@/lib/base-path";

/**
 * Registers the service worker in production builds and offers updates
 * instead of applying them mid-session (ARCHITECTURE §8).
 */
export function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let reloading = false;
    // The first install also fires controllerchange (clients.claim); only a
    // replaced worker — an accepted update — should reload the page.
    const hadController = !!navigator.serviceWorker.controller;
    const onControllerChange = () => {
      if (reloading || !hadController) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register(withBase("/sw.js"), { scope: withBase("/") })
      .then((registration) => {
        // Only an *update* waits; the very first install activates directly.
        const track = (worker: ServiceWorker | null) => {
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) setWaiting(worker);
          });
        };
        if (registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting);
        registration.addEventListener("updatefound", () => track(registration.installing));
      })
      .catch(() => {
        // Offline support is best-effort; the app works without it.
      });
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  if (!waiting) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-md border border-ink bg-panel-raised p-3"
    >
      <span>Nueva versión disponible.</span>
      <button
        type="button"
        onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
        className="min-h-12 rounded-md bg-ink px-4 text-sm font-semibold tracking-[0.2em] uppercase text-panel"
      >
        Actualizar
      </button>
    </div>
  );
}
