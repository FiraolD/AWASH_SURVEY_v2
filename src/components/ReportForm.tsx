"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  GripVertical,
  History,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import type { Messages } from "@/lib/i18n";
import { unwrap } from "@/lib/action-result";
import { missingHeaderFields } from "@/lib/zod";
import type { ReportItem, SurveyReport } from "~db/schema";
import type {
  DuplicateVehicleMatch,
  ReportRevisionEntry,
} from "@/server/queries/reports";
import {
  clearPendingHeader,
  getPendingHeader,
  queuePendingHeader,
} from "@/lib/offline/draftQueue";
import {
  ReportPhotosPanel,
  type ReportPhotoMeta,
} from "@/components/ReportPhotosPanel";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import {
  PartConditionModal,
  type ItemCondition,
  type ItemOrigin,
} from "@/components/PartConditionModal";
import {
  addItem,
  bulkDeleteItems,
  bulkMoveItems,
  bulkSetRecovery,
  removeItem,
  reorderItems,
  restoreItems,
  toggleRecovery,
  updateItemDetails,
} from "@/server/actions/items";
import {
  saveReportHeader,
  finalizeReport,
  reopenReport,
  deleteDraftReport,
  voidReport,
} from "@/server/actions/reports";

type PartHit = { id: string; names: Record<string, string>; usageCount: number };
type LocalItem = ReportItem;

const MAX_HISTORY = 25;

/** Trim names and drop empty languages (a custom part may be typed in only one language). */
const cleanNames = (n: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(n)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([, v]) => v),
  ) as Record<string, string>;

