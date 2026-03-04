export default function SettingsPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Configure API access, storage rules, and extraction defaults.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Reset
          </button>
          <button className="btn btn-primary" type="button">
            Save Changes
          </button>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <h2 className="section-title">General</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm">
              GitHub Token
              <input className="input-shell" placeholder="ghp_xxxxx" />
            </label>
            <label className="grid gap-2 text-sm">
              API Base URL
              <input className="input-shell" placeholder="http://localhost:8000" />
            </label>
            <label className="grid gap-2 text-sm">
              Output Directory
              <input className="input-shell" placeholder="./dataset" />
            </label>
            <label className="grid gap-2 text-sm">
              Max File Size (KB)
              <input className="input-shell" placeholder="200" />
            </label>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="section-title">Workspace</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-lg border p-3">
              <p className="muted">Plan</p>
              <p className="font-semibold">Pro</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="muted">Team</p>
              <p className="font-semibold">1 member</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="muted">Storage</p>
              <p className="font-semibold">47.2 GB / 100 GB</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
