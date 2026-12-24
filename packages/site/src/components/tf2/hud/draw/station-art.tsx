// The Mann vs. Machine upgrade station, laid out from hudupgradepanel.res and
// its tiles from upgradebuypanel.res. Tabs hold pictures only, as in TF2: your
// class, your weapons and your canteen. Colours are the files' own
// bgcolor_override values.

import { DEFAULT_ASSET_BASE, iconUrl } from "@hype/tf-stage";
import type { CSSProperties } from "react";

import { platform } from "@/lib/platform";
import { classFile } from "@/lib/tf2/hud/pictures";
import {
	boughtStats,
	STATION_CREDITS,
	STATION_UPGRADES,
	STATION_WEAPONS,
	type StationUpgrade,
	upgradeOffer,
} from "@/lib/tf2/hud/station";

import type { ArtProps } from "./context";
import { at, FACES } from "./kit";
import { Picture } from "./pictures";
import { Caption } from "./round-art";

/** HudFontSmallestBold, and ItemFontAttribSmall for the bought stats. */
const BUTTON_FACE = { family: "TF2 Build", tall: 11, weight: 500 } as const;
const STAT_FACE = { family: "TF2 Secondary", tall: 9, weight: 500 } as const;

const TAN = "rgb(235 226 202)";
const TAN_DARK = "rgb(117 107 94)";
const CREDITS_GREEN = "rgb(121 195 58)";
/** The attribute blue TF2 writes a bonus in, and the dot of a bought level. */
const BONUS_BLUE = "rgb(153 204 255)";
const LEVEL_ORANGE = "rgb(238 128 74)";
const TAB = "rgb(77 72 68)";
const OPEN_TAB = "rgb(142 132 121)";

/** A plain box in one of the file's bgcolor_override colours. */
function Fill({
	box,
	colour,
	round = 0,
}: {
	box: CSSProperties;
	colour: string;
	round?: number;
}) {
	return (
		<i
			style={{
				...box,
				background: colour,
				...(round ? { borderRadius: `calc(var(--u) * ${round})` } : {}),
			}}
		/>
	);
}

/** The most levels an upgrade has. */
const LEVELS = [0, 1, 2, 3] as const;

/** One level: empty, kept from before (full), or bought on this visit. */
function Level({
	level,
	upgrade: { bought, owned },
}: {
	level: number;
	upgrade: StationUpgrade;
}) {
	const kept = level < owned;
	return (
		<span style={at(37 + level * 16, 26, 16, 16)}>
			<Picture name={kept ? "mvm/level-owned" : "mvm/level-unowned"} />
			{!kept && level < owned + bought ? (
				<Fill box={at(4.6, 4.6, 6.8, 6.8)} colour={LEVEL_ORANGE} round={4} />
			) : null}
		</span>
	);
}

/**
 * One CUpgradeBuyPanel: 155x45, two in a row, 6 apart. The plus fades when
 * you cannot pay or own every level; the minus shows only for levels bought
 * on this visit.
 */
function Upgrade({
	ctx,
	index,
	upgrade,
}: Pick<ArtProps, "ctx"> & {
	index: number;
	upgrade: StationUpgrade;
}) {
	const { bought, icon, max, owned, price } = upgrade;
	const canBuy = bought + owned < max && price <= STATION_CREDITS;
	const left = 160 + (index % 2) * 161;
	const top = 65 + Math.floor(index / 2) * 51;
	return (
		<span style={at(left, top, 155, 45)}>
			<Fill box={at(0, 0, 155, 45)} colour="rgb(97 94 85)" round={1.5} />
			<Fill box={at(2, 2, 30, 30)} colour={TAN} round={1.5} />
			<span style={at(4, 4, 26, 26)}>
				<Picture name={`mvm/${icon}`} />
			</span>
			<Caption
				align="center"
				box={at(2, 32, 30, 13)}
				ctx={ctx}
				face={FACES.name}
			>
				{String(price)}
			</Caption>
			<Caption box={at(37, 4, 97, 22)} ctx={ctx} face={FACES.label}>
				{upgradeOffer(upgrade)}
			</Caption>
			{LEVELS.slice(0, max).map((level) => (
				<Level key={level} level={level} upgrade={upgrade} />
			))}
			<Fill box={at(135, 0, 20, 45)} colour="rgb(117 114 103)" round={1.5} />
			<span style={at(137, 4, 16, 16)}>
				<Picture name="mvm/buy" style={canBuy ? {} : { opacity: 0.25 }} />
			</span>
			{bought > 0 ? (
				<span style={at(137, 24, 16, 16)}>
					<Picture name="mvm/sell" />
				</span>
			) : null}
		</span>
	);
}

