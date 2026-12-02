"use client";

import * as React from "react";
import { styled } from "next-yak";

/*
 * Hand-drawn pictures for each guide (home page tiles, Featured and related guides), in a marker style, with the
 * colour printed slightly out of register like a risograph (PM chose this look, 2 Dec).
 *
 * How they avoid looking like an icon set:
 * - Every shape is drawn twice: the main line and a faint "echo" a hair off it, the way a marker line gets gone over,
 *   which also makes corners overshoot a little. A filter bends and roughens each line so its width varies.
 * - Each page is a small scene with a character (a face on the envelope, the coin, the gear), and the extra marks say
 *   something: rays for a moment (ringing, a click), "z"s for waiting, hearts for people.
 * - The object's colour contrasts with the tile's colour (yellow on lilac, blue on orange), so it stands out.
 * - The drawing is measured and fitted to the tile, then tilted slightly, so nothing important is cut off.
 * - The tile is one solid, bright colour, with a print texture on top in a deep shade of that colour.
 *
 * Every shape is drawn in order with its own echo, so a white card covers whatever is behind it. Decorative: the label
 * beside each tile names the page.
 */

const Tile = styled.span`
  position: relative;
  display: block;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--radius-lg);
  isolation: isolate;
  /* One solid colour per tile; the texture sits on top of it. */
  background: var(--art-tile);

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .ink,
  .paper,
  .pop {
    stroke: var(--illo-ink);
    stroke-width: var(--art-weight);
  }
  .ink {
    fill: none;
  }
  .thin {
    stroke-width: calc(var(--art-weight) * 0.7);
  }
  .paper {
    fill: var(--color-bg);
  }
  .pop {
    fill: var(--art-pop);
  }
  .dark {
    fill: var(--illo-ink);
    stroke: none;
  }
  /* The second, fainter pass of each line. */
  .echo {
    fill: none;
    stroke: var(--illo-ink);
    stroke-width: calc(var(--art-weight) * 0.4);
    stroke-opacity: 0.55;
  }
  /* Riso: the colour printed a little out of register, behind the drawing. */
  .offset .pop {
    stroke: none;
  }
  .offset .echo,
  .offset :not(.pop) {
    display: none;
  }
  /* The texture is a richer version of the tile's own colour, burned in: it deepens and saturates the colour under
     it (green turns a more vivid green) instead of greying it like a dark multiply. */
  .grunge {
    fill: var(--art-texture);
    mix-blend-mode: color-burn;
  }
  /* The concrete layer lightens instead: cream screened over the colour. */
  .lighten {
    fill: var(--illo-cream);
    mix-blend-mode: screen;
  }
`;

/* ---------- drawing primitives: each shape plus its echo ---------- */

type Kind = "paper" | "pop" | "ink" | "thin";
const cls = (k: Kind) => (k === "thin" ? "ink thin" : k);
const ECHO = "translate(1.1 -0.9)";

const R = (x: number, y: number, w: number, h: number, r: number, k: Kind) => (
  <>
    <rect className={cls(k)} x={x} y={y} width={w} height={h} rx={r} />
    <rect className="echo" x={x} y={y} width={w} height={h} rx={r} transform={ECHO} />
  </>
);
const C = (cx: number, cy: number, r: number, k: Kind) => (
  <>
    <circle className={cls(k)} cx={cx} cy={cy} r={r} />
    <circle className="echo" cx={cx} cy={cy} r={r} transform={ECHO} />
  </>
);
const E = (cx: number, cy: number, rx: number, ry: number, k: Kind) => (
  <>
    <ellipse className={cls(k)} cx={cx} cy={cy} rx={rx} ry={ry} />
    <ellipse className="echo" cx={cx} cy={cy} rx={rx} ry={ry} transform={ECHO} />
  </>
);
const P = (d: string, k: Kind) => (
  <>
    <path className={cls(k)} d={d} />
    <path className="echo" d={d} transform={ECHO} />
  </>
);
const Dot = ({ x, y, r = 2 }: { x: number; y: number; r?: number }) => <circle className="dark" cx={x} cy={y} r={r} />;

