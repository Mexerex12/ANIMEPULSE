import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings, CheckInterval } from "@/types";
import { DEFAULT_SETTINGS } from "@/types";
import { getSettings, saveSettings } from "@/db/client";
import { clearAllCaches } from "@/services/cache";
import { useAppStore } from "@/state/store";

const INTERVAL_OPTIONS: { value: CheckInterval; label: string }[] = [
  { value: 15, label: "A cada 15 minutos" },
  { value: 30, label: "A cada 30 minutos" },
  { value: 60, label: "A cada 1 hora" },
  { value: 180, label: "A cada 3 horas" },
  { value: 0, label: "Manualmente" },
];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between py-2.5 cursor-pointer">
      <span className="text-sm text-slate-300">{label}</span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-10 h-6 rounded-full transition-colors relative ${checked ? "bg-accent-500" : "bg-base-700"}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform ${checked ? "translate-x-4.5 left-0.5" : "left-0.5"}`} />
      </button>
    </label>
  );
}

export default function Settings() {
  const [settings, setLocalSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [savedTick, setSavedTick] = useState(false);
  const storeSetSettings = useAppStore((s) => s.setSettings);

  useEffect(() => {
    getSettings(DEFAULT_SETTINGS).then((s) => {
      setLocalSettings(s);
      setLoading(false);
    });
  }, []);

  async function persist(next: AppSettings) {
    setLocalSettings(next);
    storeSetSettings(next);
    await saveSettings(next);
    if (next.checkIntervalMinutes !== settings.checkIntervalMinutes) {
      try {
        await invoke("set_monitor_interval_minutes", { minutes: next.checkIntervalMinutes });
      } catch (err) {
        console.error("Failed to update native ticker interval", err);
      }
    }
    setSavedTick(true);
    setTimeout(() => setSavedTick(false), 1500);
  }

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    persist({ ...settings, [key]: value });
  }

  function handleExport() {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "animepulse-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        persist({ ...DEFAULT_SETTINGS, ...parsed });
      } catch {
        alert("Arquivo de configurações inválido.");
      }
    };
    reader.readAsText(file);
  }

  if (loading) {
    return <div className="p-8 text-slate-500 text-sm">Carregando configurações...</div>;
  }

  return (
    <div className="p-8 space-y-8 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Configurações</h1>
        {savedTick && <span className="text-xs text-emerald-400">Salvo ✓</span>}
      </div>

      <section className="bg-base-900 border border-base-800 rounded-xl p-5 space-y-1">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Monitoramento</h2>
        <div>
          <label className="text-xs text-slate-500 block mb-1.5">Intervalo de atualização</label>
          <select
            value={settings.checkIntervalMinutes}
            onChange={(e) => update("checkIntervalMinutes", Number(e.target.value) as CheckInterval)}
            className="w-full bg-base-800 border border-base-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent-500"
          >
            {INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <Toggle checked={settings.autoMonitor} onChange={(v) => update("autoMonitor", v)} label="Monitorar automaticamente" />
      </section>

      <section className="bg-base-900 border border-base-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-1">Notificações</h2>
        <div className="divide-y divide-base-800">
          <Toggle checked={settings.notifyEpisodes} onChange={(v) => update("notifyEpisodes", v)} label="Novos episódios" />
          <Toggle checked={settings.notifySeasons} onChange={(v) => update("notifySeasons", v)} label="Novas temporadas" />
          <Toggle checked={settings.notifyMovies} onChange={(v) => update("notifyMovies", v)} label="Filmes" />
          <Toggle checked={settings.notifyTrailers} onChange={(v) => update("notifyTrailers", v)} label="Trailers" />
          <Toggle checked={settings.notifyNews} onChange={(v) => update("notifyNews", v)} label="Notícias" />
          <Toggle checked={settings.notifyMerchandise} onChange={(v) => update("notifyMerchandise", v)} label="Merchandise" />
        </div>
      </section>

      <section className="bg-base-900 border border-base-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Interface</h2>
        <label className="text-xs text-slate-500 block mb-1.5">Tema</label>
        <select
          value={settings.theme}
          onChange={(e) => update("theme", e.target.value as AppSettings["theme"])}
          className="w-full bg-base-800 border border-base-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent-500"
        >
          <option value="dark">Dark</option>
          <option value="light">Light</option>
          <option value="system">System</option>
        </select>
        <p className="text-xs text-slate-500 mt-2">Light mode é reservado para uma próxima versão — o app usa dark mode por padrão.</p>
      </section>

      <section className="bg-base-900 border border-base-800 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-300 mb-1">Dados</h2>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => clearAllCaches()} className="text-xs px-3 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors">
            Limpar cache
          </button>
          <button onClick={handleExport} className="text-xs px-3 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors">
            Exportar configurações
          </button>
          <label className="text-xs px-3 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors cursor-pointer">
            Importar configurações
            <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
          </label>
        </div>
      </section>
    </div>
  );
}