/** A button along the bottom: its colour with a centred bold label. */
function Button({
	box,
	children,
	ctx,
}: Pick<ArtProps, "ctx"> & {
	box: CSSProperties;
	children: string;
}) {
	return (
		<>
			<Fill box={box} colour={TAN_DARK} round={1.5} />
			<Caption align="center" box={box} ctx={ctx} face={BUTTON_FACE}>
				{children}
			</Caption>
		</>
	);
}

/** Where item tab number `index` starts: 75 apart after your own tab. */
function tabLeft(index: number): number {
	return 90 + index * 75;
}

/** Your class, the weapons, the Engineer's sentry gun, then the canteen. */
function Tabs({ ctx }: Pick<ArtProps, "ctx">) {
	const { cls } = ctx.state;
	const weapons = STATION_WEAPONS[cls];
	const builds = cls === "engineer";
	const canteen = weapons.length + (builds ? 1 : 0);
	const rest = Array.from({ length: canteen }, (_, index) =>
		tabLeft(index + 1)
	);
	return (
		<>
			{[15, ...rest].map((left) => (
				<Fill box={at(left, 10, 70, 45)} colour={TAB} key={left} round={1.5} />
			))}
			<span style={at(30, 15, 40, 40)}>
				<Picture name={`class/${classFile(cls, "red")}`} />
			</span>
			<Fill box={at(10, 46, 480, 5)} colour="rgb(0 0 0 / 0.5)" />
			<Fill box={at(88, 8, 74, 47)} colour={OPEN_TAB} round={1.5} />
			{weapons.map(({ icon, name }, index) => (
				<span key={name} style={at(tabLeft(index) + 14, 9, 42, 42)}>
					<i
						className="hb-pic"
						style={
							{
								"--pic": `url("${platform().art(iconUrl(DEFAULT_ASSET_BASE, icon))}")`,
							} as CSSProperties
						}
					/>
				</span>
			))}
			{builds ? (
				<span style={at(tabLeft(weapons.length) + 18, 12, 34, 34)}>
					<Picture name="sentry-3" />
				</span>
			) : null}
			<span style={at(tabLeft(canteen) + 14, 9, 42, 42)}>
				<Picture name="mvm/canteen" />
			</span>
		</>
	);
}

/** The open weapon: its name and what its upgrades add up to. */
function Stats({ ctx }: Pick<ArtProps, "ctx">) {
	const { cls } = ctx.state;
	return (
		<>
			<Fill box={at(25, 65, 130, 70)} colour="rgb(52 48 45)" />
			<Fill box={at(25, 135, 130, 130)} colour="rgb(97 94 84)" />
			<Fill box={at(25, 135, 130, 20)} colour="rgb(72 68 63)" />
			<Caption
				align="center"
				box={at(25, 135, 130, 20)}
				ctx={ctx}
				face={FACES.name}
			>
				{STATION_WEAPONS[cls][0].name}
			</Caption>
			{boughtStats(STATION_UPGRADES[cls]).map((stat, index) => (
				<Caption
					box={at(30, 159 + index * 8, 120, 9)}
					colour={BONUS_BLUE}
					ctx={ctx}
					face={STAT_FACE}
					key={stat}
				>
					{stat}
				</Caption>
			))}
		</>
	);
}

/** HudUpgradePanel: the greyed screen, SelectWeaponPanel at c-250, the tip. */
export function UpgradeStation({ ctx, panel }: ArtProps) {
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
				<Tabs ctx={ctx} />
				<Fill box={at(10, 50, 480, 230)} colour={OPEN_TAB} round={1.5} />
				<Fill
					box={at(15, 55, 470, 220)}
					colour="linear-gradient(rgb(59 55 49), rgb(33 31 27))"
					round={1.5}
				/>
				<Stats ctx={ctx} />
				{STATION_UPGRADES[ctx.state.cls].map((upgrade, index) => (
					<Upgrade
						ctx={ctx}
						index={index}
						key={upgrade.icon}
						upgrade={upgrade}
					/>
				))}
				<Button box={at(50, 285, 120, 17)} ctx={ctx}>
					REFUND UPGRADES
				</Button>
				<Caption
					align="flex-end"
					box={at(0, 280, 245, 30)}
					colour={CREDITS_GREEN}
					ctx={ctx}
					face={FACES.clock}
				>
					{String(STATION_CREDITS)}
				</Caption>
				<Caption box={at(250, 280, 80, 30)} ctx={ctx} face={FACES.label}>
					Credits
				</Caption>
				<Button box={at(335, 285, 75, 17)} ctx={ctx}>
					CANCEL
				</Button>
				<Button box={at(415, 285, 75, 17)} ctx={ctx}>
					ACCEPT
				</Button>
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
