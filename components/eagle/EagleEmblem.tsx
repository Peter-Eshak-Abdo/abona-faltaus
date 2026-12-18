// The eagle of the home page emblem, drawn in gold: cream head, gold beak, feathers edged in the emblem's navy, a Coptic
// cross on the breast. Three pictures (two wings, the body), so that CSS moves each on its own layer (globals.css).
const EDGE = "#12303f";

/** A feather from the origin along +x. */
const feather = (length: number, width: number) =>
  `M0 0C${length * 0.28} ${-width} ${length * 0.78} ${-width * 1.05} ${length} ${-width * 0.1}C${length * 0.86} ${width * 0.75} ${length * 0.34} ${width * 1.05} 0 0Z`;

/** Rows of a right wing from its shoulder, longest feathers first: each lies over the one before. */
const ROWS = [
  { count: 9, from: -50, to: 68, long: 152, short: 84, width: 13, fill: "url(#eagle-deep)" },
  { count: 8, from: -44, to: 62, long: 104, short: 58, width: 12, fill: "url(#eagle-gold)" },
  { count: 6, from: -36, to: 54, long: 62, short: 36, width: 11, fill: "url(#eagle-light)" },
] as const;

const DEFS = (
  <defs>
    <linearGradient id="eagle-deep" x1="0" x2="1">
      <stop offset="0" stopColor="#a8701a" />
      <stop offset="0.6" stopColor="#c98f26" />
      <stop offset="1" stopColor="#7a4d12" />
    </linearGradient>
    <linearGradient id="eagle-gold" x1="0" x2="1">
      <stop offset="0" stopColor="#c98f26" />
      <stop offset="1" stopColor="#f0c75a" />
    </linearGradient>
    <linearGradient id="eagle-light" x1="0" x2="1">
      <stop offset="0" stopColor="#f0c75a" />
      <stop offset="1" stopColor="#fbe7a6" />
    </linearGradient>
    <linearGradient id="eagle-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#f3cf6a" />
      <stop offset="1" stopColor="#a8701a" />
    </linearGradient>
  </defs>
);

function Wing({ side }: { side: "left" | "right" }) {
  return (
    <svg viewBox="-6 -136 170 236" className={`eagle-wing eagle-wing-${side}`} aria-hidden>
      {DEFS}
      <g stroke={EDGE} strokeWidth="2.2" strokeLinejoin="round" transform={side === "left" ? "matrix(-1 0 0 1 158 0)" : undefined}>
        {ROWS.map((row, r) =>
          Array.from({ length: row.count }, (_, i) => {
            const at = i / (row.count - 1);
            // The upper feathers reach furthest; towards the body they shorten.
            const length = row.long + (row.short - row.long) * at ** 1.25;
            return <path key={`${r}-${i}`} d={feather(length, row.width)} fill={row.fill} transform={`rotate(${row.from + (row.to - row.from) * at})`} />;
          }),
        )}
        <path d="M-2 14C2 -8 10 -26 30 -38C22 -18 22 0 14 18Z" fill="#fbe7a6" />
      </g>
    </svg>
  );
}

const SCALES = [
  [0, 78], [-13, 92], [13, 92], [0, 106], [-14, 120], [14, 120], [0, 134], [-11, 147], [11, 147],
] as const;

function Body() {
  return (
    <svg viewBox="-60 0 120 236" className="eagle-body" aria-hidden>
      {DEFS}
      <g stroke={EDGE} strokeWidth="2.2" strokeLinejoin="round">
        {[-26, -13, 0, 13, 26].map((angle) => (
          <path key={angle} d={feather(66, 10)} fill="url(#eagle-deep)" transform={`translate(0 158) rotate(${90 + angle})`} />
        ))}
        <path d="M0 52C30 56 38 92 32 128C27 156 14 174 0 180C-14 174 -27 156 -32 128C-38 92 -30 56 0 52Z" fill="url(#eagle-body)" />
        {SCALES.map(([x, y]) => (
          <path key={`${x} ${y}`} d={`M${x - 8} ${y}Q${x} ${y + 15} ${x + 8} ${y}`} fill="none" strokeWidth="1.6" opacity="0.55" />
        ))}
        {/* Coptic cross: four equal arms with flared ends */}
        <path
          d="M-4 96L-7 84H7L4 96V103H11L23 100V114L11 111H4V118L7 130H-7L-4 118V111H-11L-23 114V100L-11 103H-4Z"
          fill="#fff6d8"
          strokeWidth="1.8"
        />
        {[-13, 13].map((x) => (
          <path key={x} d={`M${x} 172v14m0 0l-9 9m9-9v12m0-12l9 9`} fill="none" stroke="#d99a22" strokeWidth="5" strokeLinecap="round" />
        ))}
        {/* Head, looking left as in the emblem */}
        <path d="M6 8C24 10 32 26 30 44C29 56 34 62 30 74L21 66L14 78L5 68L-3 79L-10 67L-19 73C-18 62 -14 54 -18 46C-24 30 -12 7 6 8Z" fill="#fdf3d7" />
        <path d="M-14 26C-30 22 -42 32 -41 48C-40 54 -36 57 -33 59C-34 50 -28 47 -18 47C-12 42 -10 32 -14 26Z" fill="#eda92c" />
        <path d="M-12 24L6 29" fill="none" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="-2" cy="35" r="4.6" fill="#f0b429" strokeWidth="1.8" />
        <circle cx="-3" cy="35" r="1.7" fill={EDGE} stroke="none" />
      </g>
    </svg>
  );
}

export default function EagleEmblem() {
  return (
    <div className="eagle-emblem" data-eagle aria-hidden>
      <div className="eagle-glow" />
      <Wing side="left" />
      <Wing side="right" />
      <Body />
    </div>
  );
}
