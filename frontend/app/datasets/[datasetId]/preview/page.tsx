export default function DatasetPreviewPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset Preview</h1>
          <p className="page-subtitle">Quickly sample content before downloading full outputs.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Type: TXT
          </button>
          <button className="btn btn-primary" type="button">
            Download
          </button>
        </div>
      </section>

      <div className="card p-4">
        <h2 className="section-title">TXT Preview</h2>
        <pre className="mt-3 max-h-96 overflow-auto rounded-lg border p-3 font-mono text-sm">
{`Line 1: import React from "react";
Line 2: export default function Example() {
Line 3:   return <main>Hello</main>;
Line 4: }`}
        </pre>
        <button type="button" className="btn btn-soft mt-3">
          Download File
        </button>
      </div>
    </div>
  );
}
