import { useInterfaces } from "../hooks/useVyos";
import StatusBadge from "../components/shared/StatusBadge";
import PageHeader from "../components/shared/PageHeader";
import { Button } from "../components/ui/button";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";

interface InterfaceRow {
  name: string;
  type: string;
  addresses: string[];
  state: string;
  mac: string;
  mtu: number | null;
}

export default function Interfaces() {
  const { data: interfaces, isLoading, isError } = useInterfaces();
  const rows = (interfaces ?? []) as InterfaceRow[];

  return (
    <div className="page-shell">
      <PageHeader
        title="Interfaces"
        description="Ethernet, tunnel and loopback interfaces configured on this router."
        actions={
          !isLoading && !isError ? (
            <span className="chip">{rows.length} interfaces</span>
          ) : undefined
        }
      />

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </div>
      )}
      {isError && (
        <p role="alert" className="notice notice-fault">
          Failed to load interfaces.
        </p>
      )}

      {!isLoading && !isError && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Interface inventory</h2>
            <span className="panel-meta">State · addressing · link identity</span>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">IP addresses</th>
                  <th scope="col">Status</th>
                  <th scope="col">MAC</th>
                  <th scope="col">MTU</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((iface) => (
                  <tr key={iface.name}>
                    <td className="font-mono font-semibold">{iface.name}</td>
                    <td className="text-muted-foreground">{iface.type || "—"}</td>
                    <td>
                      {iface.addresses.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {iface.addresses.map((address) => (
                            <span
                              key={address}
                              className="font-mono text-[0.6875rem]"
                            >
                              {address}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={iface.state} />
                    </td>
                    <td className="font-mono text-[0.6875rem] text-muted-foreground">
                      {iface.mac || "—"}
                    </td>
                    <td className="font-mono text-muted-foreground">
                      {iface.mtu ?? "—"}
                    </td>
                    <td className="text-right">
                      <Button asChild variant="ghost" size="sm">
                        <Link to={`/interfaces/${iface.name}`}>Edit</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="empty-state">
                      No interfaces found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
