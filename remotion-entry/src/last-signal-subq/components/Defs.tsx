import React from "react";

export const Defs: React.FC = () => {
  return (
    <defs>
      <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#010205" />
        <stop offset="52%" stopColor="#071018" />
        <stop offset="82%" stopColor="#102327" />
        <stop offset="100%" stopColor="#24342f" />
      </linearGradient>
      <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#d9e6d7" stopOpacity="0.95" />
        <stop offset="30%" stopColor="#a9c4b6" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#a9c4b6" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="groundGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#131a18" />
        <stop offset="45%" stopColor="#080c0c" />
        <stop offset="100%" stopColor="#020303" />
      </linearGradient>
      <linearGradient id="wetGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#243331" stopOpacity="0.55" />
        <stop offset="50%" stopColor="#0b1515" stopOpacity="0.25" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="fogGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#b8cbc2" stopOpacity="0" />
        <stop offset="35%" stopColor="#b8cbc2" stopOpacity="0.24" />
        <stop offset="65%" stopColor="#8ca79e" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#8ca79e" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="storeGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1c2420" />
        <stop offset="100%" stopColor="#0a0e0c" />
      </linearGradient>
      <linearGradient id="windowGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#d5e6b0" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#7c9c65" stopOpacity="0.5" />
      </linearGradient>
      <linearGradient id="canopyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3a403c" />
        <stop offset="100%" stopColor="#111513" />
      </linearGradient>
      <radialGradient id="lampGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#f5ffd9" stopOpacity="0.95" />
        <stop offset="25%" stopColor="#d9f4bb" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#c7efad" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="redGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ff5a46" stopOpacity="0.9" />
        <stop offset="45%" stopColor="#ff2a1c" stopOpacity="0.25" />
        <stop offset="100%" stopColor="#ff2a1c" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="phoneGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#d8f5ff" stopOpacity="0.82" />
        <stop offset="40%" stopColor="#68bfe0" stopOpacity="0.25" />
        <stop offset="100%" stopColor="#68bfe0" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="vignetteGrad" cx="50%" cy="50%" r="70%">
        <stop offset="45%" stopColor="#000000" stopOpacity="0" />
        <stop offset="80%" stopColor="#000000" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.9" />
      </radialGradient>
      <linearGradient id="monitorGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9eb9a5" />
        <stop offset="45%" stopColor="#5f806d" />
        <stop offset="100%" stopColor="#26362f" />
      </linearGradient>
      <filter id="glowSoft" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="12" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="glowTight" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="blur4" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      <filter id="blur12" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="12" />
      </filter>
      <filter id="blur24" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="24" />
      </filter>
      <filter id="filmGrain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="17" result="noise" />
        <feColorMatrix in="noise" type="saturate" values="0" result="mono" />
        <feComponentTransfer in="mono">
          <feFuncA type="linear" slope="0.15" />
        </feComponentTransfer>
      </filter>
      <pattern id="scanlines" width="4" height="4" patternUnits="userSpaceOnUse">
        <rect width="4" height="4" fill="#000000" opacity="0.13" />
        <rect width="4" height="1" fill="#d7ffe8" opacity="0.07" />
      </pattern>
      <pattern id="asphaltDots" width="26" height="18" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="#52605b" opacity="0.16" />
        <circle cx="17" cy="11" r="0.8" fill="#8b9b92" opacity="0.11" />
        <circle cx="24" cy="2" r="0.6" fill="#000000" opacity="0.4" />
      </pattern>
      <linearGradient id="blackFade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#000000" stopOpacity="0" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.85" />
      </linearGradient>
    </defs>
  );
};
