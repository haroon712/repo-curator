"use client";

import { useEffect, useMemo, useState } from "react";

type FileItem = {
  id: number;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  is_selected: boolean;
  content_truncated: boolean;
  updated_at: string;
};

type FilePreview = {
  id: number;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  is_selected: boolean;
  content: string | null;
  content_truncated: boolean;
  content_sha256: string | null;
  updated_at: string;
};

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

type Props = {
  datasetId: number;
  repoFullName: string;
  initialFiles: FileItem[];
  initialTotalCount: number;
  initialSelectedCount: number;
};

export default function DatasetExplorerClient({
  datasetId,
  repoFullName,
  initialFiles,
  initialTotalCount,
  initialSelectedCount
}: Props) {
  const [files, setFiles] = useState<FileItem[]>(initialFiles);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [selectedCount, setSelectedCount] = useState(initialSelectedCount);
  const [search, setSearch] = useState("");
  const [selectedFileId, setSelectedFileId] = useState<number | null>(initialFiles[0]?.id ?? null);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleFiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return files;
    return files.filter((item) => item.file_path.toLowerCase().includes(query));
  }, [files, search]);

  useEffect(() => {
    if (selectedFileId && files.some((item) => item.id === selectedFileId)) return;
    setSelectedFileId(files[0]?.id ?? null);
  }, [files, selectedFileId]);

  async function refreshFiles() {
    const response = await fetch(`/api/datasets/${datasetId}/files?limit=2000`, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error ?? "Failed to refresh files.");
    }
    setFiles((payload.items ?? []) as FileItem[]);
    setTotalCount(Number(payload.total_count ?? 0));
    setSelectedCount(Number(payload.selected_count ?? 0));
  }

  useEffect(() => {
    if (!selectedFileId) {
      setPreview(null);
      return;
    }

    let canceled = false;
    setPreviewLoading(true);
    void fetch(`/api/datasets/${datasetId}/files?file_id=${selectedFileId}`, { cache: "no-store" })
      .then((response) => response.json().then((payload) => ({ ok: response.ok, payload })))
      .then(({ ok, payload }) => {
        if (canceled) return;
        if (!ok) {
          setPreview(null);
          return;
        }
        setPreview((payload.item ?? null) as FilePreview | null);
      })
      .catch(() => {
        if (canceled) return;
        setPreview(null);
      })
      .finally(() => {
        if (canceled) return;
        setPreviewLoading(false);
      });

    return () => {
      canceled = true;
    };
  }, [datasetId, selectedFileId]);

  async function patchSelection(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/files`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to update file selection.");
      }
      await refreshFiles();
    } catch (patchError) {
      setError(patchError instanceof Error ? patchError.message : "Failed to update file selection.");
    } finally {
      setSaving(false);
    }
  }

  const selectedFile = files.find((item) => item.id === selectedFileId) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card card-lift p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Available Files</h3>
          <span className="status-pill border">Selected: {selectedCount} / {totalCount}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            className="input-shell w-full max-w-sm text-sm"
            placeholder="Search files..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button
            type="button"
            className="btn btn-soft"
            disabled={saving || visibleFiles.length === 0}
            onClick={() =>
              void patchSelection({
                action: "set_selected",
                selected: true,
                file_ids: visibleFiles.map((item) => item.id)
              })
            }
          >
            Keep Visible
          </button>
          <button
            type="button"
            className="btn btn-soft"
            disabled={saving || visibleFiles.length === 0}
            onClick={() =>
              void patchSelection({
                action: "set_selected",
                selected: false,
                file_ids: visibleFiles.map((item) => item.id)
              })
            }
          >
            Discard Visible
          </button>
          <button
            type="button"
            className="btn btn-soft"
            disabled={saving}
            onClick={() => void patchSelection({ action: "set_all", selected: true })}
          >
            Keep All
          </button>
          <button
            type="button"
            className="btn btn-soft"
            disabled={saving}
            onClick={() => void patchSelection({ action: "set_all", selected: false })}
          >
            Discard All
          </button>
        </div>

        {error ? <p className="mt-2 text-sm" style={{ color: "#f87171" }}>{error}</p> : null}
        {totalCount > files.length ? (
          <p className="mt-2 text-xs muted">
            Showing first {files.length} files of {totalCount}. Narrow your filters if needed.
          </p>
        ) : null}

        <div className="mt-3 max-h-[34rem] space-y-2 overflow-auto text-sm">
          {files.length === 0 ? <p className="muted">No persisted files available yet.</p> : null}
          {visibleFiles.map((item) => {
            const active = selectedFileId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedFileId(item.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left ${active ? "border-slate-200 bg-white/10" : "border-transparent"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="break-all">{item.file_path}</p>
                  <input
                    type="checkbox"
                    checked={item.is_selected}
                    onChange={(event) => {
                      event.stopPropagation();
                      void patchSelection({
                        action: "set_selected",
                        selected: event.target.checked,
                        file_ids: [item.id]
                      });
                    }}
                    onClick={(event) => event.stopPropagation()}
                  />
                </div>
                <p className="muted">
                  {formatBytes(item.byte_size)}
                  {item.content_truncated ? " (truncated)" : ""}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card card-lift p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Preview</h3>
          <a className="btn btn-primary" href={`/api/datasets/${datasetId}/export`}>
            Export Selected
          </a>
        </div>
        <p className="mt-1 text-sm muted">{repoFullName}</p>
        {selectedFile ? (
          <>
            <p className="mt-3 text-sm break-all">{selectedFile.file_path}</p>
            <p className="text-xs muted">
              {formatBytes(selectedFile.byte_size)} - {selectedFile.is_selected ? "included" : "discarded"}
            </p>
            <pre
              className="mt-3 max-h-96 overflow-auto rounded-lg border p-3 font-mono text-sm"
              style={{ background: "rgba(8,13,28,0.56)", borderColor: "rgba(56,189,248,0.35)" }}
            >
              {previewLoading
                ? "Loading preview..."
                : preview?.content ?? "[Binary or oversized file. Content not stored.]"}
            </pre>
          </>
        ) : (
          <p className="mt-3 text-sm muted">No file selected.</p>
        )}
      </div>
    </div>
  );
}
