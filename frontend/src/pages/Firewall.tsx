import { useState } from "react";
import {
  useFirewallChains,
  useFirewallRules,
  useFirewallGroups,
  useAddFirewallRule,
  useDeleteFirewallRule,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { cn } from "../lib/utils";

interface FirewallRule {
  rule_number: number;
  action: string;
  description: string;
  source: string;
  destination: string;
  protocol: string;
  log: boolean;
}

interface FirewallGroup {
  name: string;
  type: string;
  members: string[];
}

function ActionMark({ action }: { action: string }) {
  const tone =
    action === "accept"
      ? "chip-ok"
      : action === "reject"
        ? "chip-pending"
        : "chip-fault";
  const mark =
    action === "accept"
      ? "state-live"
      : action === "reject"
        ? "state-degraded"
        : "state-down";
  return (
    <span className={cn("chip", tone)}>
      <span aria-hidden className={cn("state-mark", mark)} />
      {action}
    </span>
  );
}

function ChainRules({ chain }: { chain: string }) {
  const { data: rules, isLoading } = useFirewallRules(chain);
  const addRule = useAddFirewallRule();
  const deleteRule = useDeleteFirewallRule();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    rule_number: "",
    action: "accept",
    description: "",
    source: "",
    destination: "",
    protocol: "",
    log: false,
  });

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    await addRule.mutateAsync({
      chain,
      rule: { ...form, rule_number: Number(form.rule_number) },
    });
    setForm({
      rule_number: "",
      action: "accept",
      description: "",
      source: "",
      destination: "",
      protocol: "",
      log: false,
    });
    setShowForm(false);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Rules are evaluated in order for chain <span className="font-mono text-foreground">{chain}</span>.
        </p>
        <Button size="sm" variant="outline" onClick={() => setShowForm(!showForm)}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add Rule
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 border border-border bg-muted/40 p-3 sm:grid-cols-2 lg:grid-cols-3"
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
            <Label>Action</Label>
            <select
              value={form.action}
              onChange={(e) => setForm({ ...form, action: e.target.value })}
              className="w-full"
            >
              <option value="accept">accept</option>
              <option value="drop">drop</option>
              <option value="reject">reject</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>Protocol</Label>
            <Input
              value={form.protocol}
              onChange={(e) => setForm({ ...form, protocol: e.target.value })}
              placeholder="tcp/udp/icmp"
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label>Source</Label>
            <Input
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="0.0.0.0/0"
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label>Destination</Label>
            <Input
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              placeholder="0.0.0.0/0"
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label>Description</Label>
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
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
        <div className="table-scroll border border-border">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Action</th>
                <th scope="col">Protocol</th>
                <th scope="col">Source</th>
                <th scope="col">Destination</th>
                <th scope="col">Description</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {(rules ?? []).map((r: FirewallRule) => (
                <tr key={r.rule_number}>
                  <td className="font-mono text-muted-foreground">{r.rule_number}</td>
                  <td>
                    <ActionMark action={r.action} />
                  </td>
                  <td className="font-mono text-muted-foreground">
                    {r.protocol || "any"}
                  </td>
                  <td className="font-mono text-[0.6875rem]">{r.source || "any"}</td>
                  <td className="font-mono text-[0.6875rem]">
                    {r.destination || "any"}
                  </td>
                  <td className="text-muted-foreground">{r.description || "—"}</td>
                  <td className="text-right">
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Delete rule ${r.rule_number}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                        </Button>
                      }
                      title="Delete firewall rule?"
                      description={`Delete rule ${r.rule_number} (${r.action}) from chain ${chain}?`}
                      confirmLabel="Delete"
                      destructive
                      onConfirm={() =>
                        deleteRule.mutate({ chain, ruleNumber: r.rule_number })
                      }
                    />
                  </td>
                </tr>
              ))}
              {!rules?.length && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No rules in this chain
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Firewall() {
  const { data: chains, isLoading } = useFirewallChains();
  const { data: groups } = useFirewallGroups();
  const [selectedChain, setSelectedChain] = useState<string | null>(null);

  const allChains: string[] = chains ?? [];
  const activeChain = selectedChain ?? allChains[0] ?? null;

  return (
    <div className="page-shell">
      <PageHeader
        title="Firewall"
        description="Filter chains, ordered rules and address groups for this router."
      />

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </div>
      )}

      {!isLoading && (
        <section className="panel">
          <div className="panel-header flex-wrap gap-x-4 gap-y-1">
            <div className="flex items-center gap-2">
              <h2 className="panel-title">Chains</h2>
              <span className="panel-meta">{allChains.length} configured</span>
            </div>
            {!allChains.length && (
              <span className="text-xs text-muted-foreground">
                No chains configured
              </span>
            )}
          </div>
          {allChains.length > 0 && (
            <div className="flex flex-wrap border-b border-border bg-card">
              {allChains.map((c) => (
                <button
                  key={c}
                  onClick={() => setSelectedChain(c)}
                  aria-pressed={activeChain === c}
                  className={cn(
                    "min-w-0 border-r border-border px-3 py-2 font-mono text-xs font-semibold transition-colors last:border-r-0",
                    activeChain === c
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          {activeChain && (
            <div className="p-3 sm:p-4">
              <ChainRules chain={activeChain} />
            </div>
          )}
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Firewall groups</h2>
          <span className="panel-meta">{groups?.length ?? 0} groups</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Members</th>
              </tr>
            </thead>
            <tbody>
              {(groups ?? []).map((g: FirewallGroup) => (
                <tr key={g.name}>
                  <td className="font-semibold">{g.name}</td>
                  <td className="text-muted-foreground">{g.type}</td>
                  <td className="font-mono text-[0.6875rem]">
                    {g.members.join(", ") || "—"}
                  </td>
                </tr>
              ))}
              {!groups?.length && (
                <tr>
                  <td colSpan={3} className="empty-state">
                    No groups configured
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
