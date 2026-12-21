// Mann vs. Machine panels laid out from their own .res files: the summary
// after a wave (wavecompletesummarypanel.res) and the upgrade station
// (hudupgradepanel.res, its tiles from upgradebuypanel.res). Colours are the
// files' own bgcolor_override values; the numbers are a sample wave.

import type { CSSProperties } from "react";

import { classFile } from "@/lib/tf2/hud/pictures";

import type { ArtProps, ArtTable } from "./context";
import { at, FACES } from "./kit";
import { Picture } from "./pictures";
import { Caption } from "./round-art";

/** HudFontMediumBold, HudFontMediumSmallBold and HudFontSmallestBold. */
const BUILD = {
	mediumBold: { family: "TF2 Build", tall: 24, weight: 500 },
	mediumSmallBold: { family: "TF2 Build", tall: 18, weight: 500 },
	smallestBold: { family: "TF2 Build", tall: 11, weight: 500 },
} as const;

/** clientscheme.res CreditsGreen, RedSolid and TanDark; the station's green. */
const GREEN = "rgb(94 150 49)";
const RED = "rgb(192 28 0)";
const TAN_DARK = "rgb(117 107 94)";
const STATION_GREEN = "rgb(121 195 58)";

/** A plain box in one of the file's bgcolor_override colours. */
function Fill({ box, colour }: { box: CSSProperties; colour: string }) {
	return <i style={{ ...box, background: colour }} />;
}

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

/** The tabs along the station's top after yours; the first weapon is open. */
const TABS = ["PRIMARY", "SECONDARY", "MELEE"] as const;

/**
 * Upgrade tiles: the icon mvm_upgrades.txt names, price, what it buys, and
 * the levels bought of four.
 */
const UPGRADES = [
	{ icon: "damage", label: "+25% damage bonus", levels: 1, price: 400 },
	{ icon: "clip", label: "+25% clip size", levels: 0, price: 250 },
	{ icon: "reload", label: "+25% faster reload", levels: 2, price: 250 },
	{ icon: "firing", label: "+10% faster firing", levels: 0, price: 300 },
] as const;

const LEVELS = [0, 1, 2, 3] as const;

/** pve/upgrade_owned or upgrade_unowned: a level box. */
function levelPicture(owned: boolean): string {
	return owned ? "mvm/level-owned" : "mvm/level-unowned";
}

/**
 * One CUpgradeBuyPanel (upgradebuypanel.res): 155x45, 6 apart. The game
 * swaps in buy_enabled while you can pay, and sell_enabled once a level is
 * bought (you can refund it before the wave starts).
 */
function Upgrade({
	ctx,
	index,
	upgrade,
}: Pick<ArtProps, "ctx"> & {
	index: number;
	upgrade: (typeof UPGRADES)[number];
}) {
	return (
		<span style={at(160, 65 + index * 51, 155, 45)}>
			<Fill box={at(0, 0, 155, 45)} colour="rgb(97 94 85)" />
			<Fill box={at(2, 2, 30, 30)} colour="rgb(235 226 202)" />
			<Fill box={at(4, 4, 26, 26)} colour="rgb(52 48 45)" />
			<span style={at(4, 4, 26, 26)}>
				<Picture name={`mvm/${upgrade.icon}`} />
			</span>
			<Caption
				align="center"
				box={at(2, 32, 30, 13)}
				ctx={ctx}
				face={FACES.name}
			>
				{`$${upgrade.price}`}
			</Caption>
			<Caption box={at(37, 4, 97, 22)} ctx={ctx} face={FACES.label}>
				{upgrade.label}
			</Caption>
			{LEVELS.map((level) => (
				<span key={level} style={at(37 + level * 18, 26, 16, 16)}>
					<Picture name={levelPicture(level < upgrade.levels)} />
				</span>
			))}
			<Fill box={at(135, 0, 20, 45)} colour="rgb(117 114 103)" />
			<span style={at(137, 4, 16, 16)}>
				<Picture name="mvm/buy" />
			</span>
			<span style={at(137, 24, 16, 16)}>
				<Picture name={upgrade.levels > 0 ? "mvm/sell" : "mvm/sell-off"} />
			</span>
		</span>
	);
}

