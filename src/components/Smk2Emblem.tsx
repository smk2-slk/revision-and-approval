import React from 'react';

interface Smk2EmblemProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
};

/**
 * Geometric institutional emblem inspired by Indonesian electrical-safety governance
 * (navy shield, golden border perimeter, centered lightning safety glyph).
 */
export const Smk2Emblem: React.FC<Smk2EmblemProps> = ({ size = 'md', className = '' }) => {
  return (
    <div
      className={`${SIZE_MAP[size]} shrink-0 flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <path
          d="M20 2.5L35 7.5V19.2C35 28.1 28.7 34.8 20 37.5C11.3 34.8 5 28.1 5 19.2V7.5L20 2.5Z"
          fill="#0B1F3A"
          stroke="#E5A812"
          strokeWidth="2"
        />
        <path
          d="M20 6.5L31.2 10.2V18.8C31.2 25.6 26.4 30.8 20 33.1C13.6 30.8 8.8 25.6 8.8 18.8V10.2L20 6.5Z"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
        />
        <path
          d="M21.8 11.2L13.5 21.5H19.4L18.2 29.2L26.5 18.8H20.6L21.8 11.2Z"
          fill="#E5A812"
        />
      </svg>
    </div>
  );
};
