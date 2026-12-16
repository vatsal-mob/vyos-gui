import { apiError } from "../api/client";
import UnsavedChanges from "../components/shared/UnsavedChanges";
import PageHeader from "../components/shared/PageHeader";
import { Link } from "react-router-dom";
import { useState } from "react";
import {
  useHostname,
  useSetHostname,
  useNTPServers,
  useSetNTP,
  useSystemUsers,
  useCreateUser,
  useDeleteUser,
  useReboot,
  usePoweroff,
  useConfig,
} from "../hooks/useVyos";
import { APP_VERSION } from "../lib/version";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Loader2,
  Trash2,
  Plus,
  RefreshCw,
  PowerOff,
  FileText,
  Archive,
} from "lucide-react";

function Section({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title">{title}</h2>
        {meta && <span className="panel-meta">{meta}</span>}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export default function System() {
  const { data: hostnameData } = useHostname();
  const setHostname = useSetHostname();
  const [hostname, setHostnameInput] = useState("");

  const { data: ntpData } = useNTPServers();
  const setNTP = useSetNTP();
  const [ntpInput, setNtpInput] = useState("");

  const { data: users } = useSystemUsers();
  const createUser = useCreateUser();
  const deleteUser = useDeleteUser();
  const [newUser, setNewUser] = useState({
    username: "",
    password: "",
    level: "operator",
  });

  const reboot = useReboot();
  const poweroff = usePoweroff();

  const config = useConfig();
  const [showConfig, setShowConfig] = useState(false);

  function handleAddNTP() {
    const servers = [...(ntpData?.servers ?? []), ntpInput.trim()].filter(
      Boolean,
    );
    setNTP.mutate(servers, { onSuccess: () => setNtpInput("") });
  }

  function handleRemoveNTP(s: string) {
    const servers = (ntpData?.servers ?? []).filter((x: string) => x !== s);
    setNTP.mutate(servers);
  }

  return (
    <div className="page-shell">
      <UnsavedChanges
        dirty={Boolean(
          hostname || ntpInput || newUser.username || newUser.password,
        )}
      />
      <PageHeader
        title="System"
        description="Router identity, time sources, login accounts and power controls."
      />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <Section title="Hostname" meta="Staged change">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border border-border bg-muted/40 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Current</span>
              <strong className="font-mono">{hostnameData?.hostname ?? "—"}</strong>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="New hostname"
                placeholder="new-hostname"
                value={hostname}
                onChange={(e) => setHostnameInput(e.target.value)}
              />
              <Button
                onClick={() =>
                  setHostname.mutate(hostname, {
                    onSuccess: () => setHostnameInput(""),
                  })
                }
                disabled={!hostname || setHostname.isPending}
              >
                {setHostname.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  "Stage hostname"
                )}
              </Button>
            </div>
            {setHostname.isError && (
              <p role="alert" className="text-xs text-destructive">
                {apiError(setHostname.error, "Could not stage hostname.")}
              </p>
            )}
          </Section>

          <Section title="NTP servers" meta={`${ntpData?.servers?.length ?? 0} configured`}>
            <div className="border border-border">
              {(ntpData?.servers ?? []).map((s: string) => (
                <div
                  key={s}
                  className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2 text-xs last:border-b-0"
                >
                  <span className="break-all font-mono">{s}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${s}`}
                    className="h-7 w-7 shrink-0"
                    onClick={() => handleRemoveNTP(s)}
                    disabled={setNTP.isPending}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                  </Button>
                </div>
              ))}
              {!(ntpData?.servers ?? []).length && (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  No NTP servers configured
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder="pool.ntp.org"
                aria-label="NTP server"
                value={ntpInput}
                onChange={(e) => setNtpInput(e.target.value)}
              />
              <Button
                onClick={handleAddNTP}
                disabled={!ntpInput || setNTP.isPending}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add
              </Button>
            </div>
          </Section>

          <Section
            title="Login users"
            meta={`${users?.length ?? 0} ${users?.length === 1 ? "account" : "accounts"}`}
          >
            <div className="border border-border">
              {(users ?? []).map(
                (u: { username: string; level: string; full_name: string }) => (
                  <div
                    key={u.username}
                    className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2 text-xs last:border-b-0"
                  >
                    <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                      <span className="font-semibold">{u.username}</span>
                      <span className="font-mono text-[0.6875rem] text-muted-foreground">
                        {u.level}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete user ${u.username}`}
                      className="h-7 w-7 shrink-0"
                      onClick={() => deleteUser.mutate(u.username)}
                      disabled={deleteUser.isPending}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                    </Button>
                  </div>
                ),
              )}
              {!users?.length && (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  No login users configured
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                placeholder="username"
                aria-label="New username"
                value={newUser.username}
                onChange={(e) =>
                  setNewUser((u) => ({ ...u, username: e.target.value }))
                }
              />
              <Input
                type="password"
                placeholder="password"
                aria-label="New user password"
                value={newUser.password}
                onChange={(e) =>
                  setNewUser((u) => ({ ...u, password: e.target.value }))
                }
              />
              <select
                aria-label="User access level"
                className="sm:col-span-2 sm:max-w-[12rem]"
                value={newUser.level}
                onChange={(e) =>
                  setNewUser((u) => ({ ...u, level: e.target.value }))
                }
              >
                <option value="operator">operator</option>
                <option value="admin">admin</option>
              </select>
            </div>
            <Button
              onClick={() =>
                createUser.mutate(newUser, {
                  onSuccess: () =>
                    setNewUser({ username: "", password: "", level: "operator" }),
                })
              }
              disabled={
                !newUser.username || !newUser.password || createUser.isPending
              }
            >
              {createUser.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden />
              )}
              Create User
            </Button>
          </Section>
        </div>

        <div className="grid min-w-0 content-start gap-4">
          <Section title="Backup & restore" meta="Encrypted at rest">
            <div className="toolbar">
              <Button variant="outline" size="sm" asChild>
                <Link to="/backups">
                  <Archive size={14} aria-hidden />
                  Manage backups
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowConfig(true);
                  config.refetch();
                }}
                disabled={config.isFetching}
              >
                {config.isFetching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <FileText className="h-3.5 w-3.5" aria-hidden />
                )}
                View masked config
              </Button>
            </div>
            {showConfig && config.isError && (
              <p role="alert" className="text-xs text-destructive">
                Could not read the running configuration.
              </p>
            )}
            {showConfig && config.isSuccess && (
              <pre className="max-h-96 overflow-auto border border-rail-border bg-rail p-3 font-mono text-[0.6875rem] text-rail-foreground">
                {config.data.config}
              </pre>
            )}
          </Section>

          <Section title="About" meta="Console build">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">VyOS GUI</p>
                <p className="mt-0.5 font-mono text-[0.6875rem] text-muted-foreground">
                  Network Operations Interface
                </p>
              </div>
              <span className="chip">{APP_VERSION}</span>
            </div>
          </Section>

          <Section title="Power" meta="Requires confirmation">
            <p className="text-xs text-muted-foreground">
              Reboot or power off the router only when you can restore access
              manually.
            </p>
            <div className="toolbar">
              <Button
                variant="outline"
                onClick={() => {
                  if (confirm("Reboot the router now?")) reboot.mutate();
                }}
                disabled={reboot.isPending}
              >
                {reboot.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden />
                )}
                Reboot
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (confirm("Power off the router? It will need manual restart."))
                    poweroff.mutate();
                }}
                disabled={poweroff.isPending}
              >
                {poweroff.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <PowerOff className="h-4 w-4" aria-hidden />
                )}
                Power Off
              </Button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
