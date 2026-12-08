import { Loader2 } from "lucide-react";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

function AppFallback() {
  return (
    <main className="app-height flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)]">
      <Loader2 className="w-7 h-7 animate-spin text-teal-600 dark:text-teal-400" />
      <p className="text-xs font-medium text-[var(--text-muted)]">
        Km Başı hazırlanıyor...
      </p>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<AppFallback />}>
      <AppShell />
    </Suspense>
  );
}
