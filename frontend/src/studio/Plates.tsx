import { useEffect, useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { studios, descriptions, request, type Studio } from "./design";
import { Engine } from "../Engine";
import { Brand } from "../Home";
const red = "#c8361b",
  cream = "#fff6df",
  sand = "#ceb898",
  ink = "#291d14";
function Tire({ x, y, r = 36 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${r / 36})`}>
      <circle r="36" fill={ink} />
      <circle r="28" fill={sand} />
      <circle r="23" fill={ink} />
      <g className="vcSpin">
        {Array.from({ length: 6 }, (_, i) => (
          <path
            key={i}
            d="M-3 -4L-5 -23L5 -23L3 -4"
            transform={`rotate(${i * 60})`}
          />
        ))}
      </g>
      <circle r="8" fill={red} />
      <circle r="3" />
    </g>
  );
}
function Block({
  x,
  y,
  w,
  d,
  h,
  color = cream,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  color?: string;
}) {
  return (
    <g transform={`translate(${x},${y})`}>
      <path
        d={`M0 0l${w} ${w / 2} ${d} ${-d / 2} ${-w} ${-w / 2}Z`}
        fill={color}
      />
      <path
        d={`M0 0v${h}l${w} ${w / 2}v${-h}Z`}
        fill={color === cream ? sand : color}
      />
      <path
        d={`M${w} ${w / 2}l${d} ${-d / 2}v${h}l${-d} ${d / 2}Z`}
        fill={color === cream ? "#ab9478" : "#942b18"}
      />
    </g>
  );
}
export function Plate({ index: i }: { index: number }) {
  return (
    <svg
      className="plate"
      viewBox="0 0 510 332"
      stroke={ink}
      fill={cream}
      strokeWidth="2.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-label={studios[i] + " technical drawing"}
    >
      <g fill="none" strokeWidth=".85" opacity=".7">
        <path
          strokeDasharray="8 5 2 5"
          d="M16 186H490M253 12V312M66 82V282M444 82V282M32 259H475"
        />
        <path d="M66 280H444M59 287l14 -14M437 287l14 -14M21 186v-8m0 8v8M486 186v8m0 -8v-8" />
        <circle cx="253" cy="155" r="131" strokeDasharray="3 9" />
      </g>
      {i === 0 && (
        <g transform="rotate(-22 250 170)">
          <path d="M28 160H478" strokeDasharray="12 6" strokeWidth="1" />
          <path d="M52 102L89 83L130 104V207L89 232L52 210Z" fill={red} />
          <path d="M52 102L89 125V232M89 125L130 104" />
          <path d="M130 124H302L316 135V181L302 192H130Z" fill={sand} />
          <path d="M132 138H304" stroke={cream} strokeWidth="6" />
          {Array.from({ length: 14 }, (_, j) => (
            <path
              key={j}
              d={`M${167 + j * 10} 122l-11 12v55l11 5 9-12v-51Z`}
              fill={cream}
            />
          ))}
          <g className="vcFloat">
            <ellipse cx="346" cy="158" rx="21" ry="65" fill={sand} />
            <ellipse cx="355" cy="158" rx="21" ry="65" />
            <ellipse cx="355" cy="158" rx="12" ry="36" fill={ink} />
            <path
              d="M390 107L428 89L461 106L476 159L461 211L427 227L390 209L376 159Z"
              fill={red}
            />
            <path
              d="M390 107L424 125L461 106M424 125L410 159L425 206L461 211M410 159H376M425 206L390 209"
              fill="none"
            />
            <ellipse cx="447" cy="159" rx="17" ry="35" fill={ink} />
            {[0, 1, 2, 3, 4].map((j) => (
              <path key={j} d={`M435 ${139 + j * 10}l12 6`} stroke={sand} />
            ))}
          </g>
        </g>
      )}
      {i === 1 && (
        <g transform="translate(0 -10)">
          <path
            d="M37 224L383 259L478 225L152 190Z"
            opacity=".16"
            fill={ink}
            stroke="none"
          />
          <Tire x={143} y={200} r={30} />
          <Tire x={404} y={209} r={29} />
          <path
            d="M39 208L46 168L90 151L142 143Q208 87 241 86L313 91Q344 95 391 148L450 174L477 196L471 220L405 242L43 220Z"
            fill={red}
          />
          <path
            d="M47 166L83 169L156 155L243 162L338 170L390 149L450 174L346 195L256 185L186 180L40 204Z"
            fill="#e14b2a"
          />
          <path d="M148 148Q205 98 239 96L296 101L327 159Z" fill={ink} />
          <path
            d="M163 144L219 105L248 103L243 149ZM254 150L259 103L290 108L312 154Z"
            fill={sand}
          />
          <path d="M300 101L326 103Q353 112 384 148L337 160Z" fill={ink} />
          <path d="M325 110L350 150L371 146L343 116Z" fill={cream} />
          <path
            d="M39 204L316 220L409 222L475 198L472 222L405 242L44 221Z"
            fill={ink}
          />
          <path d="M407 222L475 200L471 210L409 232Z" fill={sand} />
          <path d="M345 193L409 203L388 215L346 205Z" />
          <path d="M460 186L471 194L453 201Z" />
          <path
            d="M161 156L176 208L278 215L299 162M256 173L276 174M50 178L70 179"
            fill="none"
          />
          <path
            d="M199 199L268 203M393 164L352 183L428 179M76 156L113 155"
            stroke={cream}
            fill="none"
          />
          <Tire x={115} y={215} r={42} />
          <Tire x={328} y={228} r={44} />
          <path
            d="M65 207Q88 133 150 181L165 213M277 218Q301 144 365 193L379 221"
            strokeWidth="5"
            fill="none"
          />
          <path d="M286 155L279 140L295 139L308 151Z" fill={red} />
          <g strokeWidth="1">
            {Array.from({ length: 12 }, (_, j) => (
              <path key={j} d={`M${417 + j * 4} ${222 - j * 1.3}l-2 6`} />
            ))}
          </g>
        </g>
      )}
      {(i === 2 || i === 3) && (
        <g transform="translate(4 5)">
          <Block x={49} y={180} w={210} d={194} h={13} />
          <path d="M49 180V65L243 0L453 72V188L243 83Z" fill={cream} />
          <path d="M49 65L243 0V83L49 180Z" fill="#e8d8b9" />
          <path d="M78 78L170 44V97L78 140Z" fill={sand} />
          <path d="M86 82L162 52V93L86 128Z" />
          <path d="M124 66V110M86 104L162 70M75 141L172 98" strokeWidth="4" />
          <path d="M305 45L384 73V125L305 91Z" fill={red} />
          <path d="M311 85L351 67L377 115Z" />
          {Array.from({ length: 11 }, (_, j) => (
            <path
              key={j}
              d={`M${66 + j * 17} ${188 + j * 8.5}l194 -97`}
              strokeWidth=".8"
            />
          ))}
          {i === 2 ? (
            <>
              <Block x={159} y={177} w={128} d={98} h={3} color="#df9a66" />
              <Block x={190} y={104} w={157} d={52} h={34} color={red} />
              <Block x={227} y={57} w={155} d={17} h={65} color={red} />
              {[0, 1, 2].map((j) => (
                <Block
                  key={j}
                  x={205 + j * 44}
                  y={102 + j * 22}
                  w={42}
                  d={35}
                  h={13}
                />
              ))}
              <Block x={186} y={85} w={18} d={53} h={50} color={red} />
              <Block x={332} y={157} w={18} d={53} h={50} color={red} />
              <path d="M183 159V197M265 200V237M311 177V212" strokeWidth="6" />
              <Block x={178} y={153} w={88} d={52} h={8} />
              <Block x={211} y={152} w={32} d={19} h={6} color={red} />
              <path d="M133 195V97M116 203L133 190L150 203" strokeWidth="4" />
              <path
                d="M110 111L119 78H146L156 111Q132 123 110 111Z"
                fill={red}
              />
              <path d="M386 195L393 229H418L426 195Z" />
              {[-50, -25, 0, 25, 50].map((a) => (
                <path
                  key={a}
                  transform={`rotate(${a} 406 195)`}
                  d="M406 195Q370 154 406 133Q423 162 406 195Z"
                  fill="#62795c"
                />
              ))}
            </>
          ) : (
            <>
              <Block x={117} y={145} w={96} d={9} h={65} />
              <Block x={216} y={185} w={10} d={114} h={69} />
              <g className="vcFloat">
                <Block x={53} y={83} w={210} d={180} h={14} color={red} />
                <Block x={178} y={53} w={76} d={55} h={22} />
              </g>
            </>
          )}
        </g>
      )}
      {i === 4 && (
        <g>
          <path
            d="M119 182V139C119 4 308 4 308 139V196"
            stroke={ink}
            strokeWidth="30"
            fill="none"
          />
          <path
            d="M119 162V139C119 4 308 4 308 139V162"
            stroke={red}
            strokeWidth="20"
            fill="none"
          />
          {[130, 287].map((x) => (
            <g key={x} transform={`translate(${x} 187) rotate(12)`}>
              <rect
                x="-47"
                y="-64"
                width="92"
                height="132"
                rx="35"
                fill={ink}
              />
              <ellipse rx="39" ry="65" fill={red} />
              <ellipse rx="29" ry="53" fill={sand} />
              <ellipse rx="21" ry="42" fill={ink} />
            </g>
          ))}
          <path d="M370 225H473V240H370ZM415 225V123" strokeWidth="6" />
          <path d="M369 144L388 70H441L464 144Q405 161 369 144Z" fill={red} />
        </g>
      )}
      {i === 5 && (
        <g>
          {Array.from({ length: 25 }, (_, j) => (
            <ellipse
              key={j}
              cx={250 + 37 * Math.sin(j / 4)}
              cy={241 - j * 8}
              rx={92 + 36 * Math.cos(j / 5)}
              ry={29}
              transform={`rotate(${j - 15} 250 150)`}
              fill={j % 6 === 0 ? cream : red}
            />
          ))}
        </g>
      )}
      <g transform="translate(362 301) rotate(-14)">
        <path d="M0 0L25 -7H122V7H25Z" />
        <path d="M25 -7H122V7H25L30 0Z" fill={red} />
        <path d="M0 0L10 -3V3Z" fill={ink} />
      </g>
    </svg>
  );
}
export function Evolution() {
  const [at, change] = useState(2),
    [run, play] = useState(
      !matchMedia("(prefers-reduced-motion:reduce)").matches,
    );
  useEffect(() => {
    if (!run) return;
    let id = setInterval(() => change((n) => (n + 1) % 4), 5600);
    return () => clearInterval(id);
  }, [run]);
  return (
    <div className={"evolution " + (run ? "" : "still")}>
      <div className="sheet" key={at}>
        {at === 1 ? <Engine /> : <Plate index={[0, 0, 1, 2][at]} />}
      </div>
      <div className="rail">
        {["Thread", "Assembly", "Vehicle", "Room"].map((s, i) => (
          <button
            key={s}
            aria-pressed={at === i}
            onClick={() => {
              change(i);
              play(false);
            }}
          >
            0{i + 1} {s}
          </button>
        ))}
        <button onClick={() => play(!run)} aria-label="Toggle sequence">
          {run ? <Pause size={15} /> : <Play size={15} />}
        </button>
      </div>
    </div>
  );
}
export function Collection({ compact = false }: { compact?: boolean }) {
  return (
    <div className="collection">
      {studios.map((name, i) => (
        <a href={"#create/" + name} key={name}>
          <small>
            0{i + 1} / Studio <ArrowUpRight />
          </small>
          <Plate index={i} />
          <h3>
            {name}
            {i === 0 ? " & tools" : ""}
          </h3>
          <p>{descriptions[i]}</p>
        </a>
      ))}
    </div>
  );
}
export type Recent = {
  id: string;
  name: string;
  studio: Studio;
  rev: number;
  stamp: number;
};
export function Studios() {
  const [recent, show] = useState<Recent[]>([]),
    [error, fail] = useState("");
  useEffect(() => {
    request<Recent[]>("projects")
      .then(show)
      .catch((e) => fail(e.message));
  }, []);
  useEffect(() => {
    if (location.hash === "#projects")
      document.getElementById("recent")?.scrollIntoView();
  }, [recent]);
  return (
    <div className="home catalog">
      <header>
        <Brand />
        <a href="#home">← Home</a>
        <a href="#workspace" className="btn">
          Mechanical playground
        </a>
      </header>
      <section>
        <small>VisionCompiler / Studio index</small>
        <h2>
          What are you designing <em>today?</em>
        </h2>
        <Collection />
      </section>
      <section id="recent">
        <h2>My projects</h2>
        {error ||
          (!recent.length && "Your saved studio projects will appear here.")}
        {recent.map((r) => (
          <div className="saved" key={r.id}>
            <a href={"#design/" + r.id}>{r.name} ↗</a>
            <small>
              {r.studio} / v{r.rev}
            </small>
            <button
              onClick={async () => {
                if (confirm("Delete all versions of " + r.name + "?"))
                  try {
                    await request("projects/" + r.id, undefined, "DELETE");
                    show(recent.filter((t) => t !== r));
                  } catch (e) {
                    fail(String(e));
                  }
              }}
            >
              Delete
            </button>
          </div>
        ))}
        <a href="#workspace">Open legacy mechanical projects →</a>
      </section>
    </div>
  );
}
