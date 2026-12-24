// The panels of the screens around a match that TF2 draws in code: the
// scoreboard's player rows, the in-game menu buttons and side panels, the
// freeze cam, the win panel and Mann vs. Machine. Each draws inside its
// panel's box. The team, class and main menu screens are in select-art and
// menu-art; panels laid out from their own .res files are in round-art.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";

import { panelColour, panelFont, units } from "@/lib/tf2/hud/paint";
import { PLAYERS } from "@/lib/tf2/hud/samples";
import { settingNumber } from "@/lib/tf2/hud/setting-values";

import type { ArtProps, ArtTable } from "./context";
import { TargetName } from "./game-art";
import { Icon, type IconName } from "./icons";
import { at, FACES, FaceWords, HealthCross, Plate, Words } from "./kit";
import { Picture } from "./pictures";

/** A panel with a heading and a few lines under it. */
function Sheet({
	ctx,
	lines,
	title,
}: Pick<ArtProps, "ctx"> & { lines: readonly string[]; title: string }) {
	return (
		<Plate className="hb-fill hb-pad hb-stack">
			<FaceWords ctx={ctx} face={FACES.name}>
				{title}
			</FaceWords>
			{lines.map((line) => (
				<FaceWords ctx={ctx} face={FACES.label} key={line}>
					{line}
				</FaceWords>
			))}
		</Plate>
	);
}

const sheet =
	(title: string, lines: readonly string[] = []) =>
	({ ctx }: ArtProps) => <Sheet ctx={ctx} lines={lines} title={title} />;

const ROW_CLASSES: readonly TfClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];

/** clientscheme.res TeamBlue and TeamRed: the scoreboard writes each row in its team's colour. */
const TEAM_TEXT = { blu: "rgb(153 204 255)", red: "rgb(255 64 64)" } as const;

/**
 * One team's players on the scoreboard, in the column widths the scoreboard
 * sets and in TF2's order: name, score, class icon, ping.
 */
function Players({ ctx, element, panel }: ArtProps) {
	const blue = panel.def.id === "bluePlayers";
	const columns = {
		cls: settingNumber(element, "classWidth", 15),
		name: settingNumber(element, "nameWidth", 110),
		ping: settingNumber(element, "pingWidth", 23),
		score: settingNumber(element, "scoreWidth", 23),
	};
	const tall = Math.max(8, settingNumber(element, "lineSpacing", 16));
	const rows = Math.min(12, Math.floor(panel.frame.tall / tall));
	const icon = Math.min(columns.cls, tall);
	const font = panelFont(panel, ctx.layout);
	const colour = panel.style?.colour ?? TEAM_TEXT[blue ? "blu" : "red"];
	return (
		<span className="hb-fill hb-table">
			{Array.from({ length: rows }, (_, index) => {
				const cls = ROW_CLASSES[(index + (blue ? 0 : 4)) % ROW_CLASSES.length];
				const name = PLAYERS[(index + (blue ? 0 : 6)) % PLAYERS.length];
				return (
					<span
						className={cn("hb-table__row", index === 0 && blue && "is-you")}
						key={name}
						style={{ height: units(tall) }}
					>
						<span style={{ width: units(columns.name) }}>
							{font ? (
								<Words colour={colour} font={font}>
									{name}
								</Words>
							) : (
								<FaceWords colour={colour} ctx={ctx} face={FACES.label}>
									{name}
								</FaceWords>
							)}
						</span>
						<FaceWords
							colour={colour}
							ctx={ctx}
							face={FACES.label}
							style={{ width: units(columns.score) }}
						>
							{24 - index * 2}
						</FaceWords>
						<span
							className="hb-table__class"
							style={{ width: units(columns.cls) }}
						>
							<span style={{ height: units(icon), width: units(icon) }}>
								<Picture name={`leaderboard/${cls}`} />
							</span>
						</span>
						<FaceWords
							colour={colour}
							ctx={ctx}
							face={FACES.label}
							style={{ width: units(columns.ping) }}
						>
							{40 + index * 7}
						</FaceWords>
					</span>
				);
			})}
		</span>
	);
}

/** clientscheme.res TFThinLineBorder: tournament_panel_brown, its corners 8 wide on screen. */
const THIN_LINE = { borderWidth: units(8) } as const;

/**
 * scoreboard.res MainBG with the Server Time Left box over it: TimerBG and
 * its inset (TFFatLineBorderOpaque) sit around the time left label wherever
 * that label is.
 */
