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
    <div className="card card-lift table-shell overflow-hidden">
      <div>
        <table className="w-full table-fixed text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-3 font-medium">Repo URL</th>
              <th className="px-4 py-3 font-medium">Dataset ID</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Files</th>
              <th className="px-4 py-3 font-medium">Format</th>
              <th className="px-4 py-3 font-medium">Created At</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {repos.map((repo) => (
              <tr key={repo.datasetId} className="border-b last:border-b-0">
                <td className="px-4 py-3 break-words">{repo.repoUrl}</td>
                <td className="px-4 py-3 break-all">{repo.datasetId}</td>
                <td className="px-4 py-3">
                  <span
                    className="status-pill inline-block"
                    style={{ color: statusColor(repo.status), borderColor: statusColor(repo.status) }}
                  >
                    {repo.status}
                  </span>
                </td>
                <td className="px-4 py-3">{repo.files}</td>
                <td className="px-4 py-3">{repo.format}</td>
                <td className="px-4 py-3 whitespace-nowrap">{repo.createdAt}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={{ background: "rgba(46,160,67,0.1)", borderColor: "rgba(46,160,67,0.35)", color: "#3fb950" }}
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
