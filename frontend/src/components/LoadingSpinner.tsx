import { Loader2 } from "lucide-react";

export default function LoadingSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