/** A face: two dot eyes and a mouth. Asleep closes the eyes; "flat" is a determined mouth. */
function Face({ x, y, s = 1, mood = "happy" }: { x: number; y: number; s?: number; mood?: "happy" | "asleep" | "flat" }) {
  const e = 5 * s;
  return (
    <>
      {mood === "asleep" ? (
        <path className="ink thin" d={`M${x - e - 3 * s} ${y}q${3 * s} ${3 * s} ${6 * s} 0M${x + e - 3 * s} ${y}q${3 * s} ${3 * s} ${6 * s} 0`} />
      ) : (
        <>
          <Dot x={x - e} y={y} r={1.9 * s} />
          <Dot x={x + e} y={y} r={1.9 * s} />
        </>
      )}
      <path
        className="ink thin"
        d={mood === "flat" ? `M${x - 4 * s} ${y + 7 * s}h${8 * s}` : `M${x - 4.5 * s} ${y + 6 * s}q${4.5 * s} ${4 * s} ${9 * s} 0`}
      />
    </>
  );
}

/** Short lines bursting from a point: something just happened (a ring, a click, a ping). */
function Rays({ x, y, angle = -90, spread = 60, len = 8, gap = 7 }: { x: number; y: number; angle?: number; spread?: number; len?: number; gap?: number }) {
  const d = [-spread / 2, 0, spread / 2]
    .map((o) => {
      const a = ((angle + o) * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return `M${(x + c * gap).toFixed(1)} ${(y + s * gap).toFixed(1)}L${(x + c * (gap + len)).toFixed(1)} ${(y + s * (gap + len)).toFixed(1)}`;
    })
    .join("");
  return P(d, "ink");
}

/** "z z": waiting. */
const Zs = ({ x, y }: { x: number; y: number }) => P(`M${x} ${y}h7l-7 8h7M${x + 12} ${y - 12}h9l-9 10h9`, "thin");

const Heart = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <path className="dark" transform={`translate(${x} ${y}) scale(${s})`} d="M0 5C-7 0-7-6-3.5-7.5S0-5.5 0-3.5c0-2 1.5-5.5 3.5-4S7 0 0 5z" />
);

/** A gear outline with the given number of teeth. */
function gear(cx: number, cy: number, r: number, teeth: number) {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i * Math.PI) / teeth;
    const rr = i % 2 === 0 ? r : r * 0.8;
    for (const o of [-1, 1]) {
      const b = a + (o * Math.PI) / teeth / 2.4;
      pts.push(`${(cx + Math.cos(b) * rr).toFixed(1)} ${(cy + Math.sin(b) * rr).toFixed(1)}`);
    }
  }
  return `M${pts.join("L")}Z`;
}

/* ---------- scenes: one small story per page ---------- */

