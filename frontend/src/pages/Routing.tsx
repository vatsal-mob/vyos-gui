import { useState } from "react";
import {
  useStaticRoutes,
  useRoutingTable,
  useAddStaticRoute,
  useDeleteStaticRoute,
} from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { apiError } from "../api/client";
import UnsavedChanges from "../components/shared/UnsavedChanges";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { Plus, Trash2, Loader2 } from "lucide-react";

const emptyForm = { prefix: "", next_hop: "", distance: "1", description: "" };

interface StaticRoute {
  prefix: string;
  next_hop: string;
  distance: number;
  description: string;
}

interface RouteEntry {
  prefix: string;
  protocol: string;
  distance: number;
  next_hops: string[];
  uptime: string;
}

export default function Routing() {
  const staticQuery = useStaticRoutes();
  const ribQuery = useRoutingTable();
  const { data: staticRoutes, isLoading: staticLoading } = staticQuery;
  const { data: ribRoutes, isLoading: ribLoading } = ribQuery;
  const addRoute = useAddStaticRoute();
  const deleteRoute = useDeleteStaticRoute();

  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    addRoute.mutate(
      {
        ...form,
        prefix: form.prefix.trim(),
        next_hop: form.next_hop.trim(),
        distance: Number(form.distance),
      },
      {
        onSuccess: () => {
          setForm(emptyForm);
          setShowForm(false);
        },
      },
    );
  }

  return (
    <div className="page-shell">
      <UnsavedChanges
        dirty={Object.keys(emptyForm).some(
          (key) =>
            form[key as keyof typeof form] !==
            emptyForm[key as keyof typeof form],
        )}
      />
      <PageHeader
        title="Routing"
        description="Static routes staged for commit and the router’s current forwarding table."
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">Static routes</h2>
            <span className="panel-meta">{staticRoutes?.length ?? 0} configured</span>
          </div>
          <Button size="sm" onClick={() => setShowForm(!showForm)}>
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add Route
          </Button>
        </div>

        {showForm && (
          <form
            onSubmit={handleAdd}
            className="form-well grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1">
              <Label htmlFor="route-prefix">Prefix (CIDR)</Label>
              <Input
                id="route-prefix"
                value={form.prefix}
                onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                required
                pattern="[^\s/]+/[0-9]+"
                title="Enter a network in CIDR notation"
                placeholder="10.0.0.0/8"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-next_hop">Next Hop</Label>
              <Input
                id="route-next_hop"
                value={form.next_hop}
                onChange={(e) => setForm({ ...form, next_hop: e.target.value })}
                required
                placeholder="192.168.1.1"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-distance">Distance</Label>
              <Input
                id="route-distance"
                value={form.distance}
                onChange={(e) => setForm({ ...form, distance: e.target.value })}
                type="number"
                min="1"
                max="255"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-description">Description</Label>
              <Input
                id="route-description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="optional"
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit" size="sm" disabled={addRoute.isPending}>
                {addRoute.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                )}
                Stage route
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setForm(emptyForm);
                  setShowForm(false);
                  addRoute.reset();
                }}
              >
                Discard draft
              </Button>
            </div>
            {addRoute.isError && (
              <p
                role="alert"
                className="text-xs text-destructive sm:col-span-2 lg:col-span-4"
              >
                {apiError(addRoute.error, "Could not stage the route.")}
              </p>
            )}
          </form>
        )}

        {staticQuery.isError && (
          <div role="alert" className="notice notice-fault m-3 sm:m-4">
            <span>{apiError(staticQuery.error, "Could not refresh static routes.")}</span>
            <Button size="sm" variant="outline" onClick={() => staticQuery.refetch()}>
              Retry static routes
            </Button>
          </div>
        )}

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Prefix</th>
                <th scope="col">Next hop</th>
                <th scope="col">Distance</th>
                <th scope="col">Description</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {staticLoading && (
                <tr>
                  <td colSpan={5} className="py-6 text-center">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
                  </td>
                </tr>
              )}
              {(staticRoutes ?? []).map((r: StaticRoute) => (
                <tr key={`${r.prefix}-${r.next_hop}`}>
                  <td className="font-mono font-semibold">{r.prefix}</td>
                  <td className="font-mono">{r.next_hop}</td>
                  <td className="font-mono text-muted-foreground">{r.distance}</td>
                  <td className="text-muted-foreground">{r.description || "—"}</td>
                  <td className="text-right">
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Delete route ${r.prefix}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
                        </Button>
                      }
                      title="Delete static route?"
                      description={`Remove route to ${r.prefix} via ${r.next_hop}. Review the staged change before applying.`}
                      confirmLabel="Delete"
                      destructive
                      onConfirm={() => deleteRoute.mutate(r.prefix)}
                    />
                  </td>
                </tr>
              ))}
              {!staticLoading && !staticQuery.isError && !staticRoutes?.length && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    No static routes configured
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
            <h2 className="panel-title">Routing table (RIB)</h2>
            <span className="panel-meta">{ribRoutes?.length ?? 0} routes</span>
          </div>
          <span className="panel-meta">Live forwarding state</span>
        </div>
        {ribQuery.isError && (
          <div role="alert" className="notice notice-fault m-3 sm:m-4">
            <span>{apiError(ribQuery.error, "Could not refresh the routing table.")}</span>
            <Button size="sm" variant="outline" onClick={() => ribQuery.refetch()}>
              Retry routing table
            </Button>
          </div>
        )}
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Prefix</th>
                <th scope="col">Protocol</th>
                <th scope="col">Next hops</th>
                <th scope="col">Distance</th>
                <th scope="col">Uptime</th>
              </tr>
            </thead>
            <tbody>
              {ribLoading && (
                <tr>
                  <td colSpan={5} className="py-6 text-center">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
                  </td>
                </tr>
              )}
              {(ribRoutes ?? []).map((r: RouteEntry, i: number) => (
                <tr key={i}>
                  <td className="font-mono font-semibold">{r.prefix}</td>
                  <td className="text-muted-foreground">{r.protocol}</td>
                  <td className="font-mono text-[0.6875rem]">
                    {r.next_hops.join(", ") || "—"}
                  </td>
                  <td className="font-mono text-muted-foreground">{r.distance}</td>
                  <td className="font-mono text-[0.6875rem] text-muted-foreground">
                    {r.uptime || "—"}
                  </td>
                </tr>
              ))}
              {!ribLoading && !ribQuery.isError && !ribRoutes?.length && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    No routes in table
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
