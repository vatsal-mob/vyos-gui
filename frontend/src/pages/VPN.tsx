import { useState } from "react";
import {
  useWireGuard,
  useWireGuardStatus,
  useAddWireGuardPeer,
  useDeleteWireGuardPeer,
  useIPsecStatus,
  useOpenVPNStatus,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import PageHeader from "../components/shared/PageHeader";
import { Loader2, Plus, Trash2, ChevronDown, ChevronRight } from "lucide-react";

interface Peer {
  name: string;
  public_key: string;
  allowed_ips: string[];
  endpoint: string;
  persistent_keepalive: number;
}

interface WGInterface {
  name: string;
  description: string;
  address: string;
  port: number;
  peers: Peer[];
}

function PeerRow({
  peer,
  onDelete,
  deleting,
}: {
  peer: Peer;
  onDelete: () => void;
  deleting: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/70 px-3 py-3 last:border-b-0">
      <div className="min-w-0 space-y-1">
        <div className="text-xs font-semibold">{peer.name}</div>
        <div className="break-all font-mono text-[0.6875rem] text-muted-foreground">
          {peer.public_key}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.6875rem] text-muted-foreground">
          {peer.endpoint && <span>Endpoint: {peer.endpoint}</span>}
          {peer.allowed_ips.length > 0 && (
            <span>Allowed IPs: {peer.allowed_ips.join(", ")}</span>
          )}
          {peer.persistent_keepalive > 0 && (
            <span>Keepalive: {peer.persistent_keepalive}s</span>
          )}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label={`Delete peer ${peer.name}`}
        onClick={onDelete}
        disabled={deleting}
      >
        <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
      </Button>
    </div>
  );
}

