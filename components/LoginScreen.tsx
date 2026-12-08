"use client";

import { ArrowRight, ClipboardPaste, Fuel, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

interface LoginScreenProps {
  autoLoginInProgress: boolean;
  initialError?: string | null;
  onLogin: (code: string) => Promise<void>;
}

export function LoginScreen({
  autoLoginInProgress,
  initialError,
  onLogin,
}: LoginScreenProps) {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  const displayError = error ?? initialError ?? null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Lütfen kişisel erişim kodunuzu girin.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(trimmed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Geçersiz erişim kodu"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        // Eğer tam link yapıştırıldıysa ?code= parametresini ayıkla
        const match = text.match(/[?&]code=([^&\s]+)/i);
        const extracted = match ? decodeURIComponent(match[1]) : text.trim();
        setCode(extracted.toUpperCase());
        setError(null);
      }
    } catch {
      setError("Pano okunamadı, kodu elle yapıştırabilirsiniz.");
    }
  }

  return (
    <main className="app-height flex flex-col items-center justify-center px-5 py-10 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-sm p-7 sm:p-8 animate-fade-in">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-800 flex items-center justify-center shadow-md shadow-teal-900/15 mb-4">
            <Fuel className="w-8 h-8 text-white" strokeWidth={2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Km Başı
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1.5 max-w-xs">
            Akaryakıt fişlerinizi tarayın, gerçek yakıt tüketiminizi ve kilometre başı maliyetinizi anında takip edin.
          </p>
        </div>

        {autoLoginInProgress ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-8 h-8 text-teal-600 dark:text-teal-400 animate-spin" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Davet bağlantınız doğrulanıyor...
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Güvenli oturumunuz hazırlanıyor
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="access-code-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2"
              >
                Kişisel Erişim Kodu
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="access-code-input"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="one-time-code"
                  placeholder="YAKIT-7K9M2R4P"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  disabled={submitting}
                  className="w-full h-12 pl-10 pr-12 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono text-sm tracking-wider placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-600 transition"
                />
                <button
                  type="button"
                  onClick={handlePaste}
                  title="Panodan yapıştır"
                  aria-label="Panodan yapıştır"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition"
                >
                  <ClipboardPaste className="w-4 h-4" />
                </button>
              </div>
            </div>

            {displayError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {displayError}
              </div>
            )}

            <button
              id="login-submit-btn"
              type="submit"
              disabled={submitting || !code.trim()}
              className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Doğrulanıyor...
                </>
              ) : (
                <>
                  Giriş Yap
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] flex items-start gap-2.5 text-xs text-[var(--text-muted)]">
          <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            E-posta veya şifre gerekmez. Kişisel davet bağlantınızla tek dokunuşta giriş yapabilir, oturumunuzu bu cihazda güvenle açık tutabilirsiniz.
          </p>
        </div>
      </div>
    </main>
  );
}
