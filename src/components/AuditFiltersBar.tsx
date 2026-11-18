"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";

export function AuditFiltersBar({
  labels,
}: {
  labels: {
    filterEntity: string;
    filterActor: string;
    filterAction: string;
    apply: string;
    clear: string;
  };
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();

  const [entity, setEntity] = useState(sp?.get("entity") ?? "");
  const [actor, setActor] = useState(sp?.get("actor") ?? "");
  const [action, setAction] = useState(sp?.get("action") ?? "");

  const hasFilters = Boolean(entity || actor.trim() || action);

  const apply = () => {
    const next = new URLSearchParams();
    if (entity) next.set("entity", entity);
    if (actor.trim()) next.set("actor", actor.trim());
    if (action) next.set("action", action);
    next.set("page", "1");
    router.push(`${path}?${next.toString()}`);
  };

  const clear = () => {
    setEntity("");
    setActor("");
    setAction("");
    router.push(path);
  };

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-3">
          <Select value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">{labels.filterEntity}</option>
            <option value="survey_reports">survey_reports</option>
            <option value="report_items">report_items</option>
            <option value="parts">parts</option>
            <option value="part_translations">part_translations</option>
            <option value="users">users</option>
            <option value="branches">branches</option>
          </Select>
        </div>
        <div className="relative md:col-span-4">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--mut)]"
          />
          <Input
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder={labels.filterActor}
            className="pl-9"
          />
        </div>
        <div className="md:col-span-2">
          <Select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">{labels.filterAction}</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
          </Select>
        </div>
        <div className="flex items-center justify-end gap-2 md:col-span-3">
          <Button
            variant="ghost"
            onClick={clear}
            disabled={!hasFilters}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            {labels.clear}
          </Button>
          <Button variant="primary" onClick={apply} className="flex-1 md:flex-initial">
            {labels.apply}
          </Button>
        </div>
      </div>
    </div>
  );
}
