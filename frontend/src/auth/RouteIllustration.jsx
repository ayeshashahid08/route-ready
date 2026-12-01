import { useId } from "react";

/*
  Login illustration: a white shuttle van on a glowing teal route across a
  dark isometric city map, ending at a glowing destination pin.
  Pure SVG, so it stays crisp at any size. Colours come from the brand palette.
*/

const TEAL = "#2E9FB0";
const ICE = "#A9E3E8";
const WHITE = "#F1F5F6";

// Isometric helper for the van: a point at length l, width w, height z
// measured from the van's rear-left corner on the ground.
const iso = (l, w, z) => [0.866 * l + 0.866 * w, -0.5 * l + 0.5 * w - z];
const pts = (...p) => p.map(([l, w, z]) => iso(l, w, z).join(",")).join(" ");

// A raised city block: diamond top with two visible sides.
function Slab({ x, y, size, h, top, left, right }) {
  const a = size * 0.866;
  const b = size * 0.5;
  return (
    <g>
      <polygon points={`${x - a},${y} ${x},${y + b} ${x},${y + b + h} ${x - a},${y + h}`} fill={left} />
      <polygon points={`${x},${y + b} ${x + a},${y} ${x + a},${y + h} ${x},${y + b + h}`} fill={right} />
      <polygon points={`${x},${y - b} ${x + a},${y} ${x},${y + b} ${x - a},${y}`} fill={top} stroke="rgba(169,227,232,0.07)" />
    </g>
  );
}

const ROUTE = "M-40 598C60 552 160 502 270 442C380 382 468 414 520 357C556 318 556 300 640 296";
const PIN = { x: 640, y: 296 };

