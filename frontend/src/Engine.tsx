import { useState, useEffect, Fragment } from "react";
import { Pause, Play } from "lucide-react";
const ink = "#251910",
  red = "#cb381c",
  paper = "#fff4d9",
  shade = "#cdb998";
const repeat = (n: number, f: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => <Fragment key={i}>{f(i)}</Fragment>);
function Bolt({ x = 0, y = 0, r = 9 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      <circle r="11" fill={shade} />
      <path d="M-8 -4L0 -9L8 -4V5L0 9L-8 5Z" fill={paper} />
      <circle r="3" fill={ink} />
    </g>
  );
}
function Gear({ n, a, x, y }: { n: number; a: number; x: number; y: number }) {
  let r = n * 3.5;
  let d = Array.from({ length: n }, (_, i) =>
    [
      [-0.5, -4],
      [-0.32, -4],
      [-0.14, 3.5],
      [0.14, 3.5],
      [0.32, -4],
    ]
      .map(([s, h]) =>
        [
          (r + h) * Math.cos((2 * Math.PI * (i + s)) / n),
          (r + h) * Math.sin((2 * Math.PI * (i + s)) / n),
        ].join(","),
      )
      .join(" "),
  ).join(" ");
  return (
    <g transform={`translate(${x} ${y})`}>
      {repeat(6, (i) => (
        <g transform={`translate(${i - 5} ${5 - i}) rotate(${a})`}>
          <polygon
            points={d}
            fill={i === 5 ? paper : shade}
            strokeWidth={i === 0 || i === 5 ? 2 : 0.6}
          />
        </g>
      ))}
      <g transform={`rotate(${a})`}>
        <circle r={r - 10} fill={shade} />
        <circle r={r - 13} />
        {repeat(6, (i) => (
          <circle
            transform={`rotate(${60 * i})`}
            cy={r * 0.56}
            r={r * 0.14}
            fill={ink}
          />
        ))}
      </g>
      <Bolt r={r * 0.26} />
    </g>
  );
}
export function Engine() {
  const [run, set] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [a, turn] = useState(3.85);
  useEffect(() => {
    if (!run) return;
    let id = 0,
      t = performance.now();
    function frame(now: number) {
      let dt = Math.min(60, now - t);
      t = now;
      turn((v) => v + dt * 0.00074);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [run]);
  const x = 211 + 76 * Math.cos(a),
    y = 231 + 76 * Math.sin(a),
    p = x + Math.sqrt(302 ** 2 - (y - 231) ** 2),
    deg = (a * 180) / Math.PI;
  return (
    <figure className="engine">
      <svg
        viewBox="0 0 730 510"
        fill={paper}
        stroke={ink}
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-label="Animated flywheel and reciprocating piston"
      >
        <defs>
          <pattern
            id="hatch"
            width="5"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 6L5 0" strokeWidth=".8" />
          </pattern>
          <linearGradient id="metal" x2="0" y2="1">
            <stop stopColor={shade} />
            <stop offset=".27" stopColor={paper} />
            <stop offset=".6" stopColor="#f6e7c6" />
            <stop offset="1" stopColor="#ac9371" />
          </linearGradient>
        </defs>
        <g strokeWidth="1" fill="none">
          <path
            d="M21 233H716M210 21V485M49 53V289M376 52V218M31 70H392M410 129H696M427 114V194M676 114V193"
            strokeDasharray="12 4 2 4"
          />
          <path d="M50 70H167M250 70H377M43 77L56 63M370 77L383 63M426 130H676M420 136L433 123M670 136L683 123" />
          <circle cx="212" cy="231" r="183" strokeDasharray="3 7" />
          <path
            d="M33 176Q58 88 147 57l-19 -1m19 1l-10 15"
            stroke={red}
            strokeWidth="3"
          />
        </g>
        <g transform="matrix(.96 .065 0 1 15 -20)">
          <path
            fill={ink}
            opacity=".14"
            stroke="none"
            d="M18 439L598 456L732 390L144 376Z"
          />
          <path d="M62 409L119 373H703L649 409Z" />
          <path d="M649 409L703 373V402L649 439Z" fill="url(#hatch)" />
          <path d="M62 409H649V439H62Z" fill={red} />
          <path d="M66 414H643" stroke={paper} strokeWidth="1.5" />
          <path d="M62 433H649M650 432L702 397" />
          {repeat(9, (i) => (
            <Bolt x={86 + i * 67} y={424} r={5} />
          ))}
          <path
            d="M107 396L164 186H255L307 396ZM410 390L466 254H598L650 390Z"
            fill={shade}
          />
          <path
            d="M417 390L471 255H571L620 390ZM450 366H585L551 286H485Z"
            fillRule="evenodd"
          />
          <path d="M448 372L488 292H550L584 372Z" fill="url(#hatch)" />
          <path d="M390 383H631V398H390Z" />
          <Bolt x={606} y={390} r={6} />
          <g transform="translate(211 231)">
            <circle cx="-23" cy="-12" r="163" fill={red} />
            {repeat(12, (i) => (
              <circle
                cx={-22 + i * 2}
                cy={-11 + i}
                r="162"
                fill="none"
                strokeWidth=".8"
              />
            ))}
            <circle r="163" fill={red} />
            <circle r="157" fill="none" stroke={paper} strokeWidth="1.6" />
            <circle r="140" fill="#872611" />
            <circle r="131" fill="#f4ead4" />
            <g transform={`rotate(${deg})`}>
              {repeat(8, (i) => (
                <g transform={`rotate(${45 * i})`}>
                  <path
                    d="M-22 -27Q-10 -105 -21 -132L18 -132Q9 -109 23 -27Z"
                    fill={red}
                  />
                  <path
                    d="M-14 -39L-10 -124"
                    stroke={paper}
                    strokeWidth="1.8"
                  />
                  <path d="M12 -45L9 -117" strokeWidth="4" />
                  <Bolt y={-149} r={6} />
                </g>
              ))}
              <circle r="46" fill={red} />
              <circle r="36" />
              {repeat(6, (i) => (
                <g transform={`rotate(${60 * i})`}>
                  <Bolt y={28} r={5} />
                </g>
              ))}
              <rect
                x="-20"
                y="-18"
                width="114"
                height="36"
                rx="17"
                fill={red}
              />
            </g>
            <Bolt r={19} />
          </g>
          <path d="M421 176H666Q703 230 666 286H421Z" fill="url(#metal)" />
          <path d="M428 192H667V270H428" fill={ink} />
          {repeat(12, (i) => (
            <path
              d={`M${p + 20 + ((647 - p) * i) / 12} 255 l${(647 - p) / 12} -48`}
              stroke={paper}
              strokeWidth="5"
            />
          ))}
          <path d={`M${p - 14} 193h36v76h-36Z`} fill={red} />
          <path d={`M${p + 12} 196v70`} />
          {[171, 270].map((v) => (
            <g transform={`translate(416 ${v})`} key={v}>
              <path d="M0 0H257V21H0Z" fill={red} />
              <path d="M5 4H249" stroke={paper} strokeWidth="1" />
              {repeat(16, (i) => (
                <path d={`M${8 + i * 15} 10l-6 9`} strokeWidth="1" />
              ))}
            </g>
          ))}
          <rect
            x="660"
            y="164"
            width="21"
            height="134"
            rx="6"
            fill="url(#metal)"
          />
          <Bolt x={671} y={182} r={7} />
          <Bolt x={671} y={280} r={7} />
          <g
            transform={`translate(${x} ${y}) rotate(${(Math.atan2(231 - y, p - x) * 180) / Math.PI})`}
          >
            <rect x="-18" y="-15" width="338" height="34" rx="15" fill={ink} />
            <rect
              x="-18"
              y="-17"
              width="338"
              height="31"
              rx="14"
              fill="url(#metal)"
            />
            <rect x="33" y="-8" width="239" height="13" rx="6" fill={shade} />
            <path d="M40 2H263" stroke={paper} />
            <circle r="25" fill={red} />
            <Bolt r={16} />
            <Bolt x={302} r={14} />
          </g>
          <Gear x={326} y={350} a={deg} n={22} />
          <Gear
            x={449.6}
            y={325}
            a={
              180 / 14 -
              (deg * 22) / 14 +
              (((Math.atan2(-25, 123.6) * 180) / Math.PI) * 36) / 14
            }
            n={14}
          />
          <g transform="translate(547 163)">
            <path d="M-12 8V-30H12V8" fill="url(#metal)" />
            <ellipse cy="-34" rx="25" ry="9" fill={red} />
            <path d="M-6 -44V-69H6V-44" />
            <rect x="-32" y="-74" width="64" height="11" rx="5" fill={red} />
            <Bolt y={-69} r={6} />
          </g>
        </g>
      </svg>
      <figcaption>
        <span>FIG. 01 &nbsp; / &nbsp; SLIDER–CRANK</span>
        <button
          aria-label={run ? "Pause illustration" : "Play illustration"}
          onClick={() => set(!run)}
        >
          {run ? <Pause size={15} fill="currentColor" /> : <Play size={15} />}
        </button>
      </figcaption>
    </figure>
  );
}
