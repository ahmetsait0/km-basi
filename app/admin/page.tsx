"use client";

import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { formatDateTime } from "@/lib/format";
import type { AdminUserSummary } from "@/lib/types";

interface CreatedInvite {
  user: AdminUserSummary;
  accessCode: string;
  inviteUrl: string;
  whatsappUrl: string;
}

export default function AdminInvitePage() {
  const [adminKey, setAdminKey] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [latestInvite, setLatestInvite] = useState<CreatedInvite | null>(null);

  const [copiedField, setCopiedField] = useState<"url" | "code" | null>(null);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  const fetchUsers = useCallback(async (key: string) => {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/admin/invite", {
        method: "GET",
        headers: { "x-admin-key": key },
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        users?: AdminUserSummary[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Geçersiz yönetici anahtarı");
      }
      setUsers(data.users ?? []);
      return true;
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    const key = adminKey.trim();
    if (!key) {
      setAuthError("Lütfen ADMIN_KEY değerini girin.");
      return;
    }
    setVerifying(true);
    setAuthError(null);
    try {
      await fetchUsers(key);
      setAuthenticated(true);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Geçersiz yönetici anahtarı"
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleCreateInvite(e: FormEvent) {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setCreateError("Lütfen en az 2 karakterli bir kullanıcı adı girin.");
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/admin/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": adminKey.trim(),
        },
        body: JSON.stringify({ displayName: trimmed }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<CreatedInvite> & {
        error?: string;
      };

      if (!res.ok || !data.user || !data.accessCode || !data.inviteUrl || !data.whatsappUrl) {
        throw new Error(data.error || "Davet bağlantısı oluşturulamadı.");
      }

      setLatestInvite({
        user: data.user,
        accessCode: data.accessCode,
        inviteUrl: data.inviteUrl,
        whatsappUrl: data.whatsappUrl,
      });
      setUsers((prev) => [data.user as AdminUserSummary, ...prev]);
      setDisplayName("");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(target: AdminUserSummary) {
    setTogglingUserId(target.id);
    try {
      const res = await fetch("/api/admin/invite", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": adminKey.trim(),
        },
        body: JSON.stringify({
          userId: target.id,
          isActive: !target.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: { id: string; isActive: boolean };
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Kullanıcı durumu güncellenemedi.");
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, isActive: data.user!.isActive } : u
        )
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "İşlem başarısız.");
    } finally {
      setTogglingUserId(null);
    }
  }

  async function copyText(text: string, field: "url" | "code") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <main className="app-height bg-[var(--bg-canvas)] px-4 py-8">
      <div className="max-w-lg mx-auto space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Km Başı Yönetim
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight">
              Davet Kodu ve Erişim Yönetimi
            </h1>
          </div>
          <Link
            href="/"
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 whitespace-nowrap transition"
          >
            Uygulamaya Dön
          </Link>
        </header>

        {!authenticated ? (
          <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-teal-600/12 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Yönetici Doğrulaması
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Devam etmek için sunucudaki ADMIN_KEY değerini girin
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-key-input"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  ADMIN_KEY
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-key-input"
                    type="password"
                    autoComplete="off"
                    placeholder="Yönetici anahtarını girin"
                    value={adminKey}
                    onChange={(e) => {
                      setAdminKey(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>
              </div>

              {authError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {authError}
                </div>
              )}

              <button
                id="admin-unlock-btn"
                type="submit"
                disabled={verifying || !adminKey.trim()}
                className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
              >
                {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
                Paneli Aç
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* Yeni Davet Oluştur */}
            <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Yeni Kişisel Erişim Kodu Oluştur
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Kod yalnızca bir kez gösterilir; veritabanında sadece SHA-256 özeti saklanır.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateInvite} className="flex gap-2">
                <input
                  id="admin-display-name"
                  type="text"
                  required
                  placeholder="Arkadaşının adı (örn: Mert)"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="flex-1 h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
                <button
                  id="admin-create-invite-btn"
                  type="submit"
                  disabled={creating || !displayName.trim()}
                  className="h-11 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 transition"
                >
                  {creating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  Üret
                </button>
              </form>

              {createError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {createError}
                </div>
              )}

              {latestInvite && (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/60 p-4 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      {latestInvite.user.displayName} için davet hazır
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(latestInvite.accessCode, "code")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-800 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-200"
                    >
                      {latestInvite.accessCode}
                      {copiedField === "code" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-emerald-200/80 dark:border-emerald-900/50 p-2.5 font-mono text-[11px] text-[var(--text-primary)] break-all">
                    {latestInvite.inviteUrl}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(latestInvite.inviteUrl, "url")}
                      className="h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      {copiedField === "url" ? (
                        <>
                          <Check className="w-4 h-4" />
                          Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Linki Kopyala
                        </>
                      )}
                    </button>
                    <a
                      href={latestInvite.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Gönder
                    </a>
                  </div>
                </div>
              )}
            </section>

            {/* Kullanıcı Listesi ve Erişim İptali */}
            <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Kayıtlı Kullanıcılar ({users.length})
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={loadingUsers}
                  onClick={() => void fetchUsers(adminKey.trim())}
                  className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
                  aria-label="Listeyi yenile"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loadingUsers ? "animate-spin" : ""}`}
                  />
                </button>
              </div>

              {users.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-5">
                  Henüz kullanıcı oluşturulmadı. Yukarıdan ilk kişisel erişim kodunu oluşturabilirsiniz.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {users.map((u) => {
                    const busy = togglingUserId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {u.displayName}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                u.isActive
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                  : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {u.isActive ? (
                                <>
                                  <ShieldCheck className="w-3 h-3" />
                                  Aktif
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="w-3 h-3" />
                                  Kapalı
                                </>
                              )}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {formatDateTime(u.createdAt)} · {u.vehicleCount} araç ·{" "}
                            {u.recordCount} kayıt
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(u)}
                          className={`h-8 px-3 rounded-xl text-xs font-semibold shrink-0 flex items-center gap-1.5 transition ${
                            u.isActive
                              ? "bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300"
                              : "bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                          {u.isActive ? "Erişimi Kapat" : "Yeniden Aç"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
