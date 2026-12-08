"use client";

import { BarChart3, Camera, Gauge, History, Settings } from "lucide-react";

export type AppTab = "dashboard" | "stats" | "history" | "settings";

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenScan: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenScan,
}: BottomNavProps) {
  const leftTabs: Array<{ id: AppTab; label: string; icon: typeof Gauge }> = [
    { id: "dashboard", label: "Özet", icon: Gauge },
    { id: "stats", label: "İstatistik", icon: BarChart3 },
  ];

  const rightTabs: Array<{ id: AppTab; label: string; icon: typeof Gauge }> = [
    { id: "history", label: "Geçmiş", icon: History },
    { id: "settings", label: "Ayarlar", icon: Settings },
  ];

  function renderTabButton(tab: {
    id: AppTab;
    label: string;
    icon: typeof Gauge;
  }) {
    const Icon = tab.icon;
    const active = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        id={`nav-tab-${tab.id}`}
        type="button"
        onClick={() => onSelectTab(tab.id)}
        aria-current={active ? "page" : undefined}
        className={`flex flex-col items-center justify-center gap-1 py-1.5 px-2 rounded-xl transition ${
          active
            ? "text-teal-600 dark:text-teal-400"
            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
        <span
          className={`text-[11px] leading-none ${
            active ? "font-semibold" : "font-medium"
          }`}
        >
          {tab.label}
        </span>
      </button>
    );
  }

  return (
    <nav
      aria-label="Ana gezinme"
      className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none"
    >
      <div className="max-w-md mx-auto pointer-events-auto bg-[var(--bg-card)]/92 backdrop-blur-xl border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-safe">
        <div className="grid grid-cols-5 items-end">
          {leftTabs.map(renderTabButton)}

          <div className="flex flex-col items-center justify-center -mt-6">
            <button
              id="fab-scan-receipt"
              type="button"
              onClick={onOpenScan}
              aria-label="Fiş Tara"
              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 hover:from-teal-600 hover:to-emerald-800 active:scale-95 text-white shadow-lg shadow-teal-900/25 ring-4 ring-[var(--bg-card)] flex items-center justify-center transition"
            >
              <Camera className="w-6 h-6" strokeWidth={2.2} />
            </button>
            <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 mt-1 leading-none">
              Fiş Tara
            </span>
          </div>

          {rightTabs.map(renderTabButton)}
        </div>
      </div>
    </nav>
  );
}
