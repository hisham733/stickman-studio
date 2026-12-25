import React from "react";

export const Defs: React.FC = () => (
  <defs>
    {/* Sky families */}
    <linearGradient id="liSkyWarm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#11162c" />
      <stop offset="22%" stopColor="#2a2547" />
      <stop offset="44%" stopColor="#5b3347" />
      <stop offset="64%" stopColor="#a8544a" />
      <stop offset="80%" stopColor="#e28a52" />
      <stop offset="92%" stopColor="#f3b56f" />
      <stop offset="100%" stopColor="#f6cc8d" />
    </linearGradient>
    <linearGradient id="liSkyDusk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#080c1f" />
      <stop offset="28%" stopColor="#171a3a" />
      <stop offset="52%" stopColor="#372847" />
      <stop offset="72%" stopColor="#6a3a4a" />
      <stop offset="88%" stopColor="#a85a4e" />
      <stop offset="100%" stopColor="#cf8159" />
    </linearGradient>
    <linearGradient id="liSkyNight" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#040714" />
      <stop offset="35%" stopColor="#0a1230" />
      <stop offset="62%" stopColor="#15204a" />
      <stop offset="82%" stopColor="#2a2d56" />
      <stop offset="100%" stopColor="#4b3c5f" />
    </linearGradient>
    <linearGradient id="liSkyEmber" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#0c0a18" />
      <stop offset="34%" stopColor="#21132a" />
      <stop offset="62%" stopColor="#482236" />
      <stop offset="83%" stopColor="#8e4039" />
      <stop offset="100%" stopColor="#d07245" />
    </linearGradient>

    <radialGradient id="liSunHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#fff1c9" stopOpacity="0.95" />
      <stop offset="16%" stopColor="#ffd18a" stopOpacity="0.62" />
      <stop offset="42%" stopColor="#f39a5a" stopOpacity="0.25" />
      <stop offset="100%" stopColor="#f39a5a" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="liSunDisc" cx="42%" cy="38%" r="68%">
      <stop offset="0%" stopColor="#fffbe9" />
      <stop offset="55%" stopColor="#ffe2a4" />
      <stop offset="100%" stopColor="#f6b36b" />
    </radialGradient>
    <radialGradient id="liMoonGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#dbe8ff" stopOpacity="0.7" />
      <stop offset="35%" stopColor="#9fb6e8" stopOpacity="0.24" />
      <stop offset="100%" stopColor="#9fb6e8" stopOpacity="0" />
    </radialGradient>

    {/* Dune + sand families */}
    <linearGradient id="liDuneFar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#a45d4b" />
      <stop offset="100%" stopColor="#673a3c" />
    </linearGradient>
    <linearGradient id="liDuneMid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#7e443c" />
      <stop offset="100%" stopColor="#47282f" />
    </linearGradient>
    <linearGradient id="liDuneNear" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#5a3032" />
      <stop offset="55%" stopColor="#372023" />
      <stop offset="100%" stopColor="#1d131a" />
    </linearGradient>
    <linearGradient id="liGround" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#5d3230" />
      <stop offset="16%" stopColor="#412326" />
      <stop offset="48%" stopColor="#29171b" />
      <stop offset="100%" stopColor="#100b12" />
    </linearGradient>
    <linearGradient id="liGroundCool" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#33314f" />
      <stop offset="18%" stopColor="#25233d" />
      <stop offset="52%" stopColor="#17162a" />
      <stop offset="100%" stopColor="#090914" />
    </linearGradient>
    <linearGradient id="liMesaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#6d3b45" />
      <stop offset="100%" stopColor="#3b2638" />
    </linearGradient>
    <linearGradient id="liHaze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffd49a" stopOpacity="0" />
      <stop offset="50%" stopColor="#ffc07a" stopOpacity="0.34" />
      <stop offset="100%" stopColor="#ffc07a" stopOpacity="0" />
    </linearGradient>

    {/* Underground rock families */}
    <linearGradient id="liEarth" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#2c1a17" />
      <stop offset="30%" stopColor="#1f1211" />
      <stop offset="72%" stopColor="#120b0c" />
      <stop offset="100%" stopColor="#070506" />
    </linearGradient>
    <linearGradient id="liCaveBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#1a100d" />
      <stop offset="35%" stopColor="#2c1a11" />
      <stop offset="70%" stopColor="#3a2111" />
      <stop offset="100%" stopColor="#1b0f0c" />
    </linearGradient>
    <linearGradient id="liShaftWall" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#080607" />
      <stop offset="18%" stopColor="#2a1914" />
      <stop offset="52%" stopColor="#3b2419" />
      <stop offset="84%" stopColor="#241510" />
      <stop offset="100%" stopColor="#080607" />
    </linearGradient>
    <linearGradient id="liCavernGlow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffb63d" stopOpacity="0.12" />
      <stop offset="48%" stopColor="#ffb63d" stopOpacity="0.42" />
      <stop offset="100%" stopColor="#ffe5a2" stopOpacity="0.72" />
    </linearGradient>

    {/* Gold + light families */}
    <radialGradient id="liGoldGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#fff3c2" stopOpacity="0.96" />
      <stop offset="14%" stopColor="#ffd370" stopOpacity="0.78" />
      <stop offset="38%" stopColor="#ffae33" stopOpacity="0.38" />
      <stop offset="68%" stopColor="#e07c17" stopOpacity="0.14" />
      <stop offset="100%" stopColor="#e07c17" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="liGoldCore" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#fffbe8" />
      <stop offset="40%" stopColor="#ffe08a" />
      <stop offset="78%" stopColor="#ffb53d" />
      <stop offset="100%" stopColor="#e28218" />
    </radialGradient>
    <linearGradient id="liGoldMetal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#fff6c8" />
      <stop offset="24%" stopColor="#ffd45f" />
      <stop offset="55%" stopColor="#f2a326" />
      <stop offset="82%" stopColor="#b96512" />
      <stop offset="100%" stopColor="#6f3608" />
    </linearGradient>
    <linearGradient id="liGoldMetalSoft" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffe69a" />
      <stop offset="34%" stopColor="#ffc247" />
      <stop offset="68%" stopColor="#d98619" />
      <stop offset="100%" stopColor="#7d420b" />
    </linearGradient>
    <radialGradient id="liGoldWash" cx="50%" cy="100%" r="80%">
      <stop offset="0%" stopColor="#ffd87c" stopOpacity="0.82" />
      <stop offset="38%" stopColor="#ffb13e" stopOpacity="0.4" />
      <stop offset="74%" stopColor="#e17c19" stopOpacity="0.12" />
      <stop offset="100%" stopColor="#e17c19" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="liWarmWash" cx="18%" cy="62%" r="82%">
      <stop offset="0%" stopColor="#ffc866" stopOpacity="0.58" />
      <stop offset="42%" stopColor="#f29132" stopOpacity="0.22" />
      <stop offset="100%" stopColor="#f29132" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="liCoolWash" cx="82%" cy="45%" r="72%">
      <stop offset="0%" stopColor="#39549c" stopOpacity="0.3" />
      <stop offset="56%" stopColor="#1d2a58" stopOpacity="0.12" />
      <stop offset="100%" stopColor="#1d2a58" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="liFaceGold" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffe3a0" stopOpacity="0.92" />
      <stop offset="55%" stopColor="#ffc247" stopOpacity="0.48" />
      <stop offset="100%" stopColor="#ff9d1f" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="liFadeBottom" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#000000" stopOpacity="0" />
      <stop offset="62%" stopColor="#000000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.82" />
    </linearGradient>
    <linearGradient id="liFadeTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#000000" stopOpacity="0.66" />
      <stop offset="30%" stopColor="#000000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="liWindStreak" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#ffd6a4" stopOpacity="0" />
      <stop offset="50%" stopColor="#ffd6a4" stopOpacity="0.5" />
      <stop offset="100%" stopColor="#ffd6a4" stopOpacity="0" />
    </linearGradient>

    {/* Head + vignette */}
    <radialGradient id="liHeadShade" cx="34%" cy="28%" r="82%">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="58%" stopColor="#f8f3e8" />
      <stop offset="100%" stopColor="#d9d0c1" />
    </radialGradient>
    <radialGradient id="liHeadCool" cx="34%" cy="28%" r="82%">
      <stop offset="0%" stopColor="#fbfdff" />
      <stop offset="58%" stopColor="#e4ebf7" />
      <stop offset="100%" stopColor="#bcc8dd" />
    </radialGradient>
    <radialGradient id="liVignette" cx="50%" cy="46%" r="76%">
      <stop offset="46%" stopColor="#000000" stopOpacity="0" />
      <stop offset="78%" stopColor="#000000" stopOpacity="0.28" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.78" />
    </radialGradient>


    <linearGradient id="liParchment" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#f6dfb2" />
      <stop offset="42%" stopColor="#e4c188" />
      <stop offset="78%" stopColor="#c5965a" />
      <stop offset="100%" stopColor="#a47441" />
    </linearGradient>
    <linearGradient id="liHoleWall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#050405" />
      <stop offset="45%" stopColor="#120a09" />
      <stop offset="86%" stopColor="#22120d" />
      <stop offset="100%" stopColor="#2a1610" stopOpacity="0.55" />
    </linearGradient>
    <linearGradient id="liBottomFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#120908" stopOpacity="0" />
      <stop offset="58%" stopColor="#120908" stopOpacity="0.6" />
      <stop offset="100%" stopColor="#0d0707" stopOpacity="0.96" />
    </linearGradient>
    <radialGradient id="liHoleRim" cx="50%" cy="20%" r="80%">
      <stop offset="0%" stopColor="#5b3a2b" />
      <stop offset="55%" stopColor="#2b1813" />
      <stop offset="100%" stopColor="#080506" />
    </radialGradient>
    <linearGradient id="liHaze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#e2a46f" stopOpacity="0" />
      <stop offset="45%" stopColor="#e2a46f" stopOpacity="0.55" />
      <stop offset="100%" stopColor="#d69361" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="liPickSteel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#d6dde6" />
      <stop offset="35%" stopColor="#8d97a5" />
      <stop offset="70%" stopColor="#5a6470" />
      <stop offset="100%" stopColor="#343c47" />
    </linearGradient>
    <radialGradient id="liFaceGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffd36a" stopOpacity="0.85" />
      <stop offset="55%" stopColor="#ffb23c" stopOpacity="0.35" />
      <stop offset="100%" stopColor="#ff9a1f" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="liRockG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#9a836e" />
      <stop offset="42%" stopColor="#6c5849" />
      <stop offset="100%" stopColor="#3a2c25" />
    </linearGradient>
    <linearGradient id="liShaftDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#24140f" />
      <stop offset="30%" stopColor="#100a08" />
      <stop offset="100%" stopColor="#0a0706" />
    </linearGradient>
    <linearGradient id="liDirtL" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#7a4a35" />
      <stop offset="100%" stopColor="#3b211c" />
    </linearGradient>

    {/* Filters */}
    <filter id="liBlur2" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2" />
    </filter>
    <filter id="liBlur4" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="4" />
    </filter>
    <filter id="liBlur8" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="8" />
    </filter>
    <filter id="liBlur12" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="12" />
    </filter>
    <filter id="liBlur24" x="-70%" y="-70%" width="240%" height="240%">
      <feGaussianBlur stdDeviation="24" />
    </filter>
    <filter id="liBlur48" x="-90%" y="-90%" width="280%" height="280%">
      <feGaussianBlur stdDeviation="48" />
    </filter>
    <filter id="liGlowGold" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="10" result="blur" />
      <feColorMatrix
        in="blur"
        type="matrix"
        values="1 0 0 0 0.35  0 0.8 0 0 0.15  0 0 0.3 0 0  0 0 0 0.95 0"
        result="warm"
      />
      <feMerge>
        <feMergeNode in="warm" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="liGlowSoft" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="liGlowTiny" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="2.2" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
);