function AddPeerForm({
  iface,
  onClose,
}: {
  iface: string;
  onClose: () => void;
}) {
  const addPeer = useAddWireGuardPeer();
  const [form, setForm] = useState({
    name: "",
    public_key: "",
    allowed_ips: "",
    endpoint: "",
    persistent_keepalive: "25",
  });

  function handleSubmit() {
    addPeer.mutate(
      {
        iface,
        peer: {
          ...form,
          allowed_ips: form.allowed_ips
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          persistent_keepalive: parseInt(form.persistent_keepalive) || 0,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <div className="form-well space-y-3">
      <p className="text-xs font-semibold">Add peer</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          placeholder="Peer name"
          aria-label="Peer name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        />
        <Input
          placeholder="Public key"
          aria-label="Public key"
          value={form.public_key}
          onChange={(e) => setForm((f) => ({ ...f, public_key: e.target.value }))}
          className="font-mono"
        />
        <Input
          placeholder="Allowed IPs (comma separated)"
          aria-label="Allowed IPs"
          value={form.allowed_ips}
          onChange={(e) => setForm((f) => ({ ...f, allowed_ips: e.target.value }))}
          className="font-mono"
        />
        <Input
          placeholder="Endpoint (host:port)"
          aria-label="Endpoint"
          value={form.endpoint}
          onChange={(e) => setForm((f) => ({ ...f, endpoint: e.target.value }))}
          className="font-mono"
        />
        <Input
          placeholder="Keepalive (seconds)"
          aria-label="Keepalive seconds"
          value={form.persistent_keepalive}
          onChange={(e) =>
            setForm((f) => ({ ...f, persistent_keepalive: e.target.value }))
          }
          type="number"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={handleSubmit}
          disabled={!form.name || !form.public_key || addPeer.isPending}
        >
          {addPeer.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden />
          )}
          Add Peer
        </Button>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
      {addPeer.isError && (
        <p className="text-xs text-destructive">{String(addPeer.error)}</p>
      )}
    </div>
  );
}

function CollapsibleStatusCard({
  title,
  status,
  isLoading,
}: {
  title: string;
  status?: string;
  isLoading: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="panel">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="panel-header w-full text-left transition-colors hover:bg-accent/50"
      >
        <span className="panel-title">{title}</span>
        <span className="flex items-center gap-2 text-muted-foreground">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          )}
        </span>
      </button>
      {open && (
        <div className="p-3 sm:p-4">
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : status ? (
            <pre className="max-h-64 overflow-auto border border-rail-border bg-rail p-3 font-mono text-[0.6875rem] leading-relaxed text-rail-foreground">
              {status}
            </pre>
          ) : (
            <p className="text-xs text-muted-foreground">
              No status available.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default function VPN() {
  const { data: interfaces, isLoading } = useWireGuard();
  const { data: statusData, isLoading: statusLoading } = useWireGuardStatus();
  const { data: ipsecData, isLoading: ipsecLoading } = useIPsecStatus();
  const { data: ovpnData, isLoading: ovpnLoading } = useOpenVPNStatus();
  const deletePeer = useDeleteWireGuardPeer();
  const [addingPeer, setAddingPeer] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="page-shell">
      <PageHeader
        title="VPN"
        description="WireGuard peers, live tunnel status and IPsec or OpenVPN service state."
      />

      {isLoading && (
        <p className="text-sm text-muted-foreground">
          Loading WireGuard configuration…
        </p>
      )}

      {!isLoading && (!interfaces || interfaces.length === 0) && (
        <div className="panel empty-state">
          No WireGuard interfaces configured on this router.
        </div>
      )}

      {(interfaces as WGInterface[] | undefined)?.map((iface) => (
        <section className="panel" key={iface.name}>
          <div className="panel-header flex-wrap gap-x-4 gap-y-1">
            <div className="min-w-0">
              <h2 className="panel-title font-mono">{iface.name}</h2>
              {iface.description && (
                <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">
                  {iface.description}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[0.6875rem] text-muted-foreground">
              {iface.address && <span>Address {iface.address}</span>}
              <span>Port {iface.port}</span>
            </div>
          </div>
          <div className="space-y-3 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={!!expanded[iface.name]}
                className="flex items-center gap-1.5 text-xs font-semibold"
                onClick={() =>
                  setExpanded((e) => ({ ...e, [iface.name]: !e[iface.name] }))
                }
              >
                {expanded[iface.name] ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                )}
                {iface.peers.length} peer{iface.peers.length !== 1 ? "s" : ""}
              </button>
              <Button size="sm" onClick={() => setAddingPeer(iface.name)}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add Peer
              </Button>
            </div>

            {expanded[iface.name] && iface.peers.length > 0 && (
              <div className="border border-border">
                {iface.peers.map((peer) => (
                  <PeerRow
                    key={peer.name}
                    peer={peer}
                    onDelete={() =>
                      deletePeer.mutate({
                        iface: iface.name,
                        peerName: peer.name,
                      })
                    }
                    deleting={deletePeer.isPending}
                  />
                ))}
              </div>
            )}

            {addingPeer === iface.name && (
              <AddPeerForm
                iface={iface.name}
                onClose={() => setAddingPeer(null)}
              />
            )}
          </div>
        </section>
      ))}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Live WireGuard status</h2>
        </div>
        <div className="p-3 sm:p-4">
          {statusLoading ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : statusData?.status ? (
            <pre className="max-h-64 overflow-auto border border-rail-border bg-rail p-3 font-mono text-[0.6875rem] leading-relaxed text-rail-foreground">
              {statusData.status}
            </pre>
          ) : (
            <p className="text-xs text-muted-foreground">
              No WireGuard status available.
            </p>
          )}
        </div>
      </section>

      <CollapsibleStatusCard
        title="IPsec Status"
        status={ipsecData?.status}
        isLoading={ipsecLoading}
      />
      <CollapsibleStatusCard
        title="OpenVPN Status"
        status={ovpnData?.status}
        isLoading={ovpnLoading}
      />
    </div>
  );
}
