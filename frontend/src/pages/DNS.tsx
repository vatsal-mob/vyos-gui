import { useState } from "react";
import {
  useDNSForwarding,
  useSetNameservers,
  useAddDomainOverride,
  useDeleteDomainOverride,
  useDNSAuthoritativeRecords,
  useAddDNSRecord,
  useDeleteDNSRecord,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Plus, Trash2, Loader2, Save } from "lucide-react";

interface DNSRecord {
  domain: string;
  type: string;
  name: string;
  value: string;
}

interface DNSForwarding {
  nameservers: string[];
  listen_addresses: string[];
  cache_size: number;
  domain_overrides: Record<string, string>;
}

export default function DNS() {
  const { data: forwarding, isLoading } = useDNSForwarding();
  const setNS = useSetNameservers();
  const addDomain = useAddDomainOverride();
  const deleteDomain = useDeleteDomainOverride();

  const { data: authData, isLoading: authLoading } = useDNSAuthoritativeRecords();
  const addRecord = useAddDNSRecord();
  const deleteRecord = useDeleteDNSRecord();

  const [nsText, setNsText] = useState<string | null>(null);
  const [domainForm, setDomainForm] = useState({ domain: "", server: "" });
  const [recordForm, setRecordForm] = useState({
    domain: "",
    type: "A",
    name: "@",
    value: "",
  });

  const authRecords: DNSRecord[] = authData?.records ?? [];

  async function handleAddRecord(e: React.FormEvent) {
    e.preventDefault();
    await addRecord.mutateAsync(recordForm);
    setRecordForm({ domain: "", type: "A", name: "@", value: "" });
  }

  const data: DNSForwarding = forwarding ?? {
    nameservers: [],
    listen_addresses: [],
    cache_size: 10000,
    domain_overrides: {},
  };

  async function saveNameservers() {
    const servers = (nsText ?? data.nameservers.join("\n"))
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await setNS.mutateAsync(servers);
    setNsText(null);
  }

  async function handleAddDomain(e: React.FormEvent) {
    e.preventDefault();
    await addDomain.mutateAsync(domainForm);
    setDomainForm({ domain: "", server: "" });
  }

  const displayNS = nsText ?? data.nameservers.join("\n");
  const overrides = Object.entries(data.domain_overrides);

  return (
    <div className="page-shell">
      <PageHeader
        title="DNS"
        description="Forwarding servers, listen addresses, overrides and authoritative records."
      />

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </div>
      ) : (
        <>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Nameservers</h2>
                <span className="panel-meta">One per line or comma-separated</span>
              </div>
              <div className="panel-body">
                <textarea
                  aria-label="Nameservers"
                  className="min-h-[7rem] w-full resize-y font-mono text-xs"
                  rows={4}
                  value={displayNS}
                  onChange={(e) => setNsText(e.target.value)}
                  placeholder={"8.8.8.8\n8.8.4.4"}
                />
                <Button
                  size="sm"
                  onClick={saveNameservers}
                  disabled={setNS.isPending}
                >
                  {setNS.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Save
                </Button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Listen addresses</h2>
                <span className="panel-meta">Cache size {data.cache_size}</span>
              </div>
              <div className="p-3 sm:p-4">
                {data.listen_addresses.length ? (
                  <div className="border border-border">
                    {data.listen_addresses.map((a: string) => (
                      <div
                        key={a}
                        className="border-b border-border/70 px-3 py-2 font-mono text-xs last:border-b-0"
                      >
                        {a}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No listen addresses configured
                  </p>
                )}
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <h2 className="panel-title">Domain overrides</h2>
                <span className="panel-meta">{overrides.length} overrides</span>
              </div>
            </div>
            <form
              onSubmit={handleAddDomain}
              className="form-well flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <Label>Domain</Label>
                <Input
                  value={domainForm.domain}
                  onChange={(e) =>
                    setDomainForm({ ...domainForm, domain: e.target.value })
                  }
                  placeholder="example.local"
                  required
                  className="font-mono"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Label>DNS Server</Label>
                <Input
                  value={domainForm.server}
                  onChange={(e) =>
                    setDomainForm({ ...domainForm, server: e.target.value })
                  }
                  placeholder="192.168.1.53"
                  required
                  className="font-mono"
                />
              </div>
              <Button type="submit" size="sm" disabled={addDomain.isPending}>
                {addDomain.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                )}
                Add
              </Button>
            </form>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Domain</th>
                    <th scope="col">Server</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {overrides.map(([domain, server]) => (
                    <tr key={domain}>
                      <td className="font-mono font-semibold">{domain}</td>
                      <td className="font-mono">{server}</td>
                      <td className="text-right">
                        <ConfirmDialog
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={`Delete override ${domain}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                            </Button>
                          }
                          title="Delete domain override?"
                          description={`Remove DNS override for ${domain}?`}
                          confirmLabel="Delete"
                          destructive
                          onConfirm={() => deleteDomain.mutate(domain)}
                        />
                      </td>
                    </tr>
                  ))}
                  {!overrides.length && (
                    <tr>
                      <td colSpan={3} className="empty-state">
                        No domain overrides
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <h2 className="panel-title">Authoritative DNS records</h2>
                <span className="panel-meta">{authRecords.length} records</span>
              </div>
            </div>
            <form
              onSubmit={handleAddRecord}
              className="form-well grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1">
                <Label>Domain</Label>
                <Input
                  value={recordForm.domain}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, domain: e.target.value })
                  }
                  placeholder="example.lan"
                  required
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <select
                  className="w-full"
                  value={recordForm.type}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, type: e.target.value })
                  }
                >
                  {["A", "AAAA", "CNAME", "MX", "TXT", "NS", "PTR"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={recordForm.name}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, name: e.target.value })
                  }
                  placeholder="@ or subdomain"
                  required
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>Value (IP / target)</Label>
                <Input
                  value={recordForm.value}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, value: e.target.value })
                  }
                  placeholder="10.10.10.1"
                  required
                  className="font-mono"
                />
              </div>
              <div className="flex items-end sm:col-span-2 lg:col-span-4">
                <Button type="submit" size="sm" disabled={addRecord.isPending}>
                  {addRecord.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Add Record
                </Button>
              </div>
            </form>

            {authLoading ? (
              <div className="py-6 text-center">
                <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Domain</th>
                      <th scope="col">Type</th>
                      <th scope="col">Name</th>
                      <th scope="col">Value</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {authRecords.map((r) => (
                      <tr key={`${r.domain}/${r.type}/${r.name}`}>
                        <td className="font-mono text-[0.6875rem]">{r.domain}</td>
                        <td>
                          <span className="chip">{r.type}</span>
                        </td>
                        <td className="font-mono text-[0.6875rem]">{r.name}</td>
                        <td className="font-mono text-[0.6875rem]">
                          {r.value || "—"}
                        </td>
                        <td className="text-right">
                          <ConfirmDialog
                            trigger={
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Delete ${r.type} record ${r.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                              </Button>
                            }
                            title="Delete DNS record?"
                            description={`Remove ${r.type} record "${r.name}" from ${r.domain}?`}
                            confirmLabel="Delete"
                            destructive
                            onConfirm={() =>
                              deleteRecord.mutate({
                                domain: r.domain,
                                type: r.type,
                                name: r.name,
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                    {!authRecords.length && (
                      <tr>
                        <td colSpan={5} className="empty-state">
                          No authoritative records configured
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
