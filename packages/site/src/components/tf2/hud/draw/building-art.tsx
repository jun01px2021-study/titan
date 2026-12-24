// The Engineer's building list, drawn as TF2's obj_sentrygun.res,
// obj_dispenser.res and the teleporter files lay it out: each building's
// background with its health down the left, its icon and level, and the
// bars of what it holds. Every number is in TF2's units.

import type { ArtProps } from "./context";
import { at, Bar, FACES, FaceWords } from "./kit";
import { Picture } from "./pictures";

interface Building {
	/** What it holds: an icon and how full. */
	bars: readonly { fill: number; icon: string }[];
	health: number;
	icon: string;
	level: 1 | 2 | 3;
	name: string;
}

const SENTRY = {
	bars: [
		{ fill: 0.8, icon: "building-ammo" },
		{ fill: 0.6, icon: "building-rockets" },
	],
	health: 0.9,
	icon: "sentry-3",
	kills: 4,
	level: 3,
	name: "sentry",
} as const;

const OTHERS: readonly Building[] = [
	{
		bars: [{ fill: 0.7, icon: "building-ammo" }],
		health: 0.7,
		icon: "dispenser",
		level: 2,
		name: "dispenser",
	},
	{ bars: [], health: 1, icon: "entrance", level: 1, name: "entrance" },
	{ bars: [], health: 0.4, icon: "exit", level: 1, name: "exit" },
];

const SENTRY_TALL = 60;
const OTHER_TALL = 31;

function Health({ fill, tall }: { fill: number; tall: number }) {
	return (
		<i className="hb-upright" style={at(13, 3, 8, tall)}>
			<i style={{ height: `${Math.round(fill * 100)}%` }} />
		</i>
	);
}

function Sentry({ ctx }: Pick<ArtProps, "ctx">) {
	return (
		<span style={at(0, 0, 160, SENTRY_TALL)}>
			<Picture name="building-sentry-blu" style={at(0, 0, 120, SENTRY_TALL)} />
			<Health fill={SENTRY.health} tall={53} />
			<Picture name={SENTRY.icon} style={at(22, 12, 36, 36)} />
			<Picture name={`upgrade-${SENTRY.level}`} style={at(46, 4, 8, 8)} />
			<Picture name="building-kills" style={at(60, 12, 10, 10)} />
			<FaceWords ctx={ctx} face={FACES.label} style={at(72, 12)}>
				{SENTRY.kills}
			</FaceWords>
			{SENTRY.bars.map((bar, index) => (
				<span key={bar.icon}>
					<Picture name={bar.icon} style={at(60, 25 + index * 13, 10, 10)} />
					<span style={at(72, 26 + index * 13, 38, 8)}>
						<Bar fill={bar.fill} />
					</span>
				</span>
			))}
		</span>
	);
}

/** The Engineer's building list, down the top left of the screen. */
export function Buildings({ ctx }: ArtProps) {
	return (
		<>
			<Sentry ctx={ctx} />
			{OTHERS.map((building, row) => (
				<span
					key={building.name}
					style={at(0, SENTRY_TALL + row * OTHER_TALL, 150, OTHER_TALL)}
				>
					<Picture name="building-blu" style={at(0, 0, 120, OTHER_TALL)} />
					<Health fill={building.health} tall={24} />
					<Picture name={building.icon} style={at(24, 1, 28, 28)} />
					<Picture name={`upgrade-${building.level}`} style={at(46, 4, 8, 8)} />
					{building.bars.map((bar) => (
						<span key={bar.icon}>
							<Picture name={bar.icon} style={at(60, 10, 10, 10)} />
							<span style={at(72, 11, 38, 8)}>
								<Bar fill={bar.fill} />
							</span>
						</span>
					))}
				</span>
			))}
		</>
	);
}
