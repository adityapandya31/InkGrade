import { CheckCircle2, Clock, FileUp, PencilLine, Sparkles } from "lucide-react";
import type { ComponentType } from "react";

// The one deliberate signature motif of this app: every pipeline state,
// wherever it's shown, is a colored dot + icon + label. Same shape on
// the Dashboard's exam cards, the Processing page's steps, and every
// status column in a table -- so the "where is this in the pipeline"
// question always looks and reads the same way.
const CONFIG: Record<string, { dot: string; text: string; bg: string; icon: ComponentType<{ className?: string }> }> = {
  draft: { dot: "bg-slate-400", text: "text-slate-600", bg: "bg-slate-100", icon: PencilLine },
  active: { dot: "bg-sky-500", text: "text-sky-700", bg: "bg-sky-50", icon: Sparkles },
  closed: { dot: "bg-slate-400", text: "text-slate-600", bg: "bg-slate-100", icon: CheckCircle2 },
  uploaded: { dot: "bg-slate-400", text: "text-slate-700", bg: "bg-slate-100", icon: FileUp },
  processing: { dot: "bg-sky-500", text: "text-sky-700", bg: "bg-sky-50", icon: Sparkles },
  graded: { dot: "bg-indigo-500", text: "text-indigo-700", bg: "bg-indigo-50", icon: Sparkles },
  reviewed: { dot: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50", icon: CheckCircle2 },
  approved: { dot: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50", icon: CheckCircle2 },
  overridden: { dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50", icon: PencilLine },
};
const FALLBACK = { dot: "bg-slate-400", text: "text-slate-600", bg: "bg-slate-100", icon: Clock };

export default function StatusBadge({ value }: { value: string }) {
  const c = CONFIG[value] ?? FALLBACK;
  const Icon = c.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${c.bg} ${c.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      <Icon className="h-3 w-3" />
      {value}
    </span>
  );
}
