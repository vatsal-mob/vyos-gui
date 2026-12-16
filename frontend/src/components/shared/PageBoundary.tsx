import { Component, type ReactNode } from "react";
import { Button } from "../ui/button";

export function PageSkeleton() {
  return (
    <div role="status" className="page-shell">
      <span className="sr-only">Loading page</span>
      <div
        aria-hidden
        className="h-8 w-48 rounded bg-muted motion-safe:animate-pulse"
      />
      <div
        aria-hidden
        className="h-44 rounded-lg border border-border bg-card motion-safe:animate-pulse"
      />
    </div>
  );
}

export function PageError({ retry }: { retry?: () => void }) {
  return (
    <section role="alert" className="panel space-y-3 p-5">
      <h1 className="text-base font-semibold">This page could not load</h1>
      <p className="text-[0.8125rem] text-muted-foreground">
        Reload the app if the problem continues.
      </p>
      <div className="flex flex-wrap gap-2">
        {retry && <Button onClick={retry}>Try again</Button>}
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload app
        </Button>
      </div>
    </section>
  );
}

export default class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <PageError retry={() => this.setState({ failed: false })} />;
  }
}
