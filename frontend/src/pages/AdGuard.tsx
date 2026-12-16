import { useState, useEffect } from "react";
import {
  useAdGuardStatus,
  useAdGuardConfig,
  useEnableAdGuard,
  useDisableAdGuard,
  useUpdateAdGuardConfig,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Loader2, ShieldCheck, ExternalLink, Settings } from "lucide-react";

interface AdGuardConfig {
  image: string;
  web_port: number;
  dns_port: number;
  allow_host_networks: boolean;
  config_volume_source: string;
  restart: string;
  ports: { name: string; source: number; destination: number; protocol: string }[];
}

function StatusBadge({
  running,
  running_status,
}: {
  running: boolean;
  running_status: string;
}) {
  const label = running
    ? "Running"
    : running_status === "not-found"
      ? "Not started"
      : running_status;
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[0.6875rem] font-semibold " +
        (running
          ? "border-success/35 bg-success/5 text-success"
          : "border-border bg-muted text-muted-foreground")
      }
    >
      <span
        aria-hidden
        className={`state-mark ${running ? "state-live" : "state-off"}`}
      />
      {label}
    </span>
  );
}

export default function AdGuard() {
  const { data: status, isLoading: statusLoading } = useAdGuardStatus();
  const { data: configData, isLoading: configLoading } = useAdGuardConfig();
  const enableAdGuard = useEnableAdGuard();
  const disableAdGuard = useDisableAdGuard();
  const updateConfig = useUpdateAdGuardConfig();

  const configured: boolean = status?.configured ?? false;

  const [form, setForm] = useState({
    image: "docker.io/adguard/adguardhome:latest",
    web_port: "3000",
    dns_port: "53",
    config_volume_source: "/config/adguard",
    restart: "on-failure",
    allow_host_networks: true,
  });
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (configData && !dirty) {
      setForm({
        image: configData.image ?? form.image,
        web_port: String(configData.web_port ?? 3000),
        dns_port: String(configData.dns_port ?? 53),
        config_volume_source:
          configData.config_volume_source ?? form.config_volume_source,
        restart: configData.restart ?? form.restart,
        allow_host_networks: configData.allow_host_networks ?? true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configData]);

  function handleChange(field: string, value: string | boolean) {
    setForm((f) => ({ ...f, [field]: value }));
    setDirty(true);
    setSaved(false);
  }

  async function handleSave() {
    await updateConfig.mutateAsync({
      image: form.image,
      web_port: Number(form.web_port),
      dns_port: Number(form.dns_port),
      config_volume_source: form.config_volume_source,
      restart: form.restart,
      allow_host_networks: form.allow_host_networks,
    });
    setDirty(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  if (statusLoading) {
    return (
      <div className="page-shell">
        <PageHeader
          title="AdGuard Home"
          description="Network-wide DNS ad blocking and privacy filtering."
        />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </div>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="page-shell">
        <PageHeader
          title="AdGuard Home"
          description="Network-wide DNS ad blocking and privacy filtering."
          actions={<StatusBadge running={false} running_status="Disabled" />}
        />

        <section className="panel max-w-3xl">
          <div className="panel-header">
            <h2 className="panel-title">AdGuard Home is not enabled</h2>
            <span className="panel-meta">Container add-on</span>
          </div>
          <div className="panel-body">
            <p className="text-xs leading-relaxed text-muted-foreground">
              AdGuard Home is a network-wide DNS ad blocker and privacy filter.
              Enabling it creates a VyOS container with the following defaults:
            </p>
            <dl className="grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2">
              {[
                ["Container image", "adguard/adguardhome:latest"],
                ["Web UI", "port 3000"],
                ["DNS", "ports 53 (TCP + UDP)"],
                ["Config volume", "/config/adguard"],
              ].map(([label, value]) => (
                <div key={label} className="bg-card px-3 py-2">
                  <dt className="text-[0.625rem] text-muted-foreground">{label}</dt>
                  <dd className="mt-1 break-all font-mono text-xs">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">
              Host networking is enabled by default. You can adjust all settings
              after enabling.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => enableAdGuard.mutate()}
                disabled={enableAdGuard.isPending}
              >
                {enableAdGuard.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                )}
                Enable AdGuard Home
              </Button>
              {enableAdGuard.isError && (
                <p role="alert" className="text-xs text-destructive">
                  {String(enableAdGuard.error)}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const webUrl = `http://${status?.host ?? window.location.hostname}:${status?.web_port ?? 3000}`;
  const ports = (configData as AdGuardConfig | undefined)?.ports ?? [];

  return (
    <div className="page-shell">
      <PageHeader
        title="AdGuard Home"
        description="Network-wide DNS ad blocking and privacy filtering."
        actions={
          <>
            <StatusBadge
              running={status?.running ?? false}
              running_status={status?.running_status ?? "unknown"}
            />
            <ConfirmDialog
              trigger={
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                >
                  Disable
                </Button>
              }
              title="Disable AdGuard Home?"
              description="This will delete the AdGuard container configuration from VyOS. The container will stop and its VyOS config will be removed."
              confirmLabel="Disable"
              destructive
              onConfirm={() => disableAdGuard.mutate()}
            />
          </>
        }
      />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Quick access</h2>
            <span className="panel-meta">Container endpoints</span>
          </div>
          <div className="panel-body">
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={webUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  Open AdGuard UI
                  <span className="font-mono text-muted-foreground">
                    :{status?.web_port ?? 3000}
                  </span>
                </a>
              </Button>
              <div className="flex items-center gap-2 rounded border border-border bg-muted/40 px-2.5 py-1.5 text-[0.6875rem] text-muted-foreground">
                DNS
                <span className="font-mono text-foreground">
                  {status?.host ?? window.location.hostname}:
                  {status?.dns_port ?? 53}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Port mappings</h2>
            <span className="panel-meta">{ports.length} mappings</span>
          </div>
          {configLoading ? (
            <div className="px-3 py-4 text-muted-foreground sm:px-4">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Host</th>
                    <th scope="col">Container</th>
                    <th scope="col">Protocol</th>
                  </tr>
                </thead>
                <tbody>
                  {ports.map((p) => (
                    <tr key={`${p.name}-${p.protocol}`}>
                      <td className="font-mono font-semibold">{p.name}</td>
                      <td className="font-mono">{p.source}</td>
                      <td className="font-mono">{p.destination}</td>
                      <td>
                        <span className="chip">{p.protocol}</span>
                      </td>
                    </tr>
                  ))}
                  {!ports.length && (
                    <tr>
                      <td colSpan={4} className="empty-state">
                        No ports configured
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title flex items-center gap-2">
            <Settings className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            Container configuration
          </h2>
          <span className="panel-meta">Stored in VyOS container config</span>
        </div>
        <div className="panel-body">
          {configLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label>Container Image</Label>
                  <Input
                    value={form.image}
                    onChange={(e) => handleChange("image", e.target.value)}
                    className="font-mono"
                    placeholder="docker.io/adguard/adguardhome:latest"
                  />
                  <p className="text-[0.6875rem] text-muted-foreground">
                    Change the tag to pin a specific version (e.g.{" "}
                    <span className="font-mono">:v0.107.52</span>).
                  </p>
                </div>

                <div className="space-y-1">
                  <Label>Web UI Port</Label>
                  <Input
                    type="number"
                    value={form.web_port}
                    onChange={(e) => handleChange("web_port", e.target.value)}
                    min={1}
                    max={65535}
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label>DNS Port</Label>
                  <Input
                    type="number"
                    value={form.dns_port}
                    onChange={(e) => handleChange("dns_port", e.target.value)}
                    min={1}
                    max={65535}
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label>Config Volume Path (host)</Label>
                  <Input
                    value={form.config_volume_source}
                    onChange={(e) =>
                      handleChange("config_volume_source", e.target.value)
                    }
                    className="font-mono"
                    placeholder="/config/adguard"
                  />
                  <p className="text-[0.6875rem] text-muted-foreground">
                    Directory on the VyOS filesystem where AdGuard stores its
                    configuration.
                  </p>
                </div>

                <div className="space-y-1">
                  <Label>Restart Policy</Label>
                  <select
                    className="w-full"
                    value={form.restart}
                    onChange={(e) => handleChange("restart", e.target.value)}
                  >
                    <option value="on-failure">on-failure</option>
                    <option value="always">always</option>
                    <option value="unless-stopped">unless-stopped</option>
                    <option value="no">no</option>
                  </select>
                </div>

                <div className="flex items-end gap-3 pb-1">
                  <button
                    type="button"
                    role="switch"
                    aria-label="Allow host networks"
                    aria-checked={form.allow_host_networks}
                    onClick={() =>
                      handleChange(
                        "allow_host_networks",
                        !form.allow_host_networks,
                      )
                    }
                    className="switch-track"
                  >
                    <span className="switch-thumb" />
                  </button>
                  <Label
                    className="cursor-pointer"
                    onClick={() =>
                      handleChange(
                        "allow_host_networks",
                        !form.allow_host_networks,
                      )
                    }
                  >
                    Allow host networks
                  </Label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
                <Button
                  onClick={handleSave}
                  disabled={!dirty || updateConfig.isPending}
                  size="sm"
                >
                  {updateConfig.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  )}
                  Save Changes
                </Button>
                {saved && (
                  <span role="status" className="text-xs text-success">
                    Saved
                  </span>
                )}
                {updateConfig.isError && (
                  <span role="alert" className="text-xs text-destructive">
                    {String(updateConfig.error)}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
