import type { ReedStatus } from "@/instruments/harmonica/reed-check";

/** RF-H32 status presentation: always icon + text, color is secondary. */
export const STATUS_UI: Record<ReedStatus, { icon: string; label: string; cls: string; color: string }> = {
  pending: { icon: "·", label: "Sin probar", cls: "text-muted", color: "#a7abb2" },
  optimal: { icon: "✓", label: "Óptima", cls: "text-in-tune", color: "#3dff8f" },
  acceptable: { icon: "≈", label: "Aceptable", cls: "text-flat", color: "#ffb020" },
  "out-of-tune": { icon: "✗", label: "Desafinada", cls: "text-sharp", color: "#ff7a6b" },
  blocked: { icon: "⊘", label: "Obstruida / sin respuesta", cls: "text-muted", color: "#a7abb2" },
};

export const STATUS_ORDER: ReedStatus[] = ["optimal", "acceptable", "out-of-tune", "blocked", "pending"];