const ART: Record<string, React.ReactNode> = {
  // Two people saying hello.
  people: (
    <>
      {C(96, 58, 16, "pop")}
      {P("M68 118c2-24 14-36 28-36s26 12 28 36z", "pop")}
      <Face x={96} y={57} s={0.85} />
      {C(142, 64, 16, "paper")}
      {P("M114 124c2-24 14-36 28-36s26 12 28 36z", "paper")}
      <Face x={142} y={63} s={0.85} />
      {P("M166 104c6-6 10-14 9-24", "ink")}
      {C(176, 76, 5, "paper")}
      <Heart x={120} y={38} />
    </>
  ),
  // A member's phone, waving back with a heart.
  "member-side": (
    <>
      <g transform="rotate(-8 110 76)">
        {R(84, 22, 54, 104, 10, "paper")}
        {R(91, 34, 40, 52, 5, "pop")}
        {C(111, 58, 11, "paper")}
        <Face x={111} y={57} s={0.75} />
        {R(97, 98, 28, 9, 4, "ink")}
      </g>
      {P("M150 42h30a7 7 0 0 1 7 7v16a7 7 0 0 1-7 7h-18l-9 8v-8h-3a7 7 0 0 1-7-7V49a7 7 0 0 1 7-7z", "paper")}
      <Heart x={165} y={57} s={1.1} />
      <Rays x={178} y={36} angle={-50} />
    </>
  ),
  // An email asleep in the Outbox, waiting for its send day.
  outbox: (
    <>
      <g transform="rotate(-6 122 84)">
        {R(76, 52, 92, 62, 7, "paper")}
        {P("M78 56l44 30 44-30", "pop")}
        <Face x={122} y={98} s={0.9} mood="asleep" />
      </g>
      <Zs x={170} y={44} />
    </>
  ),
  // An email that wakes up on time: an alarm clock ringing beside it.
  "automatic-emails": (
    <>
      {R(62, 62, 88, 58, 7, "paper")}
      {P("M64 66l42 28 42-28", "ink")}
      <Face x={106} y={104} s={0.85} />
      {C(160, 58, 22, "pop")}
      {C(160, 58, 15, "paper")}
      {P("M160 48v10l7 4", "ink")}
      {P("M142 40l7 6M178 40l-7 6", "ink")}
      <Rays x={160} y={34} spread={80} gap={9} />
    </>
  ),
  // A cheerful tag on its string.
  tags: (
    <>
      <g transform="rotate(-10 128 80)">
        {P("M92 58h58l22 22-22 22H92z", "pop")}
        {C(106, 80, 6, "paper")}
        <Face x={136} y={78} s={0.9} />
      </g>
      {P("M100 78c-16-6-30-20-22-32s24-4 18 6", "thin")}
    </>
  ),
  // The join page, with a pointer clicking Join.
  "join-page": (
    <>
      {R(58, 30, 124, 88, 8, "paper")}
      {P("M58 46h124", "ink")}
      <Dot x={67} y={38} r={2.4} />
      <Dot x={75} y={38} r={2.4} />
      {R(70, 56, 46, 34, 4, "pop")}
      <Heart x={93} y={73} s={1.1} />
      {P("M126 60h42M126 70h34M126 80h38", "thin")}
      {R(126, 92, 40, 13, 5, "pop")}
      {P("M152 100l5 24 6-8 9 10 5-4-9-10 10-3z", "paper")}
      <Rays x={150} y={97} angle={-135} spread={70} len={6} />
    </>
  ),
  // A happy coin on top of a stack.
  payments: (
    <>
      {E(100, 112, 26, 8, "pop")}
      {E(100, 103, 26, 8, "pop")}
      {E(100, 94, 26, 8, "pop")}
      {C(142, 70, 28, "pop")}
      {C(142, 70, 21, "paper")}
      <Face x={142} y={68} s={1} />
      <Rays x={142} y={42} spread={70} />
    </>
  ),
  // A clipboard of questions, with a pencil ticking the last one.
  "community-survey": (
    <>
      {R(80, 28, 76, 96, 8, "paper")}
      {R(104, 22, 28, 11, 4, "pop")}
      {[50, 72, 94].map((y, i) => (
        <React.Fragment key={y}>
          {R(90, y - 6, 12, 12, 3, i < 2 ? "pop" : "paper")}
          {i < 2 && P(`M93 ${y}l2.5 3 5-6`, "ink")}
          {P(`M110 ${y}h${i === 1 ? 28 : 34}`, "thin")}
        </React.Fragment>
      ))}
      <g transform="rotate(35 160 100)">
        {R(150, 64, 14, 52, 3, "pop")}
        {P("M150 116l7 12 7-12z", "paper")}
      </g>
    </>
  ),
  // A QR code getting scanned: the phone pings.
  "signup-links": (
    <>
      {R(66, 38, 72, 72, 8, "paper")}
      {[
        [76, 48],
        [106, 48],
        [76, 78],
      ].map(([x, y]) => (
        <React.Fragment key={`${x}-${y}`}>
          {R(x, y, 20, 20, 3, "pop")}
          <rect className="dark" x={x + 7} y={y + 7} width={6} height={6} rx={1} />
        </React.Fragment>
      ))}
      <rect className="dark" x={110} y={84} width={6} height={6} rx={1} />
      <rect className="dark" x={120} y={94} width={6} height={6} rx={1} />
      <g transform="rotate(12 166 80)">
        {R(150, 52, 34, 60, 7, "paper")}
        {P("M161 60h12", "thin")}
        <Face x={167} y={82} s={0.75} />
      </g>
      <Rays x={168} y={46} angle={-70} spread={60} />
    </>
  ),
  // A shield standing guard, with the key it keeps.
  admins: (
    <>
      {P("M110 28l38 14v26c0 28-18 42-38 50-20-8-38-22-38-50V42z", "pop")}
      <Face x={110} y={70} s={1.1} mood="flat" />
      {C(162, 98, 12, "paper")}
      <Dot x={162} y={98} r={3} />
      {P("M172 104l18 18-6 6-4-4-4 4-4-4-6-6z", "paper")}
    </>
  ),
  // A gear with a smile, a little one turning beside it.
  settings: (
    <>
      {P(gear(106, 78, 36, 9), "pop")}
      {C(106, 78, 18, "paper")}
      <Face x={106} y={76} s={0.85} />
      {P(gear(156, 50, 18, 7), "paper")}
      <Dot x={156} y={50} r={5} />
      {P("M150 92c8 8 18 8 24 0", "thin")}
      {P("M172 88l3 6-7 1", "thin")}
    </>
  ),
  // A map pin waving from the end of a path.
  "getting-started": (
    <>
      {P("M60 118c18-4 22-22 40-24s22 12 34 6", "thin")}
      {P("M66 118V88", "ink")}
      {P("M66 88l20 7-20 8z", "pop")}
      {P("M150 30c-15 0-26 11-26 25 0 20 26 46 26 46s26-26 26-46c0-14-11-25-26-25z", "pop")}
      {C(150, 55, 11, "paper")}
      <Face x={150} y={54} s={0.7} />
    </>
  ),
  // A checklist with a pencil, two jobs done.
  "common-jobs": (
    <>
      {R(74, 28, 80, 96, 8, "paper")}
      {[52, 76, 100].map((y, i) => (
        <React.Fragment key={y}>
          {R(84, y - 7, 14, 14, 3, i < 2 ? "pop" : "paper")}
          {i < 2 && P(`M87 ${y}l3 3 6-7`, "ink")}
          {P(`M106 ${y}h${i === 2 ? 26 : 36}`, "thin")}
        </React.Fragment>
      ))}
      <g transform="rotate(30 166 96)">
        {R(158, 58, 14, 52, 3, "pop")}
        {P("M158 110l7 12 7-12z", "paper")}
      </g>
      <Rays x={100} y={100} angle={170} spread={50} len={6} />
    </>
  ),
};