export function ReportForm({
  locale,
  messages,
  report,
  items: initialItems,
  revisions = [],
  initialPhotos = [],
  branches,
  readonly,
  canVoid = false,
}: {
  locale: string;
  messages: Messages;
  report: SurveyReport;
  items: ReportItem[];
  revisions?: ReportRevisionEntry[];
  initialPhotos?: ReportPhotoMeta[];
  branches: { id: number; code: string; names: Record<string, string> }[];
  readonly: boolean;
  canVoid?: boolean;
}) {
  const router = useRouter();
  const [, start] = useTransition();

  const tr = useCallback(
    (am: string, en: string) => (locale === "am" ? am : en),
    [locale],
  );

  const [header, setHeader] = useState({
    coverage: report.coverage ?? "",
    reportDate: report.reportDate,
    branchId: String(report.branchId),
    vehicleType: report.vehicleType ?? "",
    plateNo: report.plateNo ?? "",
    manufactureYear: report.manufactureYear ? String(report.manufactureYear) : "",
    engineNo: report.engineNo ?? "",
    chassisNo: report.chassisNo ?? "",
    model: report.model ?? "",
    printLang: report.printLang,
    remarks: report.remarks ?? "",
    claimRef: report.claimRef ?? "",
  });
  const [headerErrors, setHeaderErrors] = useState<Record<string, string>>({});
  const [headerDirty, setHeaderDirty] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "offline" | "error">("idle");
  const [reportVersion, setReportVersion] = useState<number>(() =>
    Number((report as SurveyReport & { version?: number }).version ?? 1),
  );
  const [versionConflict, setVersionConflict] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateVehicleMatch[]>([]);
  const [dismissedDupKey, setDismissedDupKey] = useState<string>("");

  const [items, setItems] = useState<LocalItem[]>(initialItems);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const lastClickedRef = useRef<string | null>(null);
  const historyRef = useRef<LocalItem[][]>([]);
  const pendingIdsRef = useRef<Map<string, string>>(new Map());
  const pendingPromisesRef = useRef<Map<string, Promise<string | null>>>(new Map());

  const replaces = useMemo(() => items.filter((i) => i.action === "replace"), [items]);
  const repairs = useMemo(() => items.filter((i) => i.action === "repair"), [items]);

  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PartHit[]>([]);
  const [active, setActive] = useState(0);
  const [custom, setCustom] = useState({ en: "", am: "" });
  const [topHits, setTopHits] = useState<PartHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [askDetails, setAskDetails] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const [headerOpen, setHeaderOpen] = useState(
    () =>
      readonly ||
      missingHeaderFields({
        coverage: report.coverage,
        reportDate: report.reportDate,
        branchId: report.branchId,
        vehicleType: report.vehicleType,
        plateNo: report.plateNo,
        manufactureYear: report.manufactureYear,
        chassisNo: report.chassisNo,
        model: report.model,
      }).length > 0,
  );
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReasonText, setVoidReasonText] = useState("");
  const [voiding, setVoiding] = useState(false);
  // phones/tablets show one panel at a time; on desktop (lg+) everything is visible
  const [tab, setTab] = useState<"details" | "parts" | "list">(() => (readonly ? "list" : headerOpen ? "details" : "parts"));
  const hideUnless = (t: "details" | "parts" | "list") => (!readonly && tab !== t ? "max-lg:hidden" : "");
  const [finalizing, setFinalizing] = useState(false);

  // Live search (a newer request aborts the previous one)
  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setHits([]);
      setSearching(false);
      return;
    }
    const ctl = new AbortController();
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/parts/search?q=${encodeURIComponent(term)}&limit=40`, {
          signal: ctl.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        setHits(json.items ?? []);
        setActive(0);
      } catch {
        /* aborted or offline – ignore */
      } finally {
        if (!ctl.signal.aborted) setSearching(false);
      }
    }, 140);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  // "Frequently used" parts, shown while the search box is empty
  useEffect(() => {
    if (readonly) return;
    const ctl = new AbortController();
    fetch("/api/parts/search?top=1&limit=12", { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j) => setTopHits(j.items ?? []))
      .catch(() => {});
    return () => ctl.abort();
  }, [readonly]);

  useEffect(() => {
    try {
      setAskDetails(localStorage.getItem("awash.askDetails") === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const updateAskDetails = (v: boolean) => {
    setAskDetails(v);
    try {
      localStorage.setItem("awash.askDetails", v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const showingTop = !q.trim();
  const shown = showingTop ? topHits : hits;

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, hits]);

  // which catalogue parts are already in this report (soft duplicate hint)
  const inList = useMemo(() => {
    const m = new Map<string, { replace: number; repair: number }>();
    for (const it of items) {
      if (!it.partId) continue;
      const e = m.get(it.partId) ?? { replace: 0, repair: 0 };
      e[it.action] += 1;
      m.set(it.partId, e);
    }
    return m;
  }, [items]);

  const [conditionFor, setConditionFor] = useState<
    | { kind: "search"; hit: PartHit; action: "replace" | "repair"; preset?: ItemCondition }
    | { kind: "custom"; action: "replace" | "repair" }
    | {
        kind: "edit";
        item: ReportItem;
      }
    | { kind: "bulk-move"; ids: string[] }
    | null
  >(null);

  const [confirmReopen, setConfirmReopen] = useState(false);
  const [reopenReasonText, setReopenReasonText] = useState("");
  const [reopening, setReopening] = useState(false);
  const [revisionsOpen, setRevisionsOpen] = useState(false);

  const snapshot = useCallback(() => {
    historyRef.current.push(items.map((i) => ({ ...i })));
    if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
  }, [items]);

  const undo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) {
      toast.info(tr("የሚመለስ ለውጥ የለም", "Nothing to undo"));
      return;
    }
    setItems(prev);
    setSelection(new Set());
    start(async () => {
      try {
        unwrap(
          await restoreItems(
          report.id,
          prev.map((p) => ({
            id: p.id,
            action: p.action,
            position: p.position,
            partId: p.partId,
            names: p.names,
            isRecovery: p.isRecovery,
            quantity: p.quantity,
            remark: p.remark,
            condition: (p.condition ?? null) as ItemCondition | null,
            origin: (p.origin ?? null) as ItemOrigin | null,
          })),
        ));
        toast.success(tr("ተመልሷል", "Undone"));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Undo failed");
      }
    });
  }, [report.id, tr]);

  useEffect(() => {
    if (readonly) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        // keep normal text-undo inside fields (except the part-search box)
        const el = e.target as HTMLElement | null;
        const typing =
          !!el &&
          (el.tagName === "TEXTAREA" ||
            el.isContentEditable ||
            (el.tagName === "INPUT" && !el.hasAttribute("data-part-search")));
        if (typing) return;
        e.preventDefault();
        undo();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [undo, readonly]);

  const addPart = useCallback(
    (
      hit: PartHit | { names: Record<string, string>; partId: null },
      action: "replace" | "repair",
      extra?: {
        condition?: ItemCondition | null;
        origin?: ItemOrigin | null;
        isRecovery?: boolean;
        remark?: string | null;
      },
    ) => {
      if (readonly) return;
      snapshot();

      const position =
        (items || [])
          .filter((i) => i.action === action)
          .reduce((m, i) => Math.max(m, i.position), 0) + 1;

      const optimistic: LocalItem = {
        id: `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        reportId: report.id,
        action,
        position,
        partId: "id" in hit ? hit.id : null,
        names: hit.names,
        isRecovery: action === "replace" ? extra?.isRecovery ?? false : false,
        quantity: 1,
        remark: extra?.remark ?? null,
        condition: action === "replace" ? extra?.condition ?? null : null,
        origin: action === "replace" ? extra?.origin ?? null : null,
        createdAt: new Date(),
      };

      setItems((prev) => [...prev, optimistic]);

      const savePromise = (async (): Promise<string | null> => {
        try {
          const saved = unwrap(await addItem({
            reportId: report.id,
            action,
            partId: "id" in hit ? hit.id : null,
            names: hit.names,
            isRecovery: optimistic.isRecovery,
            quantity: 1,
            remark: optimistic.remark ?? undefined,
            condition: optimistic.condition as ItemCondition | null,
            origin: optimistic.origin as ItemOrigin | null,
          }));
          pendingIdsRef.current.set(optimistic.id, saved.id);
          setItems((prev) =>
            prev.map((it) =>
              it.id === optimistic.id
                ? { ...it, id: saved.id, partId: saved.partId ?? it.partId }
                : it,
            ),
          );
          toast.success(
            tr(
              `"${hit.names.am || hit.names.en}" ተጨምሯል`,
              `"${hit.names.en || hit.names.am}" added`,
            ),
          );
          return saved.id;
        } catch (err) {
          setItems((prev) => prev.filter((it) => it.id !== optimistic.id));
          toast.error(err instanceof Error ? err.message : "Failed to add");
          return null;
        } finally {
          pendingPromisesRef.current.delete(optimistic.id);
        }
      })();
      pendingPromisesRef.current.set(optimistic.id, savePromise);
    },
    [items, report.id, readonly, snapshot, tr],
  );

  // One click adds the part. Replace needs an explicit New/Used choice (one of two buttons);
  // origin / salvage / remark can be edited on the row afterwards (or asked up-front via the checkbox).
  const quickAdd = (hit: PartHit, action: "replace" | "repair", condition: ItemCondition | null = null) => {
    if (askDetails) {
      setConditionFor({ kind: "search", hit, action, preset: condition ?? undefined });
      return;
    }
    if (action === "repair") addPart(hit, "repair");
    else addPart(hit, "replace", { condition: condition ?? "new" });
  };

  const quickAddCustom = (action: "replace" | "repair", condition: ItemCondition | null = null) => {
    if (!custom.en.trim() && !custom.am.trim()) {
      toast.error(tr("ስም ያስገቡ", "Enter a name first"));
      return;
    }
    if (askDetails) {
      setConditionFor({ kind: "custom", action });
      return;
    }
    addPart(
      { names: cleanNames(custom), partId: null },
      action,
      action === "replace" ? { condition: condition ?? "new" } : undefined,
    );
    setCustom({ en: "", am: "" });
  };

  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    const next = new Set(selection);
    if (e.shiftKey && lastClickedRef.current) {
      const target = items.find((x) => x.id === id);
      const list = items.filter((i) => i.action === target?.action);
      const a = list.findIndex((i) => i.id === lastClickedRef.current);
      const b = list.findIndex((i) => i.id === id);
      const [s, t] = a < b ? [a, b] : [b, a];
      for (let i = s; i <= t; i++) next.add(list[i].id);
    } else if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    lastClickedRef.current = id;
    setSelection(next);
  };

  const doBulkMove = useCallback(
    (
      ids: string[],
      to: "replace" | "repair",
      values?: {
        condition: ItemCondition;
        origin: ItemOrigin | null;
        isRecovery?: boolean;
      },
    ) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      snapshot();

      setItems((prev) =>
        prev.map((i) =>
          idSet.has(i.id)
            ? {
                ...i,
                action: to,
                isRecovery: to === "replace" ? values?.isRecovery ?? i.isRecovery : false,
                condition:
                  to === "replace"
                    ? values?.condition ?? (i.condition as ItemCondition) ?? "new"
                    : null,
                origin:
                  to === "replace" ? values?.origin ?? (i.origin as ItemOrigin) ?? null : null,
              }
            : i,
        ),
      );
      setSelection(new Set());

      start(async () => {
        try {
          unwrap(await bulkMoveItems(ids, to, values));
          toast.success(
            tr(
              `${ids.length} እቃዎች ተዛውረዋል`,
              `${ids.length} item${ids.length === 1 ? "" : "s"} moved`,
            ),
          );
        } catch (err) {
          const prev = historyRef.current.pop();
          if (prev) setItems(prev);
          toast.error(err instanceof Error ? err.message : "Move failed");
        }
      });
    },
    [snapshot, tr],
  );

  const bulkMove = (to: "replace" | "repair") => {
    if (!selection.size) return;
    const moving = items.filter((i) => selection.has(i.id) && i.action !== to);
    if (moving.length === 0) {
      toast.info(tr("የሚዛወር ነገር የለም", "Nothing to move"));
      return;
    }
    const ids = moving.map((i) => i.id);
    if (to === "replace") {
      setConditionFor({ kind: "bulk-move", ids });
    } else {
      doBulkMove(ids, "repair");
    }
  };

  const bulkDelete = () => {
    if (!selection.size) return;
    const ids = Array.from(selection);
    snapshot();
    setItems((prev) => prev.filter((i) => !selection.has(i.id)));
    setSelection(new Set());
    start(async () => {
      try {
        unwrap(await bulkDeleteItems(ids));
        toast.success(
          tr(
            `${ids.length} እቃዎች ተሰርዘዋል`,
            `${ids.length} item${ids.length === 1 ? "" : "s"} removed`,
          ),
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Delete failed");
      }
    });
  };

  const bulkRecovery = (v: boolean) => {
    if (!selection.size) return;
    const ids = Array.from(selection);
    snapshot();
    setItems((prev) =>
      prev.map((i) =>
        selection.has(i.id) && i.action === "replace" ? { ...i, isRecovery: v } : i,
      ),
    );
    setSelection(new Set());
    start(async () => {
      try {
        unwrap(await bulkSetRecovery(ids, v));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Update failed");
      }
    });
  };

  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const action = items.find((i) => i.id === dragId)?.action;
    if (!action) return;

    snapshot();

    const list = items.filter((i) => i.action === action).sort((a, b) => a.position - b.position);
    const from = list.findIndex((i) => i.id === dragId);
    const to = list.findIndex((i) => i.id === targetId);
    if (from < 0 || to < 0) return;

    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);

    const others = items.filter((i) => i.action !== action);
    const reordered = next.map((i, idx) => ({ ...i, position: idx + 1 }));
    setItems([...others, ...reordered]);

    start(async () => {
      try {
        unwrap(await reorderItems(report.id, action, reordered.map((i) => i.id)));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Reorder failed");
      }
    });

    setDragId(null);
    setDragOverId(null);
  };

  const nudge = (id: string, delta: -1 | 1) => {
    const action = items.find((i) => i.id === id)?.action;
    if (!action) return;
    const list = items.filter((i) => i.action === action);
    const from = list.findIndex((i) => i.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    snapshot();
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const reordered = next.map((i, idx) => ({ ...i, position: idx + 1 }));
    setItems([...items.filter((i) => i.action !== action), ...reordered]);
    start(async () => {
      try {
        unwrap(await reorderItems(report.id, action, reordered.map((i) => i.id)));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not reorder");
      }
    });
  };

  const handleConditionSubmit = (values: {
    condition: ItemCondition | null;
    origin: ItemOrigin | null;
    isSalvage: boolean;
    remark: string;
  }) => {
    if (!conditionFor) return;

    if (conditionFor.kind === "search") {
      addPart(conditionFor.hit, conditionFor.action, {
        condition: values.condition,
        origin: values.origin,
        isRecovery: values.isSalvage,
        remark: values.remark,
      });
    } else if (conditionFor.kind === "custom") {
      addPart({ names: cleanNames(custom), partId: null }, conditionFor.action, {
        condition: values.condition,
        origin: values.origin,
        isRecovery: values.isSalvage,
        remark: values.remark,
      });
      setCustom({ en: "", am: "" });
    } else if (conditionFor.kind === "edit") {
      const capturedId = conditionFor.item.id;
      const resolvedNow = pendingIdsRef.current.get(capturedId) ?? capturedId;
      snapshot();
      setItems((prev) =>
        prev.map((x) =>
          x.id === capturedId || x.id === resolvedNow
            ? {
                ...x,
                condition: values.condition,
                origin: values.origin,
                isRecovery: values.isSalvage,
                remark: values.remark,
              }
            : x,
        ),
      );
      start(async () => {
        try {
          let targetId = pendingIdsRef.current.get(capturedId) ?? capturedId;
          if (targetId.startsWith("pending-")) {
            const inflight = pendingPromisesRef.current.get(targetId);
            if (inflight) {
              const savedId = await inflight;
              if (!savedId) return;
              targetId = savedId;
            }
          }
          unwrap(await updateItemDetails(targetId, {
            condition: values.condition,
            origin: values.origin,
            isRecovery: values.isSalvage,
            remark: values.remark,
          }));
          toast.success(tr("ለውጡ ተቀምጧል", "Remark and details saved"));
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Update failed");
        }
      });
    } else if (conditionFor.kind === "bulk-move") {
      doBulkMove(conditionFor.ids, "replace", {
        condition: values.condition!,
        origin: values.origin,
        isRecovery: values.isSalvage,
      });
    }
  };

  /* ---------- header: autosaves as a draft; completeness is checked when finalizing ---------- */
  const headerRef = useRef(header);
  headerRef.current = header;
  const editVersion = useRef(0);
  const saveSeq = useRef(0);

  const missing = useMemo(
    () =>
      missingHeaderFields({
        coverage: header.coverage,
        reportDate: header.reportDate,
        branchId: header.branchId,
        vehicleType: header.vehicleType,
        plateNo: header.plateNo,
        manufactureYear: header.manufactureYear,
        chassisNo: header.chassisNo,
        model: header.model,
      }),
    [header],
  );

  const fieldLabel: Record<string, string> = {
    coverage: messages.form.coverage,
    reportDate: messages.form.reportDate,
    branchId: messages.form.branch,
    vehicleType: messages.form.vehicleType,
    plateNo: messages.form.plateNo,
    manufactureYear: messages.form.manufactureYear,
    chassisNo: messages.form.chassisNo,
    model: messages.form.model,
  };

  const updateHeader = (patch: Partial<typeof header>) => {
    editVersion.current += 1;
    setHeader((h) => ({ ...h, ...patch }));
    setHeaderDirty(true);
    setHeaderErrors((e) => {
      const n = { ...e };
      for (const k of Object.keys(patch)) delete n[k];
      return n;
    });
  };

  const reportVersionRef = useRef(reportVersion);
  reportVersionRef.current = reportVersion;

  const buildHeaderPayload = useCallback(() => {
    const h = headerRef.current;
    return {
      coverage: (h.coverage || null) as "comprehensive" | "third_party" | null,
      reportDate: h.reportDate || undefined,
      branchId: h.branchId ? Number(h.branchId) : null,
      vehicleType: h.vehicleType,
      plateNo: h.plateNo,
      engineNo: h.engineNo,
      chassisNo: h.chassisNo,
      model: h.model,
      manufactureYear:
        h.manufactureYear === ""
          ? null
          : h.manufactureYear.length === 4
            ? Number(h.manufactureYear)
            : undefined,
      printLang: h.printLang as "en" | "am" | "om",
      remarks: h.remarks,
      claimRef: h.claimRef,
      expectedVersion: reportVersionRef.current,
    };
  }, []);

  const saveHeaderNow = useCallback(async (): Promise<boolean> => {
    if (readonly) return true;
    const version = editVersion.current;
    const seq = ++saveSeq.current;
    const payload = buildHeaderPayload();

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await queuePendingHeader(report.id, payload);
      if (seq === saveSeq.current) {
        setIsOnline(false);
        setSaveState("offline");
      }
      return false;
    }

    setSaveState("saving");
    try {
      const saved = unwrap(await saveReportHeader(report.id, payload));
      await clearPendingHeader(report.id);
      if (saved && typeof saved === "object" && "version" in saved && typeof saved.version === "number") {
        setReportVersion(saved.version);
      }
      setVersionConflict(false);
      if (seq === saveSeq.current) {
        setSaveState("saved");
        // keep "dirty" if the user typed again while this save was in flight
        if (editVersion.current === version) setHeaderDirty(false);
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save failed";
      if (msg.toLowerCase().includes("updated elsewhere")) {
        setVersionConflict(true);
        if (seq === saveSeq.current) setSaveState("error");
        toast.error(msg);
        return false;
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queuePendingHeader(report.id, payload);
        if (seq === saveSeq.current) setSaveState("offline");
        return false;
      }
      // Also queue locally as a safety net for transient network drops
      await queuePendingHeader(report.id, payload);
      if (seq === saveSeq.current) setSaveState("error");
      toast.error(msg);
      return false;
    }
  }, [report.id, readonly, buildHeaderPayload]);

  // Network online/offline listeners + auto-flush queued offline header draft
  useEffect(() => {
    if (readonly || typeof window === "undefined") return;
    setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);

    const flushQueued = async () => {
      const pending = await getPendingHeader(report.id);
      if (!pending) return;
      try {
        const saved = unwrap(
          await saveReportHeader(report.id, {
            ...pending.payload,
            expectedVersion: reportVersionRef.current,
          }),
        );
        await clearPendingHeader(report.id);
        if (saved && typeof saved === "object" && "version" in saved && typeof saved.version === "number") {
          setReportVersion(saved.version);
        }
        setHeaderDirty(false);
        setSaveState("saved");
        toast.success(
          tr("ከመስመር ውጭ የተቀመጠው ለውጥ ተመሳስሏል", "Offline draft synced to server"),
        );
      } catch {
        // Leave in IndexedDB for next retry
      }
    };

    const onOnline = () => {
      setIsOnline(true);
      void flushQueued();
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (navigator.onLine) {
      void flushQueued();
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [readonly, report.id, tr]);

  // Debounced duplicate vehicle / claim check (90-day lookback)
  useEffect(() => {
    if (readonly) return;
    const plate = header.plateNo.trim();
    const chassis = header.chassisNo.trim();
    const claim = header.claimRef.trim();
    if (plate.length < 3 && chassis.length < 3 && claim.length < 3) {
      setDuplicateMatches([]);
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          reportId: report.id,
          plateNo: plate,
          chassisNo: chassis,
          claimRef: claim,
        });
        const res = await fetch(`/api/reports/duplicates?${qs.toString()}`, {
          signal: ctl.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        setDuplicateMatches(Array.isArray(json.matches) ? json.matches : []);
      } catch {
        // ignore abort/offline
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [readonly, report.id, header.plateNo, header.chassisNo, header.claimRef]);

  // autosave ~1.2 s after the last keystroke
  useEffect(() => {
    if (!headerDirty || readonly) return;
    const t = setTimeout(() => {
      void saveHeaderNow();
    }, 1200);
    return () => clearTimeout(t);
  }, [header, headerDirty, readonly, saveHeaderNow]);

  // Ctrl+S saves now; warn before leaving with unsaved edits
  useEffect(() => {
    if (readonly) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveHeaderNow();
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (headerDirty) e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [readonly, headerDirty, saveHeaderNow]);

  const saveBadge = readonly ? null : saveState === "saving" ? (
    <span className="text-xs text-[color:var(--mut)]">{messages.form.saving}</span>
  ) : saveState === "offline" || !isOnline ? (
    <span className="inline-flex items-center gap-1 rounded-[var(--r-sm)] bg-[color:var(--warn-2)] px-2 py-0.5 text-xs font-medium text-[color:var(--warn)]">
      <WifiOff className="h-3 w-3" />
      <span>{tr("ከመስመር ውጭ — በመሳሪያ ተቀምጧል", "Offline — saved locally")}</span>
    </span>
  ) : saveState === "error" ? (
    <button type="button" onClick={() => void saveHeaderNow()} className="text-xs font-medium text-[color:var(--rep)] underline">
      {tr("አልተቀመጠም — እንደገና ሞክር", "Couldn't save — retry")}
    </button>
  ) : headerDirty ? (
    <span className="text-xs text-[color:var(--warn)]">{tr("ያልተቀመጡ ለውጦች", "Unsaved changes")}</span>
  ) : saveState === "saved" ? (
    <span className="inline-flex items-center gap-1 text-xs text-[color:var(--success)]">
      <Check className="h-3.5 w-3.5" />
      {messages.form.saved}
    </span>
  ) : null;

  const openFinalize = () => {
    const req = messages.form.required ?? "Required";
    const e: Record<string, string> = {};
    for (const k of missing) e[k] = req;
    setHeaderErrors(e);
    setFinalizeOpen(true);
  };

  const fixDetails = () => {
    setFinalizeOpen(false);
    setHeaderOpen(true);
    setTab("details");
  };

  const doDiscard = async () => {
    try {
      unwrap(await deleteDraftReport(report.id));
      toast.success(tr("ረቂቁ ተሰርዟል", "Draft discarded"));
      router.push(`/${locale}/reports`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not discard the draft");
    }
  };

  const goPreview = async () => {
    if (headerDirty && !(await saveHeaderNow())) return;
    router.push(`/${locale}/reports/${report.id}/preview`);
  };

  const doFinalize = async () => {
    setFinalizing(true);
    try {
      if (headerDirty && !(await saveHeaderNow())) return;
      unwrap(await finalizeReport(report.id));
      toast.success(tr("ሪፖርቱ ተጠናቅቋል", "Report finalized"));
      router.push(`/${locale}/reports/${report.id}/preview`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not finalize");
    } finally {
      setFinalizing(false);
    }
  };

  const salvageCount = replaces.filter((i) => i.isRecovery).length;
  const steps = [
    { label: tr("መረጃ", "Details"), done: missing.length === 0, current: missing.length > 0 },
    { label: tr("እቃዎች", "Parts"), done: missing.length === 0 && items.length > 0, current: missing.length === 0 && items.length === 0 },
    { label: tr("ማጠናቀቅ", "Finalize"), done: false, current: missing.length === 0 && items.length > 0 },
  ];
  const openReopenDialog = () => {
    setReopenReasonText("");
    setConfirmReopen(true);
  };

  const doVoid = async () => {
    setVoiding(true);
    try {
      unwrap(await voidReport(report.id, voidReasonText));
      toast.success(tr("ሪፖርቱ ተሰርዟል", "Report voided"));
      setVoidOpen(false);
      setVoidReasonText("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not void the report");
    } finally {
      setVoiding(false);
    }
  };

  const handleReopen = () => {
    setReopening(true);
    start(async () => {
      try {
        unwrap(await reopenReport(report.id, reopenReasonText));
        setConfirmReopen(false);
        setReopenReasonText("");
        toast.success(
          tr(
            "ሪፖርቱ እንደገና ተከፍቷል — ሁሉም መስኮች ሊስተካከሉ ይችላሉ",
            "Report reopened — all fields are now editable",
          ),
        );
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not reopen");
      } finally {
        setReopening(false);
      }
    });
  };

  return (
    <div className={"space-y-4 " + (readonly ? "" : "pb-20 lg:pb-0")}>
      {!readonly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Steps steps={steps} />
          <button
            type="button"
            onClick={() => setDiscardOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[var(--r)] px-2.5 py-1.5 text-xs font-medium text-[color:var(--mut)] hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{tr("ረቂቁን ሰርዝ", "Discard draft")}</span>
          </button>
        </div>
      )}
      {!readonly && (
        <div
          role="tablist"
          className="sticky top-16 z-10 -mx-4 border-b border-[color:var(--line)] bg-[color:var(--bg)]/95 px-4 py-2 backdrop-blur lg:hidden"
        >
          <div className="flex gap-1 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-1">
            {(
              [
                ["details", tr("መረጃ", "Details"), missing.length > 0 ? "!" : ""],
                ["parts", tr("እቃ ጨምር", "Add parts"), ""],
                ["list", tr("ዝርዝር", "List"), items.length > 0 ? String(items.length) : ""],
              ] as const
            ).map(([k, label, badge]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={
                  "flex flex-1 items-center justify-center gap-1.5 rounded-[var(--r)] px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm " +
                  (tab === k
                    ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                <span>{label}</span>
                {badge && (
                  <span
                    className={
                      "inline-flex min-w-5 items-center justify-center rounded-[var(--r-sm)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums " +
                      (badge === "!"
                        ? "bg-[color:var(--rep-2)] text-[color:var(--rep)]"
                        : tab === k
                          ? "bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                          : "bg-[color:var(--card)]/70 text-[color:var(--ink-2)]")
                    }
                  >
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="space-y-4 max-lg:contents max-lg:space-y-0">
        {readonly && (
          <div
            className={
              "flex flex-wrap items-center gap-3 rounded-[var(--r-lg)] border p-4 " +
              (report.status === "finalized"
                ? "border-[color:var(--success)] bg-[color:var(--success-2)]"
                : report.status === "void"
                  ? "border-[color:var(--rep-line)] bg-[color:var(--rep-2)]"
                  : "border-[color:var(--line-2)] bg-[color:var(--bg)]")
            }
          >
            <span
              className={
                "flex h-9 w-9 flex-none items-center justify-center rounded-[var(--r)] text-white " +
                (report.status === "finalized"
                  ? "bg-[color:var(--success)]"
                  : report.status === "void"
                    ? "bg-[color:var(--rep)]"
                    : "bg-[color:var(--mut)]")
              }
            >
              {report.status === "finalized" ? (
                <Check className="h-5 w-5" strokeWidth={2.5} />
              ) : (
                <AlertCircle className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {report.status === "finalized"
                  ? tr(`ሪፖርት ${report.reportNo ?? ""} ተጠናቅቋል`, `Report ${report.reportNo ?? ""} is finalized`)
                  : report.status === "void"
                    ? tr(`ሪፖርት ${report.reportNo ?? ""} ተሰርዟል`, `Report ${report.reportNo ?? ""} is void`)
                    : tr(`ሪፖርቱ ${report.status} ሁኔታ ላይ ነው`, `Report is ${report.status}`)}
              </p>
              <p className="text-xs text-[color:var(--mut)]">
                {report.status === "finalized"
                  ? tr("ለማስተካከል ሪፖርቱን እንደገና ይክፈቱ። ሁሉም መስኮች እንደገና ሊስተካከሉ ይችላሉ።", "To make changes, reopen this report. All fields become editable again.")
                  : report.status === "void"
                    ? `${tr("የመሰረዝ ምክንያት", "Reason")}: ${report.voidReason ?? "—"}`
                    : tr("ይህ ሪፖርት ሊስተካከል አይችልም።", "This report cannot be edited.")}
              </p>
            </div>
            {report.status === "finalized" && (
              <div className="flex flex-wrap items-center gap-2">
                {canVoid && (
                  <Button variant="outline-danger" onClick={() => setVoidOpen(true)}>
                    {tr("ሪፖርቱን ሰርዝ", "Void report")}
                  </Button>
                )}
                <Button variant="primary" onClick={openReopenDialog} loading={reopening}>
                  {tr("እንደገና ለማርትዕ", "Reopen for editing")}
                </Button>
              </div>
            )}
          </div>
        )}

        {revisions.length > 0 && (
          <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)]">
            <button
              type="button"
              onClick={() => setRevisionsOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]"
            >
              <span className="inline-flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-[color:var(--warn)]" />
                <span>
                  {tr(
                    `የክለሳ ታሪክ (${revisions.length})`,
                    `Revision history (${revisions.length})`,
                  )}
                </span>
                {(report.revisionNo ?? 0) > 0 && (
                  <span className="rounded bg-[color:var(--warn-2)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[color:var(--warn)]">
                    Rev. #{report.revisionNo}
                  </span>
                )}
              </span>
              {revisionsOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-[color:var(--mut)]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[color:var(--mut)]" />
              )}
            </button>
            {revisionsOpen && (
              <div className="divide-y divide-[color:var(--line)] border-t border-[color:var(--line)] bg-[color:var(--bg)]/50">
                {revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[color:var(--ink)]">
                          Rev. #{rev.revisionNo}
                        </span>
                        {rev.reopenedByName && (
                          <span className="text-[color:var(--ink-2)]">
                            · {rev.reopenedByName}
                          </span>
                        )}
                        {rev.itemCounts && (
                          <span className="font-mono text-[11px] text-[color:var(--mut)]">
                            ({rev.itemCounts.replace} {tr("መተኪያ", "Rpl")} /{" "}
                            {rev.itemCounts.repair} {tr("ጥገና", "Rpr")} /{" "}
                            {rev.itemCounts.salvage} {tr("ቅሪት", "Slv")})
                          </span>
                        )}
                      </div>
                      {rev.reason && (
                        <p className="text-[color:var(--ink-2)]">{rev.reason}</p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[color:var(--mut)]">
                      {rev.reopenedAt ? rev.reopenedAt.slice(0, 16).replace("T", " ") : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className={"rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-sm)] " + hideUnless("details")}>
          {!readonly && !headerOpen ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold">{report.reportNo ?? tr("ረቂቅ", "Draft")}</span>
                  {header.coverage && (
                    <span
                      className={
                        "rounded-full border px-2 py-0.5 text-xs font-medium " +
                        (header.coverage === "comprehensive"
                          ? "border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                          : "border-[color:var(--warn-line)] bg-[color:var(--warn-2)] text-[color:var(--warn)]")
                      }
                    >
                      {header.coverage === "comprehensive" ? tr("ሙሉ", "Comprehensive") : tr("ሦስተኛ ወገን", "Third party")}
                    </span>
                  )}
                  {saveBadge}
                </div>
                <p className="mt-0.5 truncate text-sm text-[color:var(--ink-2)]">
                  <span className="font-mono font-medium">{header.plateNo || "—"}</span>
                  {" · "}
                  {[header.vehicleType, header.model, header.manufactureYear].filter(Boolean).join(" ") || "—"}
                </p>
                <p className="truncate font-mono text-xs text-[color:var(--mut)]">{header.chassisNo}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setHeaderOpen(true)}>
                {tr("መረጃውን አርትዕ", "Edit details")}
              </Button>
            </div>
          ) : (
            <>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wider text-[color:var(--mut)]">
                {tr("ሪፖርት", "Report")}
              </h2>
              <div className="flex items-center gap-2">
                <p className="text-lg font-semibold">{report.reportNo ?? tr("ረቂቅ", "Draft")}</p>
                {header.coverage && (
                  <span
                    className={
                      "rounded-full border px-2 py-0.5 text-xs font-medium " +
                      (header.coverage === "comprehensive"
                        ? "border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                        : "border-[color:var(--warn-line)] bg-[color:var(--warn-2)] text-[color:var(--warn)]")
                    }
                  >
                    {header.coverage === "comprehensive"
                      ? tr("ሙሉ · Full", "Comprehensive")
                      : tr("ሦስተኛ · 3rd", "Third party")}
                  </span>
                )}
              </div>
            </div>
            {saveBadge}
          </div>

          <div className="mb-4">
            <div className="mb-1.5 text-xs font-medium text-[color:var(--mut)]">
              {messages.form.coverage}
              <span className="ml-0.5 text-[color:var(--rep)]">*</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["comprehensive", "third_party"] as const).map((v) => (
                <label
                  key={v}
                  className={
                    "flex cursor-pointer items-center gap-2 rounded-[var(--r)] border-2 px-3 py-2.5 text-sm transition-colors " +
                    (header.coverage === v
                      ? "border-[color:var(--acc-ink)] bg-[color:var(--acc-2)]"
                      : headerErrors.coverage && !header.coverage
                        ? "border-[color:var(--rep)]"
                        : "border-[color:var(--line)] hover:border-[color:var(--line-2)]")
                  }
                >
                  <input
                    type="radio"
                    className="sr-only"
                    checked={header.coverage === v}
                    onChange={() => updateHeader({ coverage: v })}
                    disabled={readonly}
                  />
                  <span
                    className={
                      "flex h-4 w-4 items-center justify-center rounded-full border-2 " +
                      (header.coverage === v ? "border-[color:var(--acc-ink)]" : "border-[color:var(--line-2)]")
                    }
                  >
                    {header.coverage === v && <span className="h-2 w-2 rounded-full bg-[color:var(--acc-ink)]" />}
                  </span>
                  {v === "comprehensive" ? messages.form.comprehensive : messages.form.thirdParty}
                </label>
              ))}
            </div>
            {headerErrors.coverage && !header.coverage && (
              <p className="mt-1 text-xs text-[color:var(--rep)]">{headerErrors.coverage}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <Field label={messages.form.reportDate} required error={headerErrors.reportDate}>
              <Input
                type="date"
                value={header.reportDate}
                disabled={readonly}
                onChange={(e) => updateHeader({ reportDate: e.target.value })}
              />
            </Field>
            <Field label={messages.form.branch} required error={headerErrors.branchId}>
              <Select
                value={header.branchId}
                disabled={readonly}
                onChange={(e) => updateHeader({ branchId: e.target.value })}
              >
                <option value="">—</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {locale === "am" ? b.names.am ?? b.names.en : b.names.en ?? b.code}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={messages.form.plateNo} required error={headerErrors.plateNo}>
              <Input value={header.plateNo} disabled={readonly} onChange={(e) => updateHeader({ plateNo: e.target.value })} />
            </Field>
            <Field label={messages.form.chassisNo} required error={headerErrors.chassisNo}>
              <Input value={header.chassisNo} disabled={readonly} onChange={(e) => updateHeader({ chassisNo: e.target.value })} />
            </Field>
            <Field label={messages.form.vehicleType} required error={headerErrors.vehicleType}>
              <Input value={header.vehicleType} disabled={readonly} onChange={(e) => updateHeader({ vehicleType: e.target.value })} />
            </Field>
            <Field label={messages.form.manufactureYear} required error={headerErrors.manufactureYear}>
              <Input
                value={header.manufactureYear}
                disabled={readonly}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  updateHeader({ manufactureYear: digits });
                }}
              />
            </Field>
            <Field label={messages.form.engineNo} hint={tr("አማራጭ", "Optional")}>
              <Input value={header.engineNo} disabled={readonly} onChange={(e) => updateHeader({ engineNo: e.target.value })} />
            </Field>
            <Field label={messages.form.model} required error={headerErrors.model}>
              <Input value={header.model} disabled={readonly} onChange={(e) => updateHeader({ model: e.target.value })} />
            </Field>
          </div>

          {versionConflict && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--r)] border border-[color:var(--danger-border)] bg-[color:var(--danger-soft)] px-3 py-2 text-xs text-[color:var(--danger)]">
              <span className="font-medium">
                {tr(
                  "ይህ ሪፖርት በሌላ ቦታ ተሻሽሏል። የቅርብ ጊዜውን ረቂቅ ለመጫን ገጹን ያድሱ።",
                  "This report was updated elsewhere. Refresh to load the latest draft.",
                )}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                icon={<RefreshCw className="h-3 w-3" />}
                onClick={() => window.location.reload()}
              >
                {tr("ገጹን አድስ", "Refresh draft")}
              </Button>
            </div>
          )}

          {duplicateMatches.length > 0 &&
            dismissedDupKey !== duplicateMatches.map((m) => m.id).join(",") && (
              <div className="mb-3 rounded-[var(--r)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--warn)]" />
                    <div>
                      <div className="font-semibold text-[color:var(--ink)]">
                        {tr(
                          `ባለፉት 90 ቀናት ውስጥ ተመሳሳይ ተሽከርካሪ/መለያ ተገኝቷል (${duplicateMatches.length})`,
                          `Similar plate, chassis, or claim found in the last 90 days (${duplicateMatches.length})`,
                        )}
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {duplicateMatches.map((m) => (
                          <li key={m.id} className="flex flex-wrap items-center gap-2">
                            <a
                              href={`/${locale}/reports/${m.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-semibold text-[color:var(--acc-ink)] underline"
                            >
                              <span>{m.reportNo ?? tr("ረቂቅ", "Draft")}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <span className="text-[color:var(--ink-2)]">
                              · {m.branchCode} · {m.reportDate} · {m.status}
                              {m.plateNo ? ` · ${m.plateNo}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedDupKey(duplicateMatches.map((m) => m.id).join(","))
                    }
                    aria-label="Dismiss alert"
                    className="rounded p-0.5 text-[color:var(--mut)] hover:text-[color:var(--ink)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

          {!readonly && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[color:var(--mut)]">
                {missing.length > 0
                  ? tr(`${missing.length} አስፈላጊ መስኮች ይቀራሉ`, `${missing.length} required field${missing.length === 1 ? "" : "s"} left`)
                  : tr("ሁሉም አስፈላጊ መስኮች ተሞልተዋል", "All required details filled in")}
                {" · "}
                {tr("ለውጦች በራስ-ሰር ይቀመጣሉ (Ctrl+S)", "changes save automatically (Ctrl+S)")}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => void saveHeaderNow()}>
                  {tr("አሁን አስቀምጥ", "Save now")}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={missing.length > 0}
                  title={missing.length > 0 ? missing.map((k) => fieldLabel[k]).join(", ") : ""}
                  onClick={async () => {
                    if (headerDirty && !(await saveHeaderNow())) return;
                    setHeaderOpen(false);
                    setTab("parts");
                  }}
                >
                  {tr("ጨርሻለሁ", "Done")}
                </Button>
              </div>
            </div>
          )}
            </>
          )}
        </div>

        <div className={hideUnless("details")}>
          <ReportPhotosPanel
            reportId={report.id}
            initialPhotos={initialPhotos}
            readonly={readonly}
            locale={locale}
          />
        </div>

        {!readonly && (
          <div className={"rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-sm)] " + hideUnless("parts")}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-[color:var(--mut)]">
                {messages.form.searchParts}
              </h3>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[color:var(--mut)]">
                <input
                  type="checkbox"
                  checked={askDetails}
                  onChange={(e) => updateAskDetails(e.target.checked)}
                  className="h-3.5 w-3.5"
                />
                {tr("ሲጨመር ዝርዝር ጠይቅ", "Ask for details when adding")}
              </label>
            </div>
            <Input
              autoFocus
              data-part-search
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(shown.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter" && shown[active]) {
                  e.preventDefault();
                  if (e.shiftKey) quickAdd(shown[active], "repair");
                  else if (e.ctrlKey || e.metaKey) quickAdd(shown[active], "replace", "used");
                  else quickAdd(shown[active], "replace", "new");
                }
              }}
              placeholder={messages.form.searchPh}
              className="!border-2 !border-[color:var(--acc-ink)] !py-2.5 !text-base"
            />
            <p className="mt-1.5 text-[11px] text-[color:var(--mut)]">
              {tr(
                "Enter = መተኪያ (አዲስ) · Ctrl+Enter = መተኪያ (ያገለገለ) · Shift+Enter = ጥገና",
                "Enter = Replace (new) · Ctrl+Enter = Replace (used) · Shift+Enter = Repair",
              )}
            </p>

            {shown.length > 0 && (
              <div className="mt-3 overflow-hidden rounded-[var(--r)] border border-[color:var(--line)]">
                {showingTop && (
                  <div className="bg-[color:var(--bg)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--mut)]">
                    {tr("በብዛት የሚጠቀሙባቸው", "Frequently used")}
                  </div>
                )}
                <div ref={listRef} className="max-h-[42vh] overflow-auto">
                  {shown.map((h, i) => {
                    const inl = h.id ? inList.get(h.id) : undefined;
                    const names = h.names ?? {};
                    return (
                      <div
                        key={h.id || `hit-${i}`}
                        data-active={i === active}
                        onClick={() => setActive(i)}
                        className={
                          "flex flex-wrap items-center gap-2 border-b border-[color:var(--line)] px-3 py-2 last:border-b-0 " +
                          (i === active ? "bg-[color:var(--acc-2)]" : "hover:bg-[color:var(--bg)]")
                        }
                      >
                        <div className="min-w-[10rem] flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-semibold">
                            <span>{names.am || names.en || "—"}</span>
                            {names.en && names.am && (
                              <span className="text-xs font-normal text-[color:var(--mut)]">/ {names.en}</span>
                            )}
                          </div>
                          {inl && (
                            <div className="text-[10px] font-medium text-[color:var(--warn)]">
                              {tr("በዝርዝሩ አለ", "Already in list")}:{" "}
                              {[
                                inl.replace ? `${tr("መተኪያ", "Replace")} ×${inl.replace}` : "",
                                inl.repair ? `${tr("ጥገና", "Repair")} ×${inl.repair}` : "",
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </div>
                          )}
                        </div>
                        <AddButtons
                          tr={tr}
                          messages={messages}
                          onReplace={(c) => quickAdd(h, "replace", c)}
                          onRepair={() => quickAdd(h, "repair")}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {!showingTop && !searching && hits.length === 0 && (
              <p className="mt-3 rounded-[var(--r)] bg-[color:var(--bg)] px-3 py-3 text-center text-sm text-[color:var(--mut)]">
                {tr(
                  "ምንም አልተገኘም። ፊደላትን ይቀንሱ ወይም በእጅ ይጨምሩ።",
                  "No parts found. Try fewer letters, or add it manually below.",
                )}
              </p>
            )}

            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-[color:var(--acc-ink)] hover:underline">
                {messages.form.addManual}
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  value={custom.en}
                  onChange={(e) => setCustom({ ...custom, en: e.target.value })}
                  placeholder={messages.form.enName}
                />
                <Input
                  value={custom.am}
                  onChange={(e) => setCustom({ ...custom, am: e.target.value })}
                  placeholder={messages.form.amName}
                  className="font-ethiopic"
                />
              </div>
              <div className="mt-2">
                <AddButtons
                  tr={tr}
                  messages={messages}
                  onReplace={(c) => quickAddCustom("replace", c)}
                  onRepair={() => quickAddCustom("repair")}
                />
              </div>
            </details>
          </div>
        )}
      </section>

      <section className={"space-y-4 " + hideUnless("list")}>
        {selection.size > 0 && !readonly && (
          <div className="anim-slide sticky top-16 max-lg:top-[7.5rem] z-10 flex flex-wrap items-center gap-2 rounded-[var(--r-lg)] border border-[color:var(--acc-ink)] bg-[color:var(--acc-2)] px-3 py-2 shadow-[var(--shadow)]">
            <span className="text-sm font-medium text-[color:var(--acc-ink)]">
              {selection.size} {tr("ተመርጠዋል", "selected")}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button size="xs" variant="secondary" onClick={() => bulkMove("replace")}>
                → {tr("መተኪያ", "Replace")}
              </Button>
              <Button size="xs" variant="secondary" onClick={() => bulkMove("repair")}>
                → {tr("ጥገና", "Repair")}
              </Button>
              <Button size="xs" variant="secondary" onClick={() => bulkRecovery(true)}>
                {tr("ቅሪት", "Salvage")}
              </Button>
              <Button size="xs" variant="secondary" onClick={() => bulkRecovery(false)}>
                {tr("ቅሪት አይደለም", "Not salvage")}
              </Button>
              <Button size="xs" variant="danger" onClick={bulkDelete}>
                {tr("ሰርዝ", "Delete")}
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setSelection(new Set())}>
                {tr("ተወው", "Cancel")}
              </Button>
            </div>
          </div>
        )}

        {!readonly && historyRef.current.length > 0 && (
          <div className="flex items-center justify-between rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3 py-2 text-sm shadow-[var(--shadow-xs)]">
            <span className="text-[color:var(--mut)]">
              {historyRef.current.length} {tr("ለውጦች መመለስ ይቻላል", "changes available to undo")}
            </span>
            <Button size="xs" variant="secondary" onClick={undo}>
              ↶ {tr("መልስ", "Undo")} <span className="ml-1 text-[10px] text-[color:var(--mut)]">Ctrl+Z</span>
            </Button>
          </div>
        )}

        <ItemList
          title={messages.form.replaceList}
          tone="rep"
          items={replaces}
          selection={selection}
          readonly={readonly}
          messages={messages}
          locale={locale}
          onSelect={handleToggleSelect}
          onRemove={(id) => {
            snapshot();
            setItems((p) => p.filter((x) => x.id !== id));
            start(async () => {
              try {
                unwrap(await removeItem(id));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Remove failed");
              }
            });
          }}
          onToggleRecovery={(id, v) => {
            snapshot();
            setItems((p) => p.map((x) => (x.id === id ? { ...x, isRecovery: v } : x)));
            start(async () => {
              try {
                unwrap(await toggleRecovery(id, v));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Update failed");
              }
            });
          }}
          onEditDetails={(it) =>
            setConditionFor({
              kind: "edit",
              item: it,
            })
          }
          dragId={dragId}
          dragOverId={dragOverId}
          onDragStart={setDragId}
          onDragOver={setDragOverId}
          onDrop={dropOn}
          onNudge={nudge}
          onDragEnd={() => {
            setDragId(null);
            setDragOverId(null);
          }}
        />

        <ItemList
          title={messages.form.repairList}
          tone="fix"
          items={repairs}
          selection={selection}
          readonly={readonly}
          messages={messages}
          locale={locale}
          onSelect={handleToggleSelect}
          onRemove={(id) => {
            snapshot();
            setItems((p) => p.filter((x) => x.id !== id));
            start(async () => {
              try {
                unwrap(await removeItem(id));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Remove failed");
              }
            });
          }}
          onEditDetails={(it) =>
            setConditionFor({
              kind: "edit",
              item: it,
            })
          }
          dragId={dragId}
          dragOverId={dragOverId}
          onDragStart={setDragId}
          onDragOver={setDragOverId}
          onDrop={dropOn}
          onNudge={nudge}
          onDragEnd={() => {
            setDragId(null);
            setDragOverId(null);
          }}
        />

        <div className={"flex flex-wrap items-center justify-end gap-3 " + (readonly ? "" : "max-lg:hidden")}>
          {readonly ? (
            <>
              <Button variant="ghost" onClick={() => router.push(`/${locale}/reports`)}>
                ← {tr("ሁሉም ሪፖርቶች", "All reports")}
              </Button>
              <Button variant="secondary" onClick={() => router.push(`/${locale}/reports/${report.id}/preview`)}>
                {tr("ቅድመ እይታ", "Preview")}
              </Button>
              <a href={`/api/reports/${report.id}/pdf`} target="_blank" rel="noreferrer">
                <Button
                  variant="primary"
                  icon={<Download className="h-4 w-4" />}
                >
                  {tr("PDF አውርድ", "Download PDF")}
                </Button>
              </a>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={goPreview}>
                {tr("ቅድመ እይታ", "Preview")}
              </Button>
              <Button variant="primary" disabled={replaces.length === 0 && repairs.length === 0} onClick={openFinalize}>
                {messages.app.finalize} →
              </Button>
            </>
          )}
        </div>
      </section>

      <PartConditionModal
        open={conditionFor !== null}
        onClose={() => setConditionFor(null)}
        onSubmit={handleConditionSubmit}
        messages={messages}
        locale={locale}
        action={
          conditionFor?.kind === "edit" 
            ? conditionFor.item.action 
            : conditionFor?.kind === "search" 
              ? conditionFor.action 
              : conditionFor?.kind === "custom" 
                ? conditionFor.action 
                : "replace"
        }
        initial={
          conditionFor?.kind === "edit"
            ? {
                condition: (conditionFor.item.condition ?? null) as ItemCondition | null,
                origin: (conditionFor.item.origin ?? null) as ItemOrigin | null,
                isSalvage: conditionFor.item.isRecovery,
                remark: conditionFor.item.remark,
              }
            : conditionFor?.kind === "search" && conditionFor.preset
              ? { condition: conditionFor.preset, origin: null, isSalvage: false, remark: "" }
              : undefined
        }
        partName={(() => {
          if (!conditionFor) return "";
          if (conditionFor.kind === "search") {
            return (
              conditionFor.hit.names[locale] ??
              conditionFor.hit.names.en ??
              conditionFor.hit.names.am ??
              ""
            );
          }
          if (conditionFor.kind === "custom") {
            return custom[locale as "en" | "am"] || custom.en || custom.am;
          }
          if (conditionFor.kind === "edit") {
            return conditionFor.item.names.am ?? conditionFor.item.names.en;
          }
          if (conditionFor.kind === "bulk-move") {
            const n = conditionFor.ids.length;
            return tr(
              `${n} እቃዎች ወደ "የሚለወጡ" ዝርዝር ይዛወራሉ። ለሁሉም አንድ ዓይነት ሁኔታ ይምረጡ።`,
              `${n} item${n === 1 ? "" : "s"} will be moved to the Replace column. Choose one condition that applies to all of them.`,
            );
          }
          return "";
        })()}
        title={
          conditionFor?.kind === "bulk-move"
            ? tr("ወደ መተኪያ ማዛወር", "Move to Replace")
            : conditionFor?.kind === "edit"
              ? conditionFor.item.action === "replace"
                ? tr("የመተኪያ ዝርዝር እና መግለጫ አርትዕ", "Edit part details & remark")
                : tr("የጥገና መግለጫ አርትዕ", "Edit repair remark")
              : undefined
        }
        submitLabel={
          conditionFor?.kind === "bulk-move"
            ? tr(
                `${conditionFor.ids.length} እቃዎችን አዛውር`,
                `Move ${conditionFor.ids.length} item${conditionFor.ids.length === 1 ? "" : "s"}`,
              )
            : conditionFor?.kind === "edit"
              ? tr("ለውጦችን አስቀምጥ", "Save changes")
              : undefined
        }
      />

      <Modal
        open={confirmReopen}
        onClose={() => {
          if (!reopening) setConfirmReopen(false);
        }}
        title={tr("ሪፖርቱን እንደገና ለማርትዕ ይክፈቱ?", "Reopen this report for editing?")}
        width="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmReopen(false)}
              disabled={reopening}
            >
              {tr("ተወው", "Cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleReopen}
              loading={reopening}
            >
              {tr("አዎ፣ ክፈት", "Yes, reopen")}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-[color:var(--ink-2)]">
            {tr(
              `ሪፖርት ${report.reportNo ?? ""} ወደ "ረቂቅ" ይመለሳል (Rev. #${(report.revisionNo ?? 0) + 1}) እና ያለፈው የተጠናቀቀ ቅጂ በክለሳ ታሪክ ይቀመጣል። የሪፖርት ቁጥሩ አይቀየርም።`,
              `Report ${report.reportNo ?? ""} will return to "draft" as Revision #${(report.revisionNo ?? 0) + 1}, with an immutable snapshot of the previous finalized version saved to revision history. The report number is preserved.`,
            )}
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[color:var(--mut)]">
              {tr("የመክፈቻ ምክንያት (አማራጭ)", "Reason for reopening (optional)")}
            </span>
            <textarea
              value={reopenReasonText}
              onChange={(e) => setReopenReasonText(e.target.value)}
              rows={2}
              maxLength={300}
              className="w-full resize-none rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] p-2 text-sm text-[color:var(--ink)] focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)]"
              placeholder={tr(
                "ለምሳሌ፡ የእቃ ሁኔታ ማስተካከያ / ተጨማሪ ጉዳት ተገኝቷል",
                "e.g. Correct part condition or add missed damage item",
              )}
            />
          </label>
        </div>
      </Modal>
      {!readonly && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--line)] bg-[color:var(--card)]/95 px-3 pt-2 backdrop-blur lg:hidden"
          style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-[1280px] items-center gap-2">
            <div className="min-w-0 flex-1 text-xs leading-tight">
              <div>
                <span className="font-semibold text-[color:var(--rep)]">{replaces.length}</span> {tr("መተኪያ", "Replace")}
                {" · "}
                <span className="font-semibold text-[color:var(--fix-ink)]">{repairs.length}</span> {tr("ጥገና", "Repair")}
              </div>
              <div className="mt-0.5">{saveBadge}</div>
            </div>
            <Button variant="secondary" size="sm" onClick={goPreview}>
              {tr("ቅድመ እይታ", "Preview")}
            </Button>
            <Button variant="primary" size="sm" disabled={items.length === 0} onClick={openFinalize}>
              {messages.app.finalize} →
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={voidOpen}
        onClose={() => {
          if (!voiding) setVoidOpen(false);
        }}
        title={tr("ሪፖርቱን መሰረዝ", "Void this report")}
        width="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoidOpen(false)} disabled={voiding}>
              {tr("ተወው", "Cancel")}
            </Button>
            <Button variant="danger" onClick={doVoid} loading={voiding} disabled={voidReasonText.trim().length < 3}>
              {tr("ሪፖርቱን ሰርዝ", "Void report")}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-[color:var(--ink-2)]">
            {tr(
              `ሪፖርት ${report.reportNo ?? ""} እንደ "የተሰረዘ" ይመዘገባል። የሪፖርት ቁጥሩ ይቆያል፣ በህትመትም "VOID" ምልክት ይኖረዋል። ይህ ሊመለስ አይችልም፤ እርምጃው በኦዲት ሎግ ይመዘገባል።`,
              `Report ${report.reportNo ?? ""} will be marked as void. Its number is kept and printouts show a VOID mark. This cannot be undone and is recorded in the audit log.`,
            )}
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[color:var(--mut)]">
              {tr("የመሰረዝ ምክንያት", "Reason for voiding")} <span className="text-[color:var(--rep)]">*</span>
            </span>
            <textarea
              value={voidReasonText}
              onChange={(e) => setVoidReasonText(e.target.value)}
              rows={3}
              maxLength={300}
              autoFocus
              className="w-full resize-none rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] p-2 text-sm text-[color:var(--ink)] focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)]"
              placeholder={tr("ለምሳሌ፡ በስህተት የተፈጠረ ሪፖርት", "e.g. Created by mistake / wrong vehicle")}
            />
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={doDiscard}
        title={tr("ረቂቁን ማጥፋት?", "Discard this draft?")}
        message={tr("ይህ ረቂቅ እና የጨመሩት እቃዎች ሁሉ ይሰረዛሉ። ይህ ሊመለስ አይችልም።", "This draft and every part you added will be deleted. This cannot be undone.")}
        confirmLabel={tr("ሰርዝ", "Discard")}
        danger
      />

      <Modal
        open={finalizeOpen}
        onClose={() => {
          if (!finalizing) setFinalizeOpen(false);
        }}
        title={tr("ሪፖርቱን ማጠናቀቅ", "Finalize report")}
        width="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinalizeOpen(false)} disabled={finalizing}>
              {tr("ተወው", "Cancel")}
            </Button>
            {missing.length > 0 ? (
              <Button variant="primary" onClick={fixDetails}>
                {tr("መረጃውን ሙላ", "Fix details")}
              </Button>
            ) : (
              <Button variant="primary" onClick={doFinalize} loading={finalizing}>
                {tr("አጠናቅ", "Finalize")}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {missing.length > 0 && (
            <div className="rounded-[var(--r)] border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] p-3 text-[color:var(--rep)]">
              <p className="font-semibold">{tr("እነዚህ አስፈላጊ መስኮች ይጎድላሉ፦", "These required details are missing:")}</p>
              <ul className="mt-1 list-disc pl-5">
                {missing.map((k) => (
                  <li key={k}>{fieldLabel[k] ?? k}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[var(--r)] bg-[color:var(--rep-2)] p-2">
              <div className="text-[11px] font-medium uppercase text-[color:var(--rep)]">{tr("መተኪያ", "Replace")}</div>
              <div className="text-xl font-semibold text-[color:var(--rep)]">{replaces.length}</div>
            </div>
            <div className="rounded-[var(--r)] bg-[color:var(--fix-2)] p-2">
              <div className="text-[11px] font-medium uppercase text-[color:var(--fix-ink)]">{tr("ጥገና", "Repair")}</div>
              <div className="text-xl font-semibold text-[color:var(--fix-ink)]">{repairs.length}</div>
            </div>
            <div className="rounded-[var(--r)] bg-[color:var(--warn-2)] p-2">
              <div className="text-[11px] font-medium uppercase text-[color:var(--warn)]">{tr("ቅሪት", "Salvage")}</div>
              <div className="text-xl font-semibold text-[color:var(--warn)]">{salvageCount}</div>
            </div>
          </div>
          <p className="text-[color:var(--ink-2)]">
            <span className="font-mono font-medium">{header.plateNo || "—"}</span>
            {" · "}
            {[header.vehicleType, header.model, header.manufactureYear].filter(Boolean).join(" ") || "—"}
          </p>
          <p className="text-xs text-[color:var(--mut)]">
            {tr(
              "ከማጠናቀቅ በኋላ ሪፖርቱ ይቆለፋል እና የሪፖርት ቁጥር ያገኛል። ሲያስፈልግ እንደገና መክፈት ይችላሉ።",
              "After finalizing, the report is locked and gets its report number. You can reopen it later if needed.",
            )}
          </p>
        </div>
      </Modal>
      </div>
    </div>
  );
}

function ItemList({
  title,
  tone,
  items,
  selection,
  readonly,
  messages,
  locale,
  onSelect,
  onRemove,
  onToggleRecovery,
  onEditDetails,
  dragId,
  dragOverId,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onNudge,
}: {
  title: string;
  tone: "rep" | "fix";
  items: ReportItem[];
  selection: Set<string>;
  readonly: boolean;
  messages: Messages;
  locale: string;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onRemove: (id: string) => void;
  onToggleRecovery?: (id: string, v: boolean) => void;
  onEditDetails?: (it: ReportItem) => void;
  dragId: string | null;
  dragOverId: string | null;
  onDragStart: (id: string) => void;
  onDragOver: (id: string | null) => void;
  onDrop: (id: string) => void;
  onDragEnd: () => void;
  onNudge?: (id: string, delta: -1 | 1) => void;
}) {
  const isRep = tone === "rep";

  const conditionLabel: Record<string, string> = {
    new: messages.form.conditionNew,
    used: messages.form.conditionUsed,
  };
  const originLabel: Record<string, string> = {
    genuine: messages.form.originGenuine,
    local: messages.form.originLocal,
  };

  return (
    <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-sm)]">
      <div
        className={
          "flex items-center gap-2 px-4 py-3 " +
          (isRep
            ? "bg-[color:var(--rep-2)] border-b border-[color:var(--rep-line)]"
            : "bg-[color:var(--fix-2)] border-b border-[color:var(--fix-line)]")
        }
      >
        <span
          className={
            "flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-bold text-white " +
            (isRep ? "bg-[color:var(--rep)]" : "bg-[color:var(--fix)]")
          }
        >
          {items.length}
        </span>
        <h3 className="font-semibold">{title}</h3>
        {!readonly && items.length > 1 && (
          <span className="ml-auto text-xs text-[color:var(--mut)]">
            {locale === "am" ? "ለማስተካከል ይጎትቱ · Shift+ጠቅ ያድርጉ" : "Drag to reorder · Shift+click"}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-[color:var(--mut)]">
          {locale === "am" ? "እስካሁን ምንም የለም።" : "Nothing here yet."}
        </div>
      ) : (
        <ul>
          {items.map((it, i) => {
            const selected = selection.has(it.id);
            const isDragging = dragId === it.id;
            const isOver = dragOverId === it.id && dragId !== it.id;
            const cond = (it.condition ?? null) as "new" | "used" | null;
            const orig = (it.origin ?? null) as "genuine" | "local" | null;
            const hasBadge = cond || orig;

            return (
              <li
                key={it.id}
                draggable={!readonly}
                onDragStart={(e) => {
                  onDragStart(it.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  onDragOver(it.id);
                }}
                onDragLeave={() => onDragOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  onDrop(it.id);
                }}
                onDragEnd={onDragEnd}
                className={
                  "group relative flex items-center gap-3 border-b border-[color:var(--line)] px-3 py-2.5 last:border-b-0 transition-colors " +
                  (selected ? "bg-[color:var(--acc-2)]" : "hover:bg-[color:var(--bg)]/60") +
                  (isDragging ? " opacity-40" : "") +
                  (isOver ? " ring-2 ring-inset ring-[color:var(--acc-ink)]" : "")
                }
              >
                {!readonly && (
                  <span className="cursor-grab text-[color:var(--line-2)] opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:hidden">
                    <GripVertical className="h-4 w-4" />
                  </span>
                )}

                {!readonly && (
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => {}}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(it.id, e);
                    }}
                    className="h-4 w-4 rounded border-[color:var(--line-2)]"
                  />
                )}

                <span className="w-6 text-right text-xs font-medium tabular-nums text-[color:var(--mut)]">
                  {i + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 break-words text-sm font-semibold">
                    <span>{it.names.am || it.names.en}</span>
                    {it.names.en && it.names.am && (
                      <span className="text-xs text-[color:var(--mut)]">/ {it.names.en}</span>
                    )}
                  </div>
                  {it.remark && (
                    <div
                      onClick={!readonly ? () => onEditDetails?.(it) : undefined}
                      className={
                        "mt-0.5 truncate text-[11px] text-[color:var(--mut)] italic " +
                        (!readonly ? "cursor-pointer hover:text-[color:var(--ink-2)]" : "")
                      }
                      title={!readonly ? (locale === "am" ? "መግለጫውን ለመቀየር ጠቅ ያድርጉ" : "Click to modify remark") : it.remark}
                    >
                      {it.remark}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {isRep && hasBadge && (
                      <button
                        type="button"
                        disabled={readonly}
                        onClick={() => onEditDetails?.(it)}
                        className={
                          "inline-flex items-center gap-1 rounded-[var(--r-sm)] border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide transition-all " +
                          (cond === "new"
                            ? "border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                            : "border-[color:var(--warn-line)] bg-[color:var(--warn-2)] text-[color:var(--warn)]") +
                          (readonly ? "" : " hover:brightness-95 hover:shadow-[var(--shadow-xs)]")
                        }
                        title={readonly ? "" : locale === "am" ? "ሁኔታ/ምንጭ ለመቀየር ጠቅ ያድርጉ" : "Click to change condition/origin"}
                      >
                        {cond && conditionLabel[cond]}
                        {cond && orig && <span className="opacity-50">/</span>}
                        {orig && <span className="opacity-80">{originLabel[orig]}</span>}
                      </button>
                    )}

                    {!readonly && (
                      <button
                        type="button"
                        onClick={() => onEditDetails?.(it)}
                        className="inline-flex items-center gap-1 rounded-[var(--r-sm)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--acc-ink)] hover:border-[color:var(--acc-line)] hover:bg-[color:var(--acc-2)] transition-colors"
                        title={
                          it.remark
                            ? locale === "am"
                              ? "መግለጫ እና ዝርዝር ቀይር"
                              : "Modify remark & details"
                            : locale === "am"
                              ? "መግለጫ ጨምር"
                              : "Add / modify remark"
                        }
                      >
                        {it.remark ? (
                          <Pencil className="h-3 w-3" />
                        ) : (
                          <MessageSquarePlus className="h-3 w-3" />
                        )}
                        <span>
                          {it.remark
                            ? isRep
                              ? locale === "am"
                                ? "መግለጫ / ዝርዝር ቀይር"
                                : "Modify remark / details"
                              : locale === "am"
                                ? "መግለጫ ቀይር"
                                : "Modify remark"
                            : isRep
                              ? locale === "am"
                                ? "+ መግለጫ / ዝርዝር"
                                : "Add remark / edit"
                              : locale === "am"
                                ? "+ መግለጫ ጨምር"
                                : "Add remark"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {isRep && onToggleRecovery && !readonly && (
                  <label
                    className={
                      "flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide " +
                      (it.isRecovery
                        ? "border-[color:var(--warn)] bg-[color:var(--warn-2)] text-[color:var(--warn)]"
                        : "border-[color:var(--line-2)] text-[color:var(--mut)] hover:border-[color:var(--warn)]")
                    }
                    title={locale === "am" ? "ለኩባንያ ሪከቨሪ ይመለሳል" : "Returned to company (recovery)"}
                  >
                    <input
                      type="checkbox"
                      checked={it.isRecovery}
                      onChange={(e) => onToggleRecovery(it.id, e.target.checked)}
                      className="sr-only"
                    />
                    R
                  </label>
                )}

                {!readonly && onNudge && items.length > 1 && (
                  <span className="hidden flex-none flex-col [@media(hover:none)]:flex">
                    <button
                      type="button"
                      aria-label={locale === "am" ? "ወደ ላይ" : "Move up"}
                      disabled={i === 0}
                      onClick={() => onNudge(it.id, -1)}
                      className="rounded p-1 text-[color:var(--mut)] hover:bg-[color:var(--bg)] disabled:opacity-30"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={locale === "am" ? "ወደ ታች" : "Move down"}
                      disabled={i === items.length - 1}
                      onClick={() => onNudge(it.id, 1)}
                      className="rounded p-1 text-[color:var(--mut)] hover:bg-[color:var(--bg)] disabled:opacity-30"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}

                {!readonly && (
                  <button
                    onClick={() => onRemove(it.id)}
                    title={locale === "am" ? "አስወግድ" : "Remove"}
                    className="rounded-md p-1.5 text-[color:var(--mut)] opacity-0 transition-opacity hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)] group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 max-md:p-2.5"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Replace (New | Used) + Repair – one click each, no dialog. */
function AddButtons({
  tr,
  messages,
  onReplace,
  onRepair,
}: {
  tr: (am: string, en: string) => string;
  messages: Messages;
  onReplace: (c: ItemCondition) => void;
  onRepair: () => void;
}) {
  const seg =
    "px-2 py-1 text-xs font-medium text-[color:var(--rep)] hover:bg-[color:var(--rep-2)] max-md:px-3 max-md:py-2";
  return (
    <div className="flex flex-none flex-wrap items-center justify-end gap-1.5">
      <div className="inline-flex overflow-hidden rounded-[var(--r)] border border-[color:var(--rep-line)]">
        <button type="button" className={seg} onClick={() => onReplace("new")}>
          + {tr("መተኪያ", "Replace")} · {messages.form.conditionNew}
        </button>
        <button type="button" className={seg + " border-l border-[color:var(--rep-line)]"} onClick={() => onReplace("used")}>
          {messages.form.conditionUsed}
        </button>
      </div>
      <Button
        variant="secondary"
        size="xs"
        className="!border-[color:var(--fix-ink)] !text-[color:var(--fix-ink)]"
        onClick={onRepair}
      >
        + {tr("ጥገና", "Repair")}
      </Button>
    </div>
  );
}

function Steps({ steps }: { steps: { label: string; done: boolean; current: boolean }[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
      {steps.map((st, i) => (
        <li key={i} className="flex items-center gap-2">
          <span
            className={
              "flex h-6 w-6 items-center justify-center rounded-[var(--r)] text-xs font-bold tabular-nums " +
              (st.done
                ? "bg-[color:var(--success)] text-white"
                : st.current
                  ? "bg-[color:var(--acc)] text-white"
                  : "bg-[color:var(--bg)] text-[color:var(--mut)] ring-1 ring-[color:var(--line-2)]")
            }
          >
            {st.done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
          </span>
          <span className={st.current ? "font-semibold" : "text-[color:var(--mut)]"}>{st.label}</span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-[color:var(--line-2)] sm:w-10" />}
        </li>
      ))}
    </ol>
  );
}
