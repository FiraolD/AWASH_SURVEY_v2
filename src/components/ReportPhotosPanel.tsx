"use client";

import { useRef, useState } from "react";
import { Camera, ImageIcon, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";

export type ReportPhotoMeta = {
  id: string;
  category: string;
  caption: string | null;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
};

const CATEGORIES = [
  { value: "damage", am: "ጉዳት", en: "Damage" },
  { value: "front", am: "ፊት", en: "Front" },
  { value: "rear", am: "ኋላ", en: "Rear" },
  { value: "vin", am: "ሻንሲ/ሰሌዳ", en: "VIN / Plate" },
  { value: "salvage", am: "ቅሪት", en: "Salvage" },
  { value: "other", am: "ሌላ", en: "Other" },
] as const;

async function compressImageToBase64(file: File): Promise<{ dataBase64: string; fileName: string }> {
  const fallbackRead = () =>
    new Promise<{ dataBase64: string; fileName: string }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({ dataBase64: String(reader.result ?? ""), fileName: file.name });
      reader.onerror = () => reject(new Error("Could not read selected image"));
      reader.readAsDataURL(file);
    });

  if (file.size <= 220 * 1024 || typeof document === "undefined") {
    return fallbackRead();
  }

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        void fallbackRead().then(resolve);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
      resolve({ dataBase64: dataUrl, fileName: `${baseName}.jpg` });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      void fallbackRead().then(resolve);
    };
    img.src = url;
  });
}

export function ReportPhotosPanel({
  reportId,
  initialPhotos,
  readonly,
  locale,
}: {
  reportId: string;
  initialPhotos: ReportPhotoMeta[];
  readonly: boolean;
  locale: string;
}) {
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const [photos, setPhotos] = useState<ReportPhotoMeta[]>(initialPhotos);
  const [category, setCategory] = useState<string>("damage");
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<ReportPhotoMeta | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      const { dataBase64, fileName } = await compressImageToBase64(file);
      const res = await fetch(`/api/reports/${reportId}/photos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          caption: caption.trim() || null,
          fileName,
          dataBase64,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }
      setPhotos((prev) => [...prev, json.photo]);
      setCaption("");
      toast.success(tr("ፎቶው ተጭኗል", "Photo attached to report"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload photo");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (photoId: string) => {
    setDeletingId(photoId);
    try {
      const res = await fetch(`/api/reports/${reportId}/photos/${photoId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Delete failed");
      }
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      if (previewPhoto?.id === photoId) setPreviewPhoto(null);
      toast.success(tr("ፎቶው ተሰርዟል", "Photo removed"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove photo");
    } finally {
      setDeletingId(null);
    }
  };

  const categoryLabel = (val: string) => {
    const match = CATEGORIES.find((c) => c.value === val);
    return match ? tr(match.am, match.en) : val;
  };

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-[color:var(--acc-ink)]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--mut)]">
            {tr("የተሽከርካሪና የጉዳት ፎቶዎች", "Vehicle & Damage Photos")} ({photos.length}/12)
          </h3>
        </div>
      </div>

      {!readonly && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--r)] border border-dashed border-[color:var(--line-2)] bg-[color:var(--surface-subtle)] p-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label={tr("የፎቶ ምድብ", "Photo category")}
            className="h-8 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-2 text-xs font-medium text-[color:var(--ink)] outline-none focus:border-[color:var(--acc)]"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {tr(c.am, c.en)}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={120}
            placeholder={tr("መግለጫ (አማራጭ)...", "Optional caption...")}
            className="h-8 min-w-[140px] flex-1 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-2.5 text-xs text-[color:var(--ink)] outline-none focus:border-[color:var(--acc)]"
          />

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="secondary"
            size="xs"
            loading={uploading}
            disabled={photos.length >= 12}
            icon={<Upload className="h-3 w-3" />}
            onClick={() => inputRef.current?.click()}
          >
            {tr("ፎቶ ጫን", "Attach photo")}
          </Button>
        </div>
      )}

      {photos.length === 0 ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-[color:var(--mut)]">
          <ImageIcon className="h-4 w-4 shrink-0 opacity-60" />
          <span>
            {tr(
              "እስካሁን ምንም ፎቶ አልተያያዘም (JPEG / PNG / WebP)።",
              "No inspection photos attached yet (JPEG, PNG, or WebP).",
            )}
          </span>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((p) => (
            <div
              key={p.id}
              className="group relative overflow-hidden rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--bg)]"
            >
              <button
                type="button"
                onClick={() => setPreviewPhoto(p)}
                className="block w-full focus:outline-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/reports/${reportId}/photos/${p.id}`}
                  alt={p.caption || p.fileName}
                  loading="lazy"
                  className="h-24 w-full object-cover transition-transform group-hover:scale-[1.03]"
                />
              </button>
              <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                <div className="min-w-0">
                  <span className="inline-block rounded bg-[color:var(--acc-2)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--acc-ink)]">
                    {categoryLabel(p.category)}
                  </span>
                  {p.caption && (
                    <p className="mt-0.5 truncate text-[10px] text-[color:var(--mut)]">
                      {p.caption}
                    </p>
                  )}
                </div>
                {!readonly && (
                  <button
                    type="button"
                    disabled={deletingId === p.id}
                    onClick={() => handleDelete(p.id)}
                    aria-label={tr("ፎቶ አጥፋ", "Remove photo")}
                    className="rounded p-1 text-[color:var(--mut)] hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={previewPhoto !== null}
        onClose={() => setPreviewPhoto(null)}
        title={
          previewPhoto
            ? `${categoryLabel(previewPhoto.category)}${
                previewPhoto.caption ? ` · ${previewPhoto.caption}` : ""
              }`
            : ""
        }
        width="max-w-2xl"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setPreviewPhoto(null)}>
            <X className="mr-1 h-3.5 w-3.5" />
            {tr("ዝጋ", "Close")}
          </Button>
        }
      >
        {previewPhoto && (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/reports/${reportId}/photos/${previewPhoto.id}`}
              alt={previewPhoto.caption || previewPhoto.fileName}
              className="max-h-[65vh] w-full rounded-[var(--r)] object-contain bg-[color:var(--surface-subtle)]"
            />
            <div className="flex items-center justify-between text-xs text-[color:var(--mut)]">
              <span className="truncate font-mono">{previewPhoto.fileName}</span>
              <span className="font-mono tabular-nums">
                {Math.round(previewPhoto.sizeBytes / 1024)} KB
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
