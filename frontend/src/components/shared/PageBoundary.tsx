import { Component, type ReactNode } from "react";
import { Button } from "../ui/button";

export function PageSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading page</span>
      <div
        aria-hidden
        className="h-7 w-40 rounded bg-muted motion-safe:animate-pulse"
      />
      <div
        aria-hidden
        className="h-40 rounded-lg border bg-card motion-safe:animate-pulse"
      />
    </div>
  );
}

export function PageError({ retry }: { retry?: () => void }) {
  return (
    <section role="alert" className="space-y-3 rounded-lg border bg-card p-4">
      <h1 className="font-semibold">This page could not load</h1>
      <p className="text-sm text-muted-foreground">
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
