const steps = [
  "Repository Validated",
  "Cloning",
  "File Filtering",
  "Data Extraction",
  "TXT Conversion",
  "Finalization"
];

export default function JobSteps({ currentStep }: { currentStep: number }) {
  return (
    <div className="card card-lift p-6">
      <h3 className="text-lg font-semibold">Pipeline Steps</h3>
      <ul className="mt-4 space-y-3 text-sm">
        {steps.map((step, index) => {
          const done = index < currentStep;
          const active = index === currentStep;
          return (
            <li
              key={step}
              className="flex items-center gap-3 rounded-lg border p-3"
              style={{
                background: active ? "rgba(88,166,255,0.1)" : "transparent",
                borderColor: active ? "rgba(88,166,255,0.35)" : "var(--border)"
              }}
            >
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: done || active ? "#2ea043" : "#71717a" }} />
              <span className={done ? "text-success" : ""}>{step}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
