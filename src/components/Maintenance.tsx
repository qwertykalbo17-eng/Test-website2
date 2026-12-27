import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";

export type Mode = "off" | "bets" | "games" | "site";

const OPTIONS: { id: Mode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "bets", label: "Stop bets" },
  { id: "games", label: "Stop bets and games" },
  { id: "site", label: "Close the site" },
];

/** The current mode (null until the first answer), checked every 5 seconds. */
export function useMaintenance() {
  const [mode, setMode] = useState<Mode | null>(null);
  /** the refresh number this tab started with */
  const version = useRef<number | null>(null);
  const reload = useCallback(async () => {
    supabase.rpc("refresh_version").then(({ data, error }) => {
      if (error) return;
      if (version.current === null) version.current = Number(data);
      else if (Number(data) !== version.current) window.location.reload();
    });
    const { data, error } = await supabase.rpc("maintenance_mode");
    if (error) {
      console.error("Error loading maintenance mode:", error);
      setMode((m) => m ?? "off");
    } else setMode(data as Mode);
  }, []);
  useEffect(() => {
    reload();
    const t = setInterval(() => {
      if (!document.hidden) reload();
    }, 5000);
    return () => clearInterval(t);
  }, [reload]);
  return { mode, reload };
}

export function MaintenanceNotice({ title, text }: { title: string; text: string }) {
  return (
    <section className="panel" style={{ textAlign: "center", padding: "48px 16px" }}>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </section>
  );
}

export function MaintenanceAdmin({ mode, onChanged, onError }: { mode: Mode; onChanged: () => void; onError: (m: string) => void }) {
  async function choose(next: Mode) {
    if (next === "site" && !window.confirm("Close the site for everyone except admins?")) return;
    const { error } = await supabase.rpc("admin_set_maintenance", { p_mode: next });
    if (error) onError(error.message);
    onChanged();
  }
  async function refreshAll() {
    if (!window.confirm("Reload the page for everyone who has the site open?")) return;
    const { error } = await supabase.rpc("admin_force_refresh");
    if (error) onError(error.message);
  }
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Maintenance</h2>
        <button className="btn btn--ghost btn--sm" onClick={refreshAll}>
          Refresh everyone
        </button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {OPTIONS.map((o) => (
          <button key={o.id} className={`btn btn--sm ${mode === o.id ? "btn--primary" : "btn--ghost"}`} onClick={() => choose(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}
