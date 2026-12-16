import { useState } from "react";
import { useNATRules, useAddNATRule, useDeleteNATRule } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Plus, Trash2, Loader2 } from "lucide-react";

interface NATRule {
  rule_number: number;
  type: string;
  description: string;
  source_address: string;
  source_port: string;
  destination_address: string;
  destination_port: string;
  translation_address: string;
  translation_port: string;
  outbound_interface: string;
  inbound_interface: string;
  protocol: string;
}

function NATTable({ type }: { type: "source" | "destination" }) {
  const { data: rules, isLoading } = useNATRules(type);
  const addRule = useAddNATRule();
  const deleteRule = useDeleteNATRule();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    rule_number: "",
    description: "",
    source_address: "",
    destination_address: "",
    translation_address: "",
    outbound_interface: "",
    inbound_interface: "",
    protocol: "",
  });

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    await addRule.mutateAsync({
      type,
      rule: { ...form, rule_number: Number(form.rule_number), type },
    });
    setForm({
      rule_number: "",
      description: "",
      source_address: "",
      destination_address: "",
      translation_address: "",
      outbound_interface: "",
      inbound_interface: "",
      protocol: "",
    });
    setShowForm(false);
  }

  const title = type === "source" ? "Source NAT" : "Destination NAT";

  return (
    <section className="panel">
      <div className="panel-header flex-wrap gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <h2 className="panel-title">{title}</h2>
          <span className="panel-meta">{rules?.length ?? 0} rules</span>
        </div>
        <Button size="sm" onClick={() => setShowForm(!showForm)}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add Rule
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="form-well grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-1">
            <Label>Rule #</Label>
            <Input
              value={form.rule_number}
              onChange={(e) => setForm({ ...form, rule_number: e.target.value })}
              required
              type="number"
              min="1"
            />
          </div>
          <div className="space-y-1">
            <Label>Source Address</Label>
            <Input
              value={form.source_address}
              onChange={(e) =>
                setForm({ ...form, source_address: e.target.value })
              }
              placeholder="0.0.0.0/0"
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label>Destination Address</Label>
            <Input
              value={form.destination_address}
              onChange={(e) =>
                setForm({ ...form, destination_address: e.target.value })
              }
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label>Translation Address</Label>
            <Input
              value={form.translation_address}
              onChange={(e) =>
                setForm({ ...form, translation_address: e.target.value })
              }
              className="font-mono"
            />
          </div>
          {type === "source" ? (
            <div className="space-y-1">
              <Label>Outbound Interface</Label>
              <Input
                value={form.outbound_interface}
                onChange={(e) =>
                  setForm({ ...form, outbound_interface: e.target.value })
                }
                placeholder="eth0"
                className="font-mono"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Inbound Interface</Label>
              <Input
                value={form.inbound_interface}
                onChange={(e) =>
                  setForm({ ...form, inbound_interface: e.target.value })
                }
                placeholder="eth0"
                className="font-mono"
              />
            </div>
          )}
          <div className="space-y-1">
            <Label>Protocol</Label>
            <Input
              value={form.protocol}
              onChange={(e) => setForm({ ...form, protocol: e.target.value })}
              placeholder="tcp/udp"
              className="font-mono"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Description</Label>
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit" size="sm" disabled={addRule.isPending}>
              {addRule.isPending && (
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

      {isLoading ? (
        <div className="py-6 text-center">
          <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Source</th>
                <th scope="col">Destination</th>
                <th scope="col">Translation</th>
                <th scope="col">Interface</th>
                <th scope="col">Description</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {(rules ?? []).map((r: NATRule) => (
                <tr key={r.rule_number}>
                  <td className="font-mono text-muted-foreground">{r.rule_number}</td>
                  <td className="font-mono text-[0.6875rem]">
                    {r.source_address || "any"}
                  </td>
                  <td className="font-mono text-[0.6875rem]">
                    {r.destination_address || "any"}
                  </td>
                  <td className="font-mono text-[0.6875rem] font-semibold">
                    {r.translation_address || "—"}
                  </td>
                  <td className="font-mono text-muted-foreground">
                    {r.outbound_interface || r.inbound_interface || "—"}
                  </td>
                  <td className="text-muted-foreground">{r.description || "—"}</td>
                  <td className="text-right">
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Delete ${type} NAT rule ${r.rule_number}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                        </Button>
                      }
                      title="Delete NAT rule?"
                      description={`Delete ${type} NAT rule ${r.rule_number}?`}
                      confirmLabel="Delete"
                      destructive
                      onConfirm={() =>
                        deleteRule.mutate({ type, ruleNumber: r.rule_number })
                      }
                    />
                  </td>
                </tr>
              ))}
              {!rules?.length && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No rules configured
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function NAT() {
  return (
    <div className="page-shell">
      <PageHeader
        title="NAT"
        description="Source and destination address translation rules for routed traffic."
      />
      <NATTable type="source" />
      <NATTable type="destination" />
    </div>
  );
}
