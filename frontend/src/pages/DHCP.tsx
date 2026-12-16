import { useState } from "react";
import {
  useDHCPPools,
  useDHCPLeases,
  useCreateDHCPPool,
  useDeleteDHCPPool,
  useCreateStaticMapping,
  useStaticMappings,
  useDeleteStaticMapping,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Plus, Trash2, Loader2, Pin } from "lucide-react";

interface DHCPPool {
  name: string;
  subnet: string;
  range_start: string;
  range_stop: string;
  default_router: string;
  dns_servers: string[];
  lease: number;
  description: string;
}

interface DHCPLease {
  ip: string;
  mac: string;
  hostname: string;
  expiry: string;
  pool: string;
  state: string;
}

interface StaticMappingForm {
  leaseIp: string;
  leaseMac: string;
  leasePool: string;
  name: string;
}

const emptyPool = {
  name: "",
  subnet: "",
  range_start: "",
  range_stop: "",
  default_router: "",
  dns_servers: "",
  lease: "86400",
  description: "",
};

export default function DHCP() {
  const { data: pools, isLoading: poolsLoading } = useDHCPPools();
  const { data: leases, isLoading: leasesLoading } = useDHCPLeases();
  const createPool = useCreateDHCPPool();
  const deletePool = useDeleteDHCPPool();
  const createStaticMapping = useCreateStaticMapping();
  const { data: staticMappings, isLoading: mappingsLoading } = useStaticMappings();
  const deleteStaticMapping = useDeleteStaticMapping();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyPool);
  const [mappingForm, setMappingForm] = useState<StaticMappingForm | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    await createPool.mutateAsync({
      ...form,
      dns_servers: form.dns_servers
        ? form.dns_servers.split(",").map((s) => s.trim())
        : [],
      lease: Number(form.lease),
    });
    setForm(emptyPool);
    setShowForm(false);
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="DHCP"
        description="Address pools, active leases and static reservations for the local network."
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">DHCP pools</h2>
            <span className="panel-meta">{pools?.length ?? 0} pools</span>
          </div>
          <Button size="sm" onClick={() => setShowForm(!showForm)}>
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add Pool
          </Button>
        </div>

        {showForm && (
          <form
            onSubmit={handleCreate}
            className="form-well grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="space-y-1">
              <Label>Pool Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Subnet (CIDR)</Label>
              <Input
                value={form.subnet}
                onChange={(e) => setForm({ ...form, subnet: e.target.value })}
                required
                placeholder="192.168.1.0/24"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>Range Start</Label>
              <Input
                value={form.range_start}
                onChange={(e) => setForm({ ...form, range_start: e.target.value })}
                placeholder="192.168.1.100"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>Range Stop</Label>
              <Input
                value={form.range_stop}
                onChange={(e) => setForm({ ...form, range_stop: e.target.value })}
                placeholder="192.168.1.200"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>Default Router</Label>
              <Input
                value={form.default_router}
                onChange={(e) =>
                  setForm({ ...form, default_router: e.target.value })
                }
                placeholder="192.168.1.1"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>DNS Servers</Label>
              <Input
                value={form.dns_servers}
                onChange={(e) => setForm({ ...form, dns_servers: e.target.value })}
                placeholder="8.8.8.8, 8.8.4.4"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>Lease (seconds)</Label>
              <Input
                value={form.lease}
                onChange={(e) => setForm({ ...form, lease: e.target.value })}
                type="number"
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
              <Button type="submit" size="sm" disabled={createPool.isPending}>
                {createPool.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                )}
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {poolsLoading ? (
          <div className="py-6 text-center">
            <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Subnet</th>
                  <th scope="col">Range</th>
                  <th scope="col">Router</th>
                  <th scope="col">DNS</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {(pools ?? []).map((p: DHCPPool) => (
                  <tr key={p.name}>
                    <td className="font-semibold">{p.name}</td>
                    <td className="font-mono text-[0.6875rem]">{p.subnet}</td>
                    <td className="font-mono text-[0.6875rem]">
                      {p.range_start} – {p.range_stop}
                    </td>
                    <td className="font-mono text-[0.6875rem]">
                      {p.default_router || "—"}
                    </td>
                    <td className="font-mono text-[0.6875rem]">
                      {p.dns_servers.join(", ") || "—"}
                    </td>
                    <td className="text-right">
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`Delete pool ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                          </Button>
                        }
                        title="Delete DHCP pool?"
                        description={`Delete pool "${p.name}" (${p.subnet})?`}
                        confirmLabel="Delete"
                        destructive
                        onConfirm={() => deletePool.mutate(p.name)}
                      />
                    </td>
                  </tr>
                ))}
                {!pools?.length && (
                  <tr>
                    <td colSpan={6} className="empty-state">
                      No pools configured
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">Active leases</h2>
            <span className="panel-meta">{leases?.length ?? 0} leases</span>
          </div>
          <span className="panel-meta">Reserve a lease as a static mapping</span>
        </div>

        {leasesLoading ? (
          <div className="py-6 text-center">
            <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">IP</th>
                  <th scope="col">MAC</th>
                  <th scope="col">Hostname</th>
                  <th scope="col">Expiry</th>
                  <th scope="col">State</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {(leases ?? []).map((l: DHCPLease, i: number) => (
                  <tr key={i}>
                    <td className="font-mono font-semibold">{l.ip}</td>
                    <td className="font-mono text-[0.6875rem]">{l.mac}</td>
                    <td>{l.hostname || "—"}</td>
                    <td className="text-muted-foreground">{l.expiry || "—"}</td>
                    <td className="text-muted-foreground">{l.state || "—"}</td>
                    <td className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Reserve ${l.ip}`}
                        title="Add as static mapping"
                        onClick={() =>
                          setMappingForm({
                            leaseIp: l.ip,
                            leaseMac: l.mac,
                            leasePool: l.pool,
                            name: l.hostname || l.ip.replace(/\./g, "-"),
                          })
                        }
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
                {!leases?.length && (
                  <tr>
                    <td colSpan={6} className="empty-state">
                      No active leases
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {mappingForm && (
          <div className="form-well space-y-3">
            <p className="text-xs font-semibold">
              Reserve <span className="font-mono">{mappingForm.leaseIp}</span> as
              static mapping
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Mapping name</Label>
                <Input
                  value={mappingForm.name}
                  onChange={(e) =>
                    setMappingForm({ ...mappingForm, name: e.target.value })
                  }
                  placeholder="my-device"
                />
              </div>
              <div className="space-y-1">
                <Label>Pool</Label>
                <select
                  className="w-full"
                  value={mappingForm.leasePool}
                  onChange={(e) =>
                    setMappingForm({ ...mappingForm, leasePool: e.target.value })
                  }
                >
                  {(pools ?? []).map((p: DHCPPool) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-1 font-mono text-[0.6875rem] text-muted-foreground sm:grid-cols-2">
              <span className="break-all">IP: {mappingForm.leaseIp}</span>
              <span className="break-all">MAC: {mappingForm.leaseMac}</span>
            </div>
            {createStaticMapping.isError && (
              <p className="text-xs text-destructive">
                {String(createStaticMapping.error)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={
                  !mappingForm.name ||
                  !mappingForm.leasePool ||
                  createStaticMapping.isPending
                }
                onClick={() =>
                  createStaticMapping.mutate(
                    {
                      pool: mappingForm.leasePool,
                      name: mappingForm.name,
                      ip: mappingForm.leaseIp,
                      mac: mappingForm.leaseMac,
                    },
                    { onSuccess: () => setMappingForm(null) },
                  )
                }
              >
                {createStaticMapping.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Pin className="h-3.5 w-3.5" aria-hidden />
                )}
                Reserve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMappingForm(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">Static mappings</h2>
            <span className="panel-meta">{staticMappings?.length ?? 0} reservations</span>
          </div>
        </div>
        {mappingsLoading ? (
          <div className="py-6 text-center">
            <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Pool</th>
                  <th scope="col">IP</th>
                  <th scope="col">MAC</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {(staticMappings ?? []).map(
                  (m: { pool: string; name: string; ip: string; mac: string }) => (
                    <tr key={`${m.pool}/${m.name}`}>
                      <td className="font-semibold">{m.name}</td>
                      <td className="text-muted-foreground">{m.pool}</td>
                      <td className="font-mono">{m.ip || "—"}</td>
                      <td className="font-mono text-[0.6875rem]">{m.mac || "—"}</td>
                      <td className="text-right">
                        <ConfirmDialog
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={`Delete reservation ${m.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                            </Button>
                          }
                          title="Delete static mapping?"
                          description={`Remove reservation "${m.name}" (${m.ip}) from pool "${m.pool}"?`}
                          confirmLabel="Delete"
                          destructive
                          onConfirm={() =>
                            deleteStaticMapping.mutate({ pool: m.pool, name: m.name })
                          }
                        />
                      </td>
                    </tr>
                  ),
                )}
                {!staticMappings?.length && (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      No static mappings configured
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
