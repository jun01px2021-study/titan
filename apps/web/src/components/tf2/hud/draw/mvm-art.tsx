// Mann vs. Machine panels laid out from their own .res files: the summary
// after a wave (wavecompletesummarypanel.res); the upgrade station has its
// own file (station-art.tsx). The numbers are a sample wave.

import type { ArtProps, ArtTable } from "./context";
import { at, FACES } from "./kit";
import { Picture } from "./pictures";
import { Caption } from "./round-art";
import { UpgradeStation } from "./station-art";

/** HudFontMediumBold and HudFontMediumSmallBold. */
const BUILD = {
	mediumBold: { family: "TF2 Build", tall: 24, weight: 500 },
	mediumSmallBold: { family: "TF2 Build", tall: 18, weight: 500 },
} as const;

/** clientscheme.res CreditsGreen and RedSolid. */
const GREEN = "rgb(94 150 49)";
const RED = "rgb(192 28 0)";

/** The credits rows: label (east, 105 wide) and amount (east, at 115). */
const CREDIT_ROWS = [
	{ amount: "$1150", colour: GREEN, label: "Collected:", top: 9 },
	{ amount: "$50", colour: RED, label: "Missed:", top: 21 },
	{ amount: "$100", colour: GREEN, label: "Bonus:", top: 33 },
] as const;

/** Text with the black copy one unit down and right, as the file pairs them. */
function Shadowed({
	box,
	children,
	colour,
	ctx,
	face,
	left,
	top,
}: Pick<ArtProps, "ctx"> & {
	box: readonly [number, number];
	children: string;
	colour?: string;
	face: (typeof BUILD)[keyof typeof BUILD];
	left: number;
	top: number;
}) {
	const [wide, tall] = box;
	return (
		<>
			<Caption
				align="center"
				box={at(left + 1, top + 1, wide, tall)}
				colour="#000"
				ctx={ctx}
				face={face}
			>
				{children}
			</Caption>
			<Caption
				align="center"
				box={at(left, top, wide, tall)}
				colour={colour}
				ctx={ctx}
				face={face}
			>
				{children}
			</Caption>
		</>
	);
}

/** WaveCompleteSummaryPanel: the title, the credits and the rating. */
function Summary({ ctx }: ArtProps) {
	return (
		<span className="hb-fill">
			<span style={at(0, 0, 250, 80)}>
				<Picture name="tournament-panel-brown" />
			</span>
			<Shadowed
				box={[244, 30]}
				ctx={ctx}
				face={BUILD.mediumSmallBold}
				left={2}
				top={2}
			>
				WAVE 1 COMPLETE
			</Shadowed>
			{CREDIT_ROWS.map((row) => (
				<span key={row.label}>
					<Caption
						align="flex-end"
						box={at(0, 30 + row.top, 105, 12)}
						ctx={ctx}
						face={FACES.label}
					>
						{row.label}
					</Caption>
					<Caption
						align="flex-end"
						box={at(115, 30 + row.top, 30, 12)}
						colour={row.colour}
						ctx={ctx}
						face={FACES.label}
					>
						{row.amount}
					</Caption>
				</span>
			))}
			<Caption
				align="center"
				box={at(140, 35, 115, 16)}
				ctx={ctx}
				face={FACES.name}
			>
				Rating
			</Caption>
			<Shadowed
				box={[115, 26]}
				colour="#fff"
				ctx={ctx}
				face={BUILD.mediumBold}
				left={140}
				top={49}
			>
				A+
			</Shadowed>
		</span>
	);
}

export const MVM_ART: ArtTable = {
	"mvm:summary": Summary,
	"mvm:upgradeStation": UpgradeStation,
};
