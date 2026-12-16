import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { useInterface, useUpdateInterface } from "../hooks/useVyos";
import StatusBadge from "../components/shared/StatusBadge";
import PageHeader from "../components/shared/PageHeader";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Loader2, ArrowLeft, Plus, Trash2 } from "lucide-react";

export default function InterfaceDetail() {
  const { name } = useParams<{ name: string }>();
  const { data: iface, isLoading, isError } = useInterface(name!);
  const updateMutation = useUpdateInterface();

  const [newAddress, setNewAddress] = useState("");
  const [description, setDescription] = useState("");
  const [editDesc, setEditDesc] = useState(false);

  if (isLoading)
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
      </div>
    );
  if (isError || !iface)
    return (
      <p role="alert" className="notice notice-fault">
        Interface not found.
      </p>
    );

  async function addAddress() {
    if (!newAddress) return;
    await updateMutation.mutateAsync({
      name: name!,
      commands: [{ op: "set", path: ["interfaces", "ethernet", name, "address"], value: newAddress }],
    });
    setNewAddress("");
  }

  async function removeAddress(addr: string) {
    await updateMutation.mutateAsync({
      name: name!,
      commands: [{ op: "delete", path: ["interfaces", "ethernet", name, "address"], value: addr }],
    });
  }

  async function saveDescription() {
    await updateMutation.mutateAsync({
      name: name!,
      commands: [{ op: "set", path: ["interfaces", "ethernet", name, "description"], value: description }],
    });
    setEditDesc(false);
  }

  async function toggleEnable(enable: boolean) {
    const commands = enable
      ? [{ op: "delete", path: ["interfaces", "ethernet", name, "disable"] }]
      : [{ op: "set", path: ["interfaces", "ethernet", name, "disable"] }];
    await updateMutation.mutateAsync({ name: name!, commands });
  }

  return (
    <div className="page-shell">
      <PageHeader
        title={<span className="font-mono">{name}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={iface.state} />
            <span>{iface.description || "Interface configuration"}</span>
          </span>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/interfaces">
              <ArrowLeft size={14} aria-hidden />
              Back to interfaces
            </Link>
          </Button>
        }
      />

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Details</h2>
            <span className="panel-meta">Link identity</span>
          </div>
          <div className="panel-body text-xs">
            {[
              ["Type", iface.type],
              ["MAC", <span className="font-mono">{iface.mac || "—"}</span>],
              ["MTU", <span className="font-mono">{iface.mtu ?? "—"}</span>],
            ].map(([label, value]) => (
              <div
                key={label as string}
                className="flex items-center justify-between gap-3 border-b border-border/70 pb-2 last:border-b-0"
              >
                <span className="text-muted-foreground">{label}</span>
                <span>{value}</span>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
              <span className="text-muted-foreground">Description</span>
              {editDesc ? (
                <div className="flex min-w-0 flex-1 justify-end gap-1">
                  <Input
                    aria-label="Interface description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="h-7 max-w-[12rem] text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={saveDescription}
                  >
                    Save
                  </Button>
                </div>
              ) : (
                <button
                  className="text-link"
                  onClick={() => {
                    setDescription(iface.description || "");
                    setEditDesc(true);
                  }}
                >
                  {iface.description || "Edit"}
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Link state</h2>
            <StatusBadge status={iface.state} />
          </div>
          <div className="panel-body">
            <p className="text-xs text-muted-foreground">
              Enable or disable the interface configuration. Changes are applied
              immediately by this route.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={iface.state === "up" ? "default" : "outline"}
                onClick={() => toggleEnable(true)}
                disabled={updateMutation.isPending}
              >
                Enable
              </Button>
              <Button
                size="sm"
                variant={iface.state === "down" ? "destructive" : "outline"}
                onClick={() => toggleEnable(false)}
                disabled={updateMutation.isPending}
              >
                Disable
              </Button>
            </div>
          </div>
        </section>

        <section className="panel md:col-span-2">
          <div className="panel-header">
            <h2 className="panel-title">IP addresses</h2>
            <span className="panel-meta">{iface.addresses.length} assigned</span>
          </div>
          <div className="panel-body">
            {iface.addresses.length ? (
              <div className="border border-border">
                {iface.addresses.map((addr: string) => (
                  <div
                    key={addr}
                    className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2 last:border-b-0"
                  >
                    <span className="break-all font-mono text-xs">{addr}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      aria-label={`Remove ${addr}`}
                      onClick={() => removeAddress(addr)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No addresses assigned</p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="New IP address"
                placeholder="192.168.1.1/24"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="font-mono"
              />
              <Button
                onClick={addAddress}
                disabled={updateMutation.isPending || !newAddress}
                size="sm"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add
              </Button>
            </div>
            {updateMutation.isError && (
              <p role="alert" className="text-xs text-destructive">
                {(updateMutation.error as { response?: { data?: { detail?: string } } })
                  ?.response?.data?.detail || "Operation failed"}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