/** A tab or button: a box in its colour with a centred bold label. */
function Tab({
	box,
	children,
	colour,
	ctx,
}: Pick<ArtProps, "ctx"> & {
	box: readonly [number, number, number, number];
	children: string;
	colour: string;
}) {
	const [left, top, wide, tall] = box;
	return (
		<>
			<Fill box={at(left, top, wide, tall)} colour={colour} />
			<Caption
				align="center"
				box={at(left, top, wide, tall)}
				ctx={ctx}
				face={BUILD.smallestBold}
			>
				{children}
			</Caption>
		</>
	);
}

/** HudUpgradePanel: the greyed screen, SelectWeaponPanel at c-250, the tip. */
function UpgradeStation({ ctx, panel }: ArtProps) {
	const left = panel.frame.wide / 2 - 250;
	return (
		<span className="hb-fill">
			<Fill
				box={at(0, 0, panel.frame.wide, panel.frame.tall)}
				colour="rgb(0 0 0 / 0.82)"
			/>
			<span style={at(left, 85, 500, 310)}>
				<span style={at(0, 0, 500, 310)}>
					<Picture name="tournament-panel-brown" />
				</span>
				<Fill box={at(10, 50, 480, 230)} colour="rgb(142 132 121)" />
				<Fill box={at(15, 55, 470, 220)} colour="rgb(63 59 55)" />
				<Fill box={at(15, 10, 70, 40)} colour="rgb(77 72 68)" />
				<span style={at(30, 10, 40, 40)}>
					<Picture name={`class/${classFile(ctx.state.cls, "blu")}`} />
				</span>
				{TABS.map((tab, index) => (
					<Tab
						box={[88 + index * 77, 8, 74, 42]}
						colour={index === 0 ? "rgb(142 132 121)" : "rgb(77 72 68)"}
						ctx={ctx}
						key={tab}
					>
						{tab}
					</Tab>
				))}
				<Fill box={at(10, 48, 480, 5)} colour="rgb(0 0 0 / 0.5)" />
				<Fill box={at(25, 65, 130, 65)} colour="rgb(52 48 45)" />
				<Caption
					align="center"
					box={at(30, 65, 120, 65)}
					ctx={ctx}
					face={FACES.label}
				>
					Pick an upgrade on the right
				</Caption>
				<Fill box={at(25, 135, 130, 130)} colour="rgb(97 94 84)" />
				<Fill box={at(25, 135, 130, 20)} colour="rgb(72 68 63)" />
				<Caption
					align="center"
					box={at(25, 135, 130, 20)}
					ctx={ctx}
					face={FACES.name}
				>
					PRIMARY
				</Caption>
				<Caption
					box={at(30, 160, 120, 12)}
					colour={STATION_GREEN}
					ctx={ctx}
					face={FACES.label}
				>
					+25% damage bonus
				</Caption>
				<Caption
					box={at(30, 172, 120, 12)}
					colour={STATION_GREEN}
					ctx={ctx}
					face={FACES.label}
				>
					+50% faster reload
				</Caption>
				{UPGRADES.map((upgrade, index) => (
					<Upgrade
						ctx={ctx}
						index={index}
						key={upgrade.label}
						upgrade={upgrade}
					/>
				))}
				<Caption
					align="flex-end"
					box={at(0, 280, 245, 30)}
					colour={STATION_GREEN}
					ctx={ctx}
					face={FACES.clock}
				>
					$1250
				</Caption>
				<Caption box={at(250, 280, 80, 30)} ctx={ctx} face={FACES.label}>
					Credits
				</Caption>
				<Tab box={[335, 285, 75, 17]} colour={TAN_DARK} ctx={ctx}>
					CANCEL
				</Tab>
				<Tab box={[415, 285, 75, 17]} colour={TAN_DARK} ctx={ctx}>
					DONE
				</Tab>
			</span>
			<span style={at(left, 395, 500, 40)}>
				<Picture name="tournament-panel-brown" />
			</span>
			<Caption box={at(left + 10, 395, 460, 40)} ctx={ctx} face={FACES.label}>
				Upgrades stay for the whole mission. Refund them between waves.
			</Caption>
		</span>
	);
}

export const MVM_ART: ArtTable = {
	"mvm:summary": Summary,
	"mvm:upgradeStation": UpgradeStation,
};
