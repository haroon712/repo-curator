type RepoStatus =
  | "QUEUED"
  | "PENDING"
  | "CLONING"
  | "EXTRACTING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELED";

type Repo = {
  repoUrl: string;
  datasetId: string;
  status: RepoStatus | string;
  files: number;
  format: string;
  createdAt: string;
};

function statusColor(status: string) {
  if (status === "PENDING") return "#71717a";
  if (status === "QUEUED") return "#71717a";
  if (status === "CLONING") return "#58a6ff";
  if (status === "EXTRACTING") return "#d29922";
  if (status === "COMPLETED") return "#2ea043";
  if (status === "CANCELED") return "#f97316";
  return "#f85149";
}

export default function RepoTable({ repos }: { repos: Repo[] }) {
  return (
    <div className="card card-lift table-shell overflow-x-auto">
      <div className="border-b px-5 py-4 text-sm muted">
        Snapshot of the latest repositories processed by your active or recent jobs.
      </div>
      {repos.length === 0 ? (
        <div className="px-5 py-8 text-sm muted">No repository activity yet. Launch a scrape job to populate this view.</div>
      ) : null}
      {repos.length > 0 ? (
        <table className="min-w-full table-fixed text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-5 py-4 font-medium">Repository</th>
              <th className="px-5 py-4 font-medium">Dataset ID</th>
              <th className="px-5 py-4 font-medium">Status</th>
              <th className="px-5 py-4 font-medium">Files</th>
              <th className="px-5 py-4 font-medium">Format</th>
              <th className="px-5 py-4 font-medium">Created At</th>
              <th className="px-5 py-4 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {repos.map((repo) => (
              <tr key={repo.datasetId} className="border-b last:border-b-0">
                <td className="px-5 py-4 break-words">
                  <div className="font-medium">{repo.repoUrl.replace("https://github.com/", "")}</div>
                  <div className="mt-1 text-xs muted">{repo.repoUrl}</div>
                </td>
                <td className="px-5 py-4 font-mono text-xs break-all">{repo.datasetId}</td>
                <td className="px-5 py-4">
                  <span
                    className="status-pill inline-block"
                    style={{ color: statusColor(repo.status), borderColor: statusColor(repo.status) }}
                  >
                    {repo.status}
                  </span>
                </td>
                <td className="px-5 py-4">{repo.files}</td>
                <td className="px-5 py-4">{repo.format}</td>
                <td className="px-5 py-4 whitespace-nowrap">{repo.createdAt}</td>
                <td className="px-5 py-4">
                  <a
                    href={repo.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary !px-3 !py-2 text-xs"
                  >
                    View Repo
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