/* ---------- colour and background ---------- */

/** Each guide's tile colour and a contrasting colour for its drawing, from the Open House deck palette (--illo-*). */
const PALETTE: Record<string, [tile: string, pop: string]> = {
  people: ["--illo-lilac", "--illo-yellow"],
  "member-side": ["--illo-blue", "--illo-yellow"],
  outbox: ["--illo-orange", "--illo-blue"],
  "automatic-emails": ["--illo-green", "--illo-orange"],
  tags: ["--illo-yellow", "--illo-orange"],
  "join-page": ["--illo-orange", "--illo-lilac"],
  payments: ["--illo-green", "--illo-yellow"],
  "community-survey": ["--illo-yellow", "--illo-blue"],
  "signup-links": ["--illo-blue", "--illo-orange"],
  admins: ["--illo-lilac", "--illo-green"],
  settings: ["--illo-blue", "--illo-yellow"],
  "getting-started": ["--illo-orange", "--illo-green"],
  "common-jobs": ["--illo-green", "--illo-lilac"],
};

/** A small number from a guide id, so each tile gets its own background but the same one every time. */
function hash(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * A worn print texture: hard-edged specks that gather in patches (so they cluster instead of spreading evenly) with
 * faint sideways scratches. Each tile has its own seed and crop.
 */
function Grunge({ id, seed }: { id: string; seed: number }) {
  return (
    <filter id={id} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves={3} seed={seed} result="fine" />
      <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves={2} seed={seed + 3} result="patches" />
      <feTurbulence type="fractalNoise" baseFrequency="0.006 0.35" numOctaves={2} seed={seed + 7} result="scratches" />
      <feComposite in="fine" in2="patches" operator="arithmetic" k1="0" k2="0.7" k3="0.8" k4="-0.38" result="worn" />
      <feComposite in="worn" in2="scratches" operator="arithmetic" k1="0" k2="0.85" k3="0.3" k4="-0.08" result="mixed" />
      <feColorMatrix in="mixed" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 9 -5.6" result="specks" />
      {/* Paint the rect's own colour (the tile's deep shade) through the specks, so they aren't black. */}
      <feComposite in="SourceGraphic" in2="specks" operator="in" />
    </filter>
  );
}

/**
 * A rolled-ink wash: soft patches that run in vertical brush streaks (noise stretched up and down), made of fine grain
 * rather than solid colour, so they look pressed onto paper.
 */
function Wash({ id, seed }: { id: string; seed: number }) {
  return (
    <filter id={id} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.03 0.005" numOctaves={3} seed={seed} result="streaks" />
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed + 5} result="grain" />
      <feComposite in="streaks" in2="grain" operator="arithmetic" k1="1.6" k2="0.4" k3="0.2" k4="-0.42" result="wash" />
      <feColorMatrix in="wash" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.6 -0.55" result="patches" />
      <feComposite in="SourceGraphic" in2="patches" operator="in" />
    </filter>
  );
}

