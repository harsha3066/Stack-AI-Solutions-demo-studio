"use client";

import { ModeBadge, useStatus } from "./DemoShell";

export function HubStatus() {
  const status = useStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <ModeBadge status={status} />
    </div>
  );
}
