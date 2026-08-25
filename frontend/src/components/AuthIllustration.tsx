/**
 * A hand-built SVG, not a stock photo -- deliberately, so the login
 * screen ships as part of the code (no external asset to break, no
 * licensing question) and is actually specific to what InkGrade does:
 * a stack of handwritten answer papers, one with a grader's pen ticks
 * and an "approved" stamp, mid-transformation from raw handwriting
 * into a reviewed grade.
 */
export default function AuthIllustration() {
  return (
    <svg viewBox="0 0 400 480" className="h-full w-full" aria-hidden="true">
      {/* Back papers in the stack -- implies "more than one to grade" */}
      <rect
        x="90" y="120" width="180" height="240" rx="14"
        transform="rotate(-9 180 240)"
        fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5"
      />
      <rect
        x="100" y="112" width="180" height="240" rx="14"
        transform="rotate(6 190 232)"
        fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5"
      />

      {/* Front paper -- the one being graded right now */}
      <g transform="rotate(-2 190 225)">
        <rect x="95" y="100" width="190" height="250" rx="16" fill="#F8FAFC" stroke="white" />
        {/* Handwriting -- wavy strokes, not straight lines, to read as written rather than typed */}
        <path d="M120 145 q15 -5 30 0 t30 0 t22 2" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M120 170 q20 -4 40 0 t34 0" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M120 195 q18 -4 36 0 t30 -1 t18 2" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M120 220 q22 -5 44 0" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M120 245 q16 -4 32 0 t28 0" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M120 270 q20 -4 40 0 t30 0" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />

        {/* A grader's pen ticks in the margin */}
        <path d="M246 150 l6 7 l12 -13" stroke="#10B981" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M246 222 l6 7 l12 -13" stroke="#10B981" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* "Approved" stamp, upright regardless of the paper's tilt */}
      <circle cx="279" cy="110" r="27" fill="#10B981" stroke="#F8FAFC" strokeWidth="4" />
      <path d="M267 111 l8 8 l17 -19" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />

      {/* Ambient sparkle accents -- the AI touch, kept small and quiet */}
      <path d="M70 82 L72 88 L78 90 L72 92 L70 98 L68 92 L62 90 L68 88 Z" fill="white" opacity="0.55" />
      <path d="M330 300 L331 303 L334 304 L331 305 L330 308 L329 305 L326 304 L329 303 Z" fill="white" opacity="0.45" />
      <circle cx="58" cy="335" r="4" fill="white" opacity="0.35" />
      <circle cx="342" cy="158" r="3" fill="white" opacity="0.45" />
      <circle cx="308" cy="382" r="5" fill="white" opacity="0.3" />
    </svg>
  );
}