export default function RouteIllustration({ className = "" }) {
  const id = useId().replace(/:/g, "");
  const g = (name) => `${name}-${id}`;
  const url = (name) => `url(#${g(name)})`;

  const gridA = Array.from({ length: 14 }, (_, i) => -420 + i * 96);
  const gridB = Array.from({ length: 14 }, (_, i) => 40 + i * 96);

  return (
    <svg className={className} viewBox="0 0 900 600" role="img" aria-label="A shuttle van following a glowing route to its destination">
      <defs>
        <filter id={g("glow")} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={g("bigglow")} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <radialGradient id={g("fadeR")} cx="0.3" cy="0.85" r="0.85">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id={g("mask")}>
          <rect width="900" height="600" fill={url("fadeR")} />
        </mask>
        <linearGradient id={g("side")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F4F7F8" />
          <stop offset="1" stopColor="#C9D3D8" />
        </linearGradient>
        <linearGradient id={g("rear")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CBD5DA" />
          <stop offset="1" stopColor="#A3B0B7" />
        </linearGradient>
        <linearGradient id={g("roof")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E3E9EC" />
        </linearGradient>
        <linearGradient id={g("glass")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2E414D" />
          <stop offset="0.55" stopColor="#18232B" />
          <stop offset="1" stopColor="#0F171D" />
        </linearGradient>
        <linearGradient id={g("pin")} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={ICE} />
          <stop offset="1" stopColor={TEAL} />
        </linearGradient>
        <linearGradient id={g("route")} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={TEAL} />
          <stop offset="1" stopColor={ICE} />
        </linearGradient>
      </defs>

      {/* City map: road grid and raised blocks, fading into the background */}
      <g mask={url("mask")}>
        <g stroke="#2A3B46" strokeWidth="1.2">
          {gridA.map((x) => (
            <line key={`a${x}`} x1={x} y1="600" x2={x + 1039} y2="0" />
          ))}
          {gridB.map((x) => (
            <line key={`b${x}`} x1={x - 1039} y1="0" x2={x} y2="600" />
          ))}
        </g>
        <Slab x={150} y={410} size={70} h={12} top="#1E343E" left="#14232A" right="#182A32" />
        <Slab x={360} y={330} size={84} h={16} top="#213943" left="#15252C" right="#1A2D35" />
        <Slab x={520} y={470} size={96} h={14} top="#1E343E" left="#14232A" right="#182A32" />
        <Slab x={720} y={360} size={70} h={10} top="#1C303A" left="#132128" right="#172830" />
        <Slab x={300} y={545} size={80} h={10} top="#1C303A" left="#132128" right="#172830" />
        <Slab x={560} y={210} size={56} h={10} top="#1B2D36" left="#121F25" right="#16252D" />
        <Slab x={60} y={540} size={60} h={8} top="#1B2D36" left="#121F25" right="#16252D" />
      </g>

      {/* The road, then the glowing route on top of it */}
      <path d={ROUTE} fill="none" stroke="#0D141A" strokeWidth="30" strokeLinecap="round" opacity="0.85" />
      <path d={ROUTE} fill="none" stroke={TEAL} strokeWidth="30" strokeLinecap="round" filter={url("bigglow")} opacity="0.7" />
      <path d={ROUTE} fill="none" stroke={TEAL} strokeWidth="16" strokeLinecap="round" filter={url("glow")} />
      <path d={ROUTE} fill="none" stroke={url("route")} strokeWidth="10" strokeLinecap="round" />
      <path d={ROUTE} fill="none" stroke="#E6FAFB" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />

      {/* Glowing route markers, lying flat on the map */}
      {[
        [70, 546],
        [462, 397],
        [536, 336],
      ].map(([cx, cy]) => (
        <g key={cx}>
          <ellipse cx={cx} cy={cy} rx="20" ry="11" fill={TEAL} filter={url("glow")} />
          <ellipse cx={cx} cy={cy} rx="12" ry="6.5" fill={ICE} />
          <ellipse cx={cx} cy={cy - 1} rx="6" ry="3" fill="#FFFFFF" />
        </g>
      ))}

      {/* Destination: glowing rings and a pin */}
      <ellipse cx={PIN.x} cy={PIN.y} rx="56" ry="20" fill="none" stroke={TEAL} strokeWidth="1.5" opacity="0.45" />
      <ellipse cx={PIN.x} cy={PIN.y} rx="38" ry="13" fill="none" stroke={ICE} strokeWidth="2" opacity="0.8" />
      <ellipse cx={PIN.x} cy={PIN.y} rx="30" ry="10" fill={TEAL} filter={url("bigglow")} />
      <ellipse cx={PIN.x} cy={PIN.y} rx="16" ry="5.5" fill="#E6FAFB" />
      <g transform={`translate(${PIN.x} ${PIN.y - 4})`}>
        <path d="M0-102c-19 0-34 15-34 34 0 26 34 64 34 64s34-38 34-64c0-19-15-34-34-34z" fill={TEAL} filter={url("bigglow")} opacity="0.6" />
        <path d="M0-102c-19 0-34 15-34 34 0 26 34 64 34 64s34-38 34-64c0-19-15-34-34-34z" fill={url("pin")} />
        <path d="M-22-82c6-8 14-12 22-12" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="0" cy="-68" r="12" fill="#111820" />
      </g>

      {/* Shuttle van, scaled up and placed on the route */}
      <g transform="translate(150 482) scale(1.12)">
        <ellipse cx="128" cy="-28" rx="150" ry="40" fill="#000" opacity="0.55" filter={url("bigglow")} />

        {/* Rear */}
        <g transform="matrix(0.866 0.5 0 1 0 -104)">
          <rect width="66" height="104" rx="10" fill={url("rear")} />
          <rect x="7" y="11" width="52" height="40" rx="7" fill={url("glass")} />
          <path d="M14 46L40 20" stroke="#fff" strokeOpacity="0.12" strokeWidth="5" />
          <rect x="4" y="60" width="9" height="16" rx="2.5" fill="#55666F" />
          <rect x="53" y="60" width="9" height="16" rx="2.5" fill="#55666F" />
          <rect x="22" y="70" width="22" height="8" rx="1.5" fill={WHITE} />
          <rect y="86" width="66" height="14" rx="4" fill="#45565F" />
        </g>

        {/* Right side, with the raked front */}
        <g transform={`matrix(0.866 -0.5 0 1 ${iso(0, 66, 104)[0]} ${iso(0, 66, 104)[1]})`}>
          <path d="M0 10Q0 0 10 0H146L200 50Q210 54 210 62V96Q210 104 202 104H0Z" fill={url("side")} />
          <path d="M12 18Q12 12 18 12H149L182 44H12Z" fill={url("glass")} />
          <rect x="54" y="12" width="4" height="32" fill="#D5DDE1" />
          <rect x="98" y="12" width="4" height="32" fill="#D5DDE1" />
          <rect x="138" y="12" width="4" height="32" fill="#D5DDE1" />
          <path d="M20 40L46 14M66 40L90 14M110 40L130 14" stroke="#fff" strokeOpacity="0.09" strokeWidth="6" />
          <rect y="52" width="210" height="2.5" fill="#B9C5CB" />
          <path d="M98 50V86" stroke="#B9C5CB" strokeWidth="1.5" />
          <rect x="86" y="62" width="9" height="2.5" rx="1" fill="#8A989F" />
          <rect x="196" y="62" width="11" height="8" rx="2" fill={ICE} />
          <rect x="196" y="62" width="11" height="8" rx="2" fill={ICE} filter={url("glow")} opacity="0.8" />
          <rect y="82" width="210" height="16" rx="5" fill="#55666F" />
          <circle cx="40" cy="96" r="20" fill="#0B1115" />
          <circle cx="40" cy="96" r="12" fill="#3B4A52" />
          <circle cx="40" cy="96" r="7" fill="#9AAAB2" />
          <circle cx="172" cy="96" r="20" fill="#0B1115" />
          <circle cx="172" cy="96" r="12" fill="#3B4A52" />
          <circle cx="172" cy="96" r="7" fill="#9AAAB2" />
        </g>

        {/* Roof with rails */}
        <g transform="matrix(0.866 -0.5 0.866 0.5 0 -104)">
          <rect width="146" height="66" rx="12" fill={url("roof")} />
          <rect x="16" y="12" width="108" height="42" rx="8" fill="#E8EDF0" />
          <rect x="20" y="8" width="100" height="3" rx="1.5" fill="#C9D3D8" />
          <rect x="20" y="55" width="100" height="3" rx="1.5" fill="#C9D3D8" />
        </g>

        {/* Windscreen and nose */}
        <polygon points={pts([146, 0, 104], [146, 66, 104], [200, 66, 54], [200, 0, 54])} fill={url("glass")} />
        <polyline points={pts([146, 0, 104], [146, 66, 104])} fill="none" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
        <polygon points={pts([200, 0, 54], [200, 66, 54], [210, 66, 44], [210, 0, 44])} fill="#C2CDD2" />
      </g>
    </svg>
  );
}
