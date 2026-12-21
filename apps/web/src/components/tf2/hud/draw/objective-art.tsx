// The objectives TF2 draws in code on the in-game screen: King of the Hill
// clocks, the match timer's plate, control points and capturing, the
// boss bar and the flags. Each draws inside its panel's box.

import type { ArtProps, ArtTable } from "./context";
import { at, FACES, FaceWords } from "./kit";
import { Picture } from "./pictures";

/** How far a round timer has run: what is left is light, what has gone is dark. */
export function TimerRing({ gone }: { gone: number }) {
	const turn = `${Math.round(gone * 360)}deg`;
	return (
		<i
			className="hb-ring"
			style={{
				background: `conic-gradient(var(--hb-ring-off) 0 ${turn}, var(--hb-ring-on) ${turn})`,
			}}
		/>
	);
}

/**
 * hudobjectivekothtimepanel.res in a match: both clocks lose their dial and
 * sit on the timer's plate, BLU's 15 in from the left of its 100 wide panel,
 * RED's 15 in from the right.
 */
const KOTH_TIME = { blu: 15, red: 100 - 15 - 35 } as const;

/** One team's King of the Hill clock, a small time on the match plate. */
function TeamClock({ ctx, team }: ArtProps & { team: "blu" | "red" }) {
	return (
		<span className="hb-centre" style={at(KOTH_TIME[team], 12, 35, 10)}>
			<FaceWords ctx={ctx} face={FACES.name}>
				{team === "blu" ? "1:52" : "2:40"}
			</FaceWords>
		</span>
	);
}

/** hudroundcounter.res: the match timer's plate, centred, "o3.833" wide by 35. */
const ROUND_PLATE = { tall: 35, wide: 35 * 3.833 } as const;

/**
 * A Casual match's plate under the round timer, BLU and RED either side of
 * the middle; a round limit adds pips TF2 draws only when one is set.
 */
function RoundCounter({ panel }: ArtProps) {
	const { tall, wide } = ROUND_PLATE;
	return (
		<Picture
			name="round-timer"
			style={at(panel.frame.wide / 2 - wide / 2, 0, wide, tall)}
		/>
	);
}

/** Five control points of an attack and defend map, by their owner team. */
const POINTS = [
	{ id: "a", owner: "blu" },
	{ id: "b", owner: "blu" },
	{ id: "c", owner: "neutral" },
	{ id: "d", owner: "red" },
	{ id: "e", owner: "red" },
] as const;
const KOTH_POINT = [{ id: "koth", owner: "neutral" }] as const;

/** A control point's icon and the space to the next, in TF2's units. */
const POINT_SIZE = 33;
const POINT_GAP = 9;

/** The control point icons, centred at the top of their strip. */
function ControlPoints({ ctx, panel }: ArtProps) {
	const shown = ctx.state.objective === "koth" ? KOTH_POINT : POINTS;
	const wide = shown.length * (POINT_SIZE + POINT_GAP) - POINT_GAP;
	return (
		<span
			className="hb-points"
			style={at(panel.frame.wide / 2 - wide / 2, 0, wide, POINT_SIZE)}
		>
			{shown.map((point) => (
				<span className="hb-point" key={point.id}>
					<Picture name={`point-${point.owner}`} />
				</span>
			))}
		</span>
	);
}

/** Standing on a point: its icon filling up, and how many cap it. */
function Capture({ ctx }: ArtProps) {
	return (
		<span className="hb-centre hb-fill hb-row">
			<span className="hb-point">
				<Picture name="point-neutral" />
				<span className="hb-point__taken">
					<Picture name="point-blu" />
				</span>
			</span>
			<FaceWords ctx={ctx} face={FACES.number}>
				x2
			</FaceWords>
		</span>
	);
}

/** How much health the sample Halloween boss has left. */
const BOSS_HEALTH = 0.55;

/**
 * hudbosshealth.res: the skull bar (168 by 18 at 15, 16) under its dark
 * surround. The game narrows HealthBarPanel with the boss's health, which
 * cuts the bar off rather than squeezing it; the stun meter shows only
 * while Monoculus is stunned.
 */
function BossHealth() {
	const wide = 168 * BOSS_HEALTH;
	return (
		<span className="hb-fill">
			<span style={{ ...at(15, 16, wide, 18), overflow: "hidden" }}>
				<span style={at(0, 0, 168, 18)}>
					<Picture name="boss-bar" />
				</span>
			</span>
			<span style={at(0, 0, 200, 50)}>
				<Picture name="boss-bar-surround" />
			</span>
		</span>
	);
}

/** Where each compass points, in degrees. */
const BEARINGS = { blu: -62, red: 48 } as const;

/** A flag at home: the compass that points to it, with the briefcase on it, as flagstatus.res lays it out. */
function Flag({ panel }: ArtProps) {
	const team = panel.def.id === "blueFlag" ? "blu" : "red";
	const turn = { transform: `rotate(${BEARINGS[team]}deg)` };
	return (
		<>
			<Picture
				name={`compass-${team}`}
				style={{ ...at(40, 0, 80, 80), ...turn }}
			/>
			<Picture name="briefcase" style={at(65, 28, 30, 30)} />
			<Picture name="flag-home" style={at(75, 26, 30, 30)} />
		</>
	);
}

/** The compass alone, while you carry the enemy's flag home. */
function Carried() {
	const style = { transform: `rotate(${BEARINGS.red}deg)` };
	return <Picture name="compass-blu" style={style} />;
}

export const OBJECTIVE_ART: ArtTable = {
	"game:bossHealth": BossHealth,
	"game:capture": Capture,
	"game:controlPoints": ControlPoints,
	"game:flags.blueFlag": Flag,
	"game:flags.carried": Carried,
	"game:flags.redFlag": Flag,
	"game:kothTimer.blue": (props) => <TeamClock {...props} team="blu" />,
	"game:kothTimer.red": (props) => <TeamClock {...props} team="red" />,
	"game:roundCounter": RoundCounter,
};
