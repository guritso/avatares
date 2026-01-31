export function Logo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer square frame */}
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
      />

      {/* Letter A shape */}
      {/* Top bar */}
      <rect x="8" y="8" width="4" height="4" fill="currentColor" />
      <rect x="14" y="8" width="4" height="4" fill="currentColor" />
      <rect x="20" y="8" width="4" height="4" fill="currentColor" />

      {/* Middle crossbar */}
      <rect x="8" y="14" width="4" height="4" fill="currentColor" />
      <rect x="14" y="14" width="4" height="4" fill="currentColor" />
      <rect x="20" y="14" width="4" height="4" fill="currentColor" />

      {/* Bottom legs - open in middle */}
      <rect x="8" y="20" width="4" height="4" fill="currentColor" />
      <rect x="20" y="20" width="4" height="4" fill="currentColor" />
    </svg>
  );
}

export function LogoMark({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Background */}
      <rect width="64" height="64" fill="currentColor" opacity="0.05" />

      {/* Main frame */}
      <rect
        x="8"
        y="8"
        width="48"
        height="48"
        stroke="currentColor"
        strokeWidth="3"
        fill="none"
      />

      {/* Avatar face - pixel art style */}
      {/* Eyes */}
      <rect x="16" y="20" width="8" height="8" fill="currentColor" />
      <rect x="40" y="20" width="8" height="8" fill="currentColor" />

      {/* Nose */}
      <rect
        x="28"
        y="32"
        width="8"
        height="4"
        fill="currentColor"
        opacity="0.8"
      />

      {/* Mouth */}
      <rect x="20" y="44" width="24" height="4" fill="currentColor" />

      {/* Accent corner */}
      <rect x="48" y="48" width="8" height="8" fill="currentColor" />
    </svg>
  );
}
