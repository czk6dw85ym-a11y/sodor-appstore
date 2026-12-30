/**
 * Bespoke vintage railway crest SVG title lockup for Sodor Express 2009.
 * Styled with bright NWR blue, cream enamel trim, scarlet banner, and brass rivets.
 */
export function TitleLockup() {
  return (
    <svg
      viewBox="0 0 640 200"
      className="w-[min(560px,88vw)] h-auto select-none drop-shadow-[0_10px_22px_rgba(9,28,58,0.48)]"
      role="img"
      aria-label="Sodor Express 2009"
    >
      <defs>
        <linearGradient id="seBlue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#258ff5" />
          <stop offset="55%" stopColor="#1266cc" />
          <stop offset="100%" stopColor="#0b4692" />
        </linearGradient>
        <linearGradient id="seRed" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ec3f3b" />
          <stop offset="100%" stopColor="#b91d1a" />
        </linearGradient>
        <linearGradient id="seGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff0a6" />
          <stop offset="50%" stopColor="#f7c83b" />
          <stop offset="100%" stopColor="#c78b18" />
        </linearGradient>
      </defs>

      {/* Rear classic steam puffs framing top corners */}
      <g fill="#ffffff" opacity="0.9">
        <circle cx="96" cy="54" r="24" />
        <circle cx="128" cy="40" r="30" />
        <circle cx="164" cy="50" r="20" />
        <circle cx="544" cy="54" r="24" />
        <circle cx="512" cy="40" r="30" />
        <circle cx="476" cy="50" r="20" />
      </g>

      {/* Outer brass-rimmed locomotive crest arch */}
      <path
        d="M68,128 C68,52 162,24 320,24 C478,24 572,52 572,128 L556,144 L84,144 Z"
        fill="url(#seBlue)"
        stroke="url(#seGold)"
        strokeWidth="8"
      />
      <path
        d="M84,126 C84,64 170,38 320,38 C470,38 556,64 556,126"
        fill="none"
        stroke="#fef7dc"
        strokeWidth="3"
        opacity="0.85"
      />

      {/* Brass corner rivets */}
      <circle cx="102" cy="116" r="4.5" fill="url(#seGold)" />
      <circle cx="538" cy="116" r="4.5" fill="url(#seGold)" />
      <circle cx="320" cy="36" r="4.5" fill="url(#seGold)" />

      {/* Top curved heritage emblem text */}
      <text
        x="320"
        y="68"
        textAnchor="middle"
        fill="#fff5cf"
        fontSize="20"
        fontWeight="700"
        letterSpacing="5"
        style={{ fontFamily: "'Fredoka', sans-serif" }}
      >
        ISLAND OF SODOR
      </text>

      {/* Main bold playful 2009 title */}
      <text
        x="320"
        y="124"
        textAnchor="middle"
        fill="#ffffff"
        stroke="#0a2d61"
        strokeWidth="12"
        paintOrder="stroke fill"
        fontSize="68"
        fontWeight="700"
        letterSpacing="1.5"
        style={{ fontFamily: "'Fredoka', sans-serif" }}
      >
        SODOR EXPRESS
      </text>

      {/* Bottom scarlet ribbon banner */}
      <path
        d="M178,136 L462,136 L478,158 L462,180 L178,180 L162,158 Z"
        fill="url(#seRed)"
        stroke="url(#seGold)"
        strokeWidth="4.5"
      />
      <path
        d="M188,144 L452,144 M188,172 L452,172"
        stroke="#fde7a4"
        strokeWidth="1.5"
        opacity="0.7"
      />

      {/* Number 1 gold star emblem left & right */}
      <circle cx="196" cy="158" r="7" fill="url(#seGold)" />
      <circle cx="444" cy="158" r="7" fill="url(#seGold)" />

      <text
        x="320"
        y="165"
        textAnchor="middle"
        fill="#fff7dc"
        fontSize="22"
        fontWeight="700"
        letterSpacing="3"
        style={{ fontFamily: "'Fredoka', sans-serif" }}
      >
        NO. 1 · 2009 EDITION
      </text>
    </svg>
  );
}