function ScoreboardFrame({ element, panel }: ArtProps) {
	const label = element.parts.find(
		(part) => part.def.id === "timeLeftLabel" && part.shown
	);
	const left = label ? label.frame.left - panel.frame.left : 0;
	const top = label ? label.frame.top - panel.frame.top : 0;
	return (
		<>
			<Picture name="tournament-panel-brown" style={THIN_LINE} />
			{label ? (
				<>
					<Picture
						name="tournament-panel-brown"
						style={{ ...at(left - 4, top - 5, 80, 43), ...THIN_LINE }}
					/>
					<Picture
						name="color-panel-brown-opaque"
						style={at(left + 2, top + 10, 68, 23)}
					/>
				</>
			) : null}
		</>
	);
}

/** A small square menu button with its icon. */
const iconButton =
	(name: IconName) =>
	({ ctx, panel }: ArtProps) => (
		<Plate className="hb-centre hb-fill hb-iconbtn">
			<span style={{ color: panelColour(panel, ctx.layout, ctx.state) }}>
				<Icon name={name} />
			</span>
		</Plate>
	);

/** An item as the freeze cam and spectator show the killer's weapon. */
function Item({ ctx }: ArtProps) {
	return (
		<Plate className="hb-fill hb-pad hb-row">
			<Icon name="gun" />
			<span className="hb-stack">
				<FaceWords ctx={ctx} face={FACES.name}>
					Rocket Launcher
				</FaceWords>
				<FaceWords colour="#cf6a32" ctx={ctx} face={FACES.label}>
					Strange
				</FaceWords>
			</span>
		</Plate>
	);
}

/** A badge next to a top player: a medal. */
function Badge() {
	return (
		<span className="hb-centre hb-fill hb-gold">
			<Icon name="medal" />
		</span>
	);
}

/** Credits dropped on the ground. */
function Dropped({ ctx }: ArtProps) {
	return (
		<span className="hb-centre hb-fill">
			<FaceWords colour="#8ee07a" ctx={ctx} face={FACES.smallNumber}>
				$25
			</FaceWords>
		</span>
	);
}

/** The tank warning that sweeps down from the top. */
function Warning() {
	return <i className="hb-fill hb-swoop" />;
}

/** The main menu's top bar. */
function TopBar() {
	return <Plate className="hb-bar-top hb-fill" tone="deep" />;
}

/** The Freeze cam's nemesis notice. */
function Nemesis({ ctx }: ArtProps) {
	return (
		<Plate className="hb-centre hb-fill" tone="red">
			<FaceWords ctx={ctx} face={FACES.label}>
				Nemesis!
			</FaceWords>
		</Plate>
	);
}

export const SCREEN_ART: ArtTable = {
	"freezecam:killer.health": ({ ctx }) => (
		<span className="hb-centre hb-fill">
			<HealthCross ctx={ctx} value={92} />
		</span>
	),
	"freezecam:killer.name": TargetName,
	"freezecam:killer.nemesis": Nemesis,
	"freezecam:weapon": Item,
	"menu:callVote": iconButton("vote"),
	"menu:mute": iconButton("speaker"),
	"menu:news": sheet("News", ["Patch notes", "Community update"]),
	"menu:notifications": sheet("Notifications", ["New items received"]),
	"menu:rankModel": Badge,
	"menu:reportPlayer": iconButton("x"),
	"menu:requestCoach": iconButton("coach"),
	"menu:topBar": TopBar,
	"menu:vr": sheet("VR mode"),
	"mvm:upgrades": sheet("Upgrades", ["Damage bonus", "Fire rate"]),
	"mvm:warning": Warning,
	"mvm:worldCurrency": Dropped,
	"scores:scoreboard.background": ScoreboardFrame,
	"scores:scoreboard.bluePlayers": Players,
	"scores:scoreboard.duelStats": sheet("Duel", ["You 2", PLAYERS[3]]),
	"scores:scoreboard.mvm": sheet("Mann vs. Machine"),
	"scores:scoreboard.redPlayers": Players,
	"spectator:item": Item,
	"team:mapInfo": sheet("ctf_2fort", ["Capture the enemy intelligence"]),
	"winpanel:arenaWinPanel": sheet("BLU wins!", ["Arena"]),
	"winpanel:mvmWinPanel": sheet("Mission complete", ["Wave 7 / 7"]),
	...Object.fromEntries(
		[
			"player1Badge",
			"player2Badge",
			"player3Badge",
			"killStreakPlayer1Badge",
		].map((id) => [`winpanel:winPanel.${id}`, Badge])
	),
};
