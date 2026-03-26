import {
  ArrowRightIcon,
  ClockIcon,
  ExternalLinkIcon,
  LoadingIcon,
  RepoIcon
} from "@/components/ui/icons";

export type RepositoryPreviewItem = {
  id: number;
  full_name: string;
  html_url: string;
  description?: string | null;
  stars: number;
  language: string | null;
  topics?: string[];
  pushed_at?: string;
  archived?: boolean;
  fork?: boolean;
};

type RepositoryPreviewCardProps = {
  item: RepositoryPreviewItem;
  onClone: (repoFullName: string) => void;
  clonePending?: boolean;
};

function formatRelativeDate(value?: string) {
  if (!value) return "Recently updated";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently updated";

  const hours = Math.round((Date.now() - date.getTime()) / (1000 * 60 * 60));
  if (hours < 24) return `${Math.max(hours, 1)}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.round(months / 12);
  return `${years}y ago`;
}

function formatStarCount(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export default function RepositoryPreviewCard({
  item,
  onClone,
  clonePending = false
}: RepositoryPreviewCardProps) {
  const topics = (item.topics ?? []).slice(0, 3);

  return (
    <article className="card card-lift overflow-hidden p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-2xl border"
              style={{
                background: "linear-gradient(135deg, var(--accent-soft), rgba(37, 99, 235, 0.08))",
                borderColor: "var(--border-strong)"
              }}
            >
              <RepoIcon className="h-5 w-5 text-[var(--accent)]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold tracking-tight">{item.full_name}</p>
              <p className="mt-1 text-sm muted">
                {item.description?.trim() || "No description provided for this repository preview."}
              </p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {item.archived ? (
            <span
              className="status-pill border"
              style={{
                color: "var(--warning)",
                borderColor: "color-mix(in srgb, var(--warning) 45%, transparent)"
              }}
            >
              Archived
            </span>
          ) : null}
          {item.fork ? <span className="status-pill border">Fork</span> : null}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
        <span className="status-pill border">{item.language || "Mixed"}</span>
        <span className="status-pill border">Stars {formatStarCount(item.stars)}</span>
        <span className="status-pill border">
          <ClockIcon className="h-3.5 w-3.5" />
          {formatRelativeDate(item.pushed_at)}
        </span>
      </div>

      {topics.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {topics.map((topic) => (
            <span
              key={topic}
              className="rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                background: "color-mix(in srgb, var(--card-elevated) 74%, transparent)"
              }}
            >
              {topic}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href={item.html_url}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary"
        >
          <ExternalLinkIcon className="h-4 w-4" />
          View Repo
        </a>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onClone(item.full_name)}
          disabled={clonePending}
        >
          {clonePending ? <LoadingIcon className="h-4 w-4 animate-spin" /> : <ArrowRightIcon className="h-4 w-4" />}
          {clonePending ? "Starting..." : "Clone Repo"}
        </button>
      </div>
    </article>
  );
}
