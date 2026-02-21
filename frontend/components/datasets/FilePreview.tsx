export default function FilePreview() {
  return (
    <div className="card card-lift p-4">
      <h3 className="text-lg font-semibold">File Preview</h3>
      <pre
        className="mt-3 max-h-96 overflow-auto rounded-lg border p-3 font-mono text-sm"
        style={{ background: "rgba(8,13,28,0.56)", borderColor: "rgba(56,189,248,0.35)" }}
      >
{`{
  "repo": "acme/next-data-lab",
  "path": "src/app/page.tsx",
  "content": "export default function Page() { ... }"
}`}
      </pre>
    </div>
  );
}