/**
 * Worn concrete: broad, cloudy patches a touch lighter than the colour (screened in cream), like a weathered wall.
 * The specks and scratches of Grunge sit over it.
 */
function Concrete({ id, seed }: { id: string; seed: number }) {
  return (
    <filter id={id} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves={4} seed={seed} result="clouds" />
      <feColorMatrix in="clouds" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 3.2 -1.3" result="patches" />
      <feComposite in="SourceGraphic" in2="patches" operator="in" />
    </filter>
  );
}

/** The marker line: a slow wobble bends it like a hand-held stroke, and a finer one roughens its edges so the width varies. */
function Marker({ id }: { id: string }) {
  return (
    <filter id={id} x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves={2} seed={4} result="bend" />
      <feDisplacementMap in="SourceGraphic" in2="bend" scale={4.5} xChannelSelector="R" yChannelSelector="G" result="bent" />
      <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves={1} seed={6} result="edge" />
      <feDisplacementMap in="bent" in2="edge" scale={1.4} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
}

/** The picture for a guide, by guide id. */
export function PageArt({ guide }: { guide: string }) {
  const [tile, pop] = PALETTE[guide] ?? PALETTE["getting-started"];
  const id = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const h = hash(guide);
  const style = {
    "--art-tile": `var(${tile})`,
    "--art-pop": `var(${pop})`,
    "--art-texture": `oklch(from var(${tile}) calc(l * 0.78) calc(c * 1.6) h)`,
    "--art-weight": 3,
  } as React.CSSProperties;
  const tilt = (h % 9) - 4;
  // Fit the drawing to the tile once it's drawn: centre it, make it as large as fits with a margin, then tilt it a
  // little. Nothing important is cut off.
  const scene = React.useRef<SVGGElement>(null);
  const frame = React.useRef<SVGGElement>(null);
  React.useLayoutEffect(() => {
    const g = scene.current;
    if (!g || !frame.current) return;
    const box = g.getBBox();
    if (!box.width || !box.height) return;
    const scale = Math.min(1.3, 196 / box.width, 118 / box.height);
    frame.current.setAttribute(
      "transform",
      `translate(120 75) rotate(${tilt}) scale(${scale.toFixed(3)}) translate(${-(box.x + box.width / 2)} ${-(box.y + box.height / 2)})`,
    );
  }, [guide, tilt]);
  const art = ART[guide] ?? ART["getting-started"];
  return (
    <Tile aria-hidden style={style}>
      <svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <Grunge id={`grunge-${id}`} seed={h % 97} />
          <Wash id={`wash-${id}`} seed={(h >> 3) % 89} />
          <Concrete id={`concrete-${id}`} seed={(h >> 7) % 83} />
          <Marker id={`marker-${id}`} />
        </defs>
        {/* Three texture layers, each covering the whole tile edge to edge; each tile's own seeds make them differ. */}
        <rect className="lighten" width={240} height={150} filter={`url(#concrete-${id})`} opacity={0.2} />
        <rect className="grunge" width={240} height={150} filter={`url(#wash-${id})`} opacity={0.3} />
        <rect className="grunge" width={240} height={150} filter={`url(#grunge-${id})`} opacity={0.34} />
        <g ref={frame}>
          {/* Riso: the colour printed a little out of register, behind the drawing. */}
          <g className="offset" transform="translate(4 3)" filter={`url(#marker-${id})`}>
            {art}
          </g>
          <g ref={scene} filter={`url(#marker-${id})`}>
            {art}
          </g>
        </g>
      </svg>
    </Tile>
  );
}
