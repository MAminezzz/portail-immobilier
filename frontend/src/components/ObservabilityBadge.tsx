import React, { useState } from "react";
import { ChevronDown, ChevronUp, Database, Search } from "lucide-react";
import { ObservabilityInfo } from "../types";

export const ObservabilityBadge: React.FC<{
  data?: ObservabilityInfo | null;
  label?: string;
  onDarkHero?: boolean;
}> = ({
  data,
  label,
  onDarkHero = false,
}) => {
  const [open, setOpen] = useState(false);
  if (!data) return null;

  const isES = data.engine.toLowerCase().includes("elasticsearch");
  const isMixed = data.engine.toLowerCase().includes("outbox") || data.engine.includes("<->") || data.engine.includes("->");

  const badgeColors = onDarkHero
    ? isES && !isMixed
      ? "bg-amber-500/20 text-amber-200 border-amber-400/50 backdrop-blur-md"
      : "bg-sky-500/20 text-sky-200 border-sky-400/50 backdrop-blur-md"
    : isES && !isMixed
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40"
      : "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40";

  return (
    <div className="inline-flex flex-col items-start gap-1 max-w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border transition ${badgeColors} hover:opacity-90`}
        title="Cliquer pour inspecter la requête exécutée"
      >
        {isES && !isMixed ? <Search className="w-3.5 h-3.5" /> : <Database className="w-3.5 h-3.5" />}
        <span>{label ? `${label} · ` : ""}{data.engine}</span>
        <span className="font-mono font-semibold">{data.duration_ms} ms</span>
        {data.es_took_ms !== undefined && (
          <span className="opacity-75 font-mono">(ES took: {data.es_took_ms} ms)</span>
        )}
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-700 bg-navy-900 text-slate-100 p-3 text-xs font-mono overflow-x-auto shadow-lg">
          <div className="text-gold-400 font-semibold mb-1">Requête exécutée ({data.engine}) :</div>
          <pre className="whitespace-pre-wrap break-all leading-relaxed">
            {data.query_dsl ? JSON.stringify(data.query_dsl, null, 2) : data.query}
          </pre>
        </div>
      )}
    </div>
  );
};
