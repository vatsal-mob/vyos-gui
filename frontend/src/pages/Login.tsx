import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { useAuthStore } from "../store/auth";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck,
} from "lucide-react";

const capabilities = [
  { label: "Management ports", detail: "17 router areas, one sweep" },
  { label: "Staged review", detail: "Masked diffs before apply" },
  { label: "Recovery", detail: "Encrypted snapshots" },
  { label: "Health history", detail: "1h to 30d comparisons" },
];

export default function Login() {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);

  const [form, setForm] = useState({
    username: "admin",
    password: "",
    vyos_host: "",
    vyos_ssh_user: "",
    vyos_ssh_password: "",
    vyos_api_key: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload: Record<string, string> = {
        username: form.username,
        password: form.password,
      };
      if (form.vyos_host) payload.vyos_host = form.vyos_host;
      if (form.vyos_ssh_user) payload.vyos_ssh_user = form.vyos_ssh_user;
      if (form.vyos_ssh_password)
        payload.vyos_ssh_password = form.vyos_ssh_password;
      if (form.vyos_api_key) payload.vyos_api_key = form.vyos_api_key;

      const { data } = await api.post("/auth/login", payload);
      login(data.username);
      navigate("/dashboard");
    } catch (err: unknown) {
      const detail = (
        err as { response?: { data?: { detail?: string } } }
      )?.response?.data?.detail;
      setError(detail || "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(420px,1.05fr)]">
      <section className="flex min-w-0 flex-col justify-between bg-rail px-5 py-7 text-rail-foreground sm:px-8 lg:px-10 lg:py-10">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <svg
              width="32"
              height="32"
              viewBox="0 0 26 26"
              fill="none"
              aria-hidden
              className="shrink-0"
            >
              <rect
                x="3"
                y="8"
                width="20"
                height="11"
                rx="2"
                stroke="hsl(var(--rail-muted))"
                strokeWidth="1.5"
              />
              <path
                d="M7 12v3M10.5 12v3M14 12v3M17.5 12v3"
                stroke="hsl(var(--orange))"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M8 5l5 5 5-5"
                stroke="white"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="min-w-0">
              <div className="text-[18px] font-bold leading-tight text-white">
                VyOS GUI
              </div>
              <div className="mt-0.5 font-mono text-[10.5px] text-rail-muted">
                Single-router console
              </div>
            </div>
          </div>

          <div className="mt-8 max-w-md lg:mt-16">
            <h1 className="text-[1.7rem] font-bold leading-[1.12] tracking-[-0.025em] text-white sm:text-[2rem]">
              Router operations, wired into one console.
            </h1>
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-rail-muted">
              Inspect live state, review staged changes, and keep recovery
              close at hand without memorising VyOS CLI syntax.
            </p>
          </div>

          <div className="mt-7 grid max-w-md grid-cols-2 gap-px overflow-hidden rounded border border-rail-border bg-rail-border">
            {capabilities.map((item) => (
              <div key={item.label} className="min-w-0 bg-rail p-3">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                  <ShieldCheck
                    size={12}
                    aria-hidden
                    className="shrink-0 text-rail-muted"
                  />
                  {item.label}
                </div>
                <p className="mt-1 font-mono text-[10px] leading-snug text-rail-muted">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-8 hidden font-mono text-[10.5px] text-rail-muted lg:block">
          Self-hosted · one router per deployment
        </p>
      </section>

      <section className="flex min-w-0 items-center justify-center bg-card px-4 py-8 sm:px-8 lg:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <h2 className="text-[1.4rem] font-bold leading-tight tracking-[-0.02em] text-foreground">
              Sign in to VyOS GUI
            </h2>
            <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
              Use your GUI account. Router overrides for this session are
              available below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
                required
                autoComplete="username"
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                required
                autoComplete="current-password"
                className="h-10"
              />
            </div>

            <button
              type="button"
              aria-expanded={showAdvanced}
              aria-controls="advanced-settings"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex min-h-8 items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {showAdvanced ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
              Advanced settings
            </button>

            {showAdvanced && (
              <div
                id="advanced-settings"
                className="space-y-3 rounded border border-border bg-secondary/40 p-3"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="vyos_host">VyOS Host</Label>
                  <Input
                    id="vyos_host"
                    placeholder="10.10.10.1"
                    value={form.vyos_host}
                    onChange={(e) =>
                      setForm({ ...form, vyos_host: e.target.value })
                    }
                    className="font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="vyos_ssh_user">SSH User</Label>
                    <Input
                      id="vyos_ssh_user"
                      placeholder="vyos"
                      value={form.vyos_ssh_user}
                      onChange={(e) =>
                        setForm({ ...form, vyos_ssh_user: e.target.value })
                      }
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="vyos_ssh_password">SSH Pass</Label>
                    <Input
                      id="vyos_ssh_password"
                      type="password"
                      value={form.vyos_ssh_password}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          vyos_ssh_password: e.target.value,
                        })
                      }
                      className="font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="vyos_api_key">
                    API Key{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="vyos_api_key"
                    value={form.vyos_api_key}
                    onChange={(e) =>
                      setForm({ ...form, vyos_api_key: e.target.value })
                    }
                    className="font-mono"
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden
                />
                <p className="min-w-0 break-words text-[0.8125rem]">
                  {error}
                </p>
              </div>
            )}

            <Button type="submit" disabled={loading} className="h-10 w-full">
              {loading && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              )}
              {loading ? "Signing in…" : "Sign In"}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
