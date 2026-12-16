import React, { useId } from 'react';

interface ZureaLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export const ZureaLogo: React.FC<ZureaLogoProps> = ({
  size = 28,
  showWordmark = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `zureaBg-${uid}`;
  const ribbonId = `zureaRibbon-${uid}`;
  const accentId = `zureaAccent-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 rounded-[22%]"
        aria-label="Zurea Logo"
      >
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#26221F" />
            <stop offset="100%" stopColor="#141210" />
          </linearGradient>
          <linearGradient id={ribbonId} x1="12" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="55%" stopColor="#D97A2B" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id={accentId} x1="16" y1="48" x2="48" y2="16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="15" fill={`url(#${bgId})`} />
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="13.5"
          stroke="rgba(245, 158, 11, 0.28)"
          strokeWidth="1.5"
        />
        {/* Upper connected bar + diagonal */}
        <path
          d="M16 19H46L21 45H48"
          stroke={`url(#${ribbonId})`}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Connected Knowledge Nodes */}
        <circle cx="16" cy="19" r="3.6" fill={`url(#${accentId})`} />
        <circle cx="46" cy="19" r="3.6" fill="#FDE68A" />
        <circle cx="21" cy="45" r="3.6" fill="#FDE68A" />
        <circle cx="48" cy="45" r="3.6" fill={`url(#${accentId})`} />
      </svg>
      {showWordmark && (
        <span className="font-bold tracking-tight text-[var(--text-primary)] leading-none">
          Zurea
        </span>
      )}
    </span>
  );
};
