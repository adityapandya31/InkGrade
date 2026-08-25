import type { ReactNode } from "react";
import AuthIllustration from "./AuthIllustration";

/**
 * Split-screen shell for Login/Register. This is the one place in the
 * app that gets a bold visual treatment -- a single "hero" moment
 * rather than scattering imagery across every screen, which would
 * fight the readability that the working pages (tables, forms) need.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Illustrated panel -- hidden below lg so mobile just gets the form */}
      <div className="relative hidden w-1/2 items-center justify-center overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-indigo-950 lg:flex">
        {/* Atmospheric glow, static -- adds depth without drawing the eye away from the form */}
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl" />
        <div className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative flex max-w-md flex-col items-center px-10 text-center">
          <div className="h-72 w-72">
            <AuthIllustration />
          </div>
          <h2 className="mt-4 text-2xl font-semibold leading-snug tracking-tight text-white">
            From handwriting to grades — reviewed by you.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-indigo-100">
            OCR reads every answer, AI proposes a grade with reasoning, and nothing reaches a
            transcript until a TA approves it.
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex w-full items-center justify-center px-4 py-12 lg:w-1/2">
        <div className="animate-page w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
