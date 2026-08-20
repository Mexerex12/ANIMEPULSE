import { NavLink } from "react-router-dom";
import { useAppStore } from "@/state/store";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: "◧" },
  { to: "/meus-animes", label: "Meus Animes", icon: "▤" },
  { to: "/noticias", label: "Notícias", icon: "◔" },
  { to: "/proximos-episodios", label: "Próximos Episódios", icon: "◷" },
  { to: "/pesquisar", label: "Pesquisar", icon: "⌕" },
  { to: "/configuracoes", label: "Configurações", icon: "⚙" },
];

export default function Sidebar() {
  const unreadCount = useAppStore((s) => s.unreadCount);

  return (
    <aside className="w-60 shrink-0 h-full bg-base-900 border-r border-base-800 flex flex-col">
      <div className="px-5 py-5 flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-accent-500 flex items-center justify-center font-bold text-white">A</div>
        <span className="font-semibold text-lg tracking-tight">AnimePulse</span>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-colors ${
                isActive ? "bg-accent-500/15 text-accent-400 font-medium" : "text-slate-400 hover:bg-base-800 hover:text-slate-200"
              }`
            }
          >
            <span className="flex items-center gap-3">
              <span className="w-4 text-center">{item.icon}</span>
              {item.label}
            </span>
            {item.to === "/noticias" && unreadCount > 0 && (
              <span className="text-xs bg-accent-500 text-white rounded-full px-1.5 py-0.5 min-w-[18px] text-center">
                {unreadCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-4 text-xs text-slate-500 border-t border-base-800">Dados armazenados localmente</div>
    </aside>
  );
}
