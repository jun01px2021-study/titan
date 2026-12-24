// The panels of the screens around a match that TF2 draws in code: the
// scoreboard's player rows, the in-game menu buttons and side panels, the
// freeze cam, the win panel and Mann vs. Machine. Each draws inside its
// panel's box. The team, class and main menu screens are in select-art and
// menu-art; panels laid out from their own .res files are in round-art.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";

import { faceFont, panelColour, panelFont, units } from "@/lib/tf2/hud/paint";
import { classFile } from "@/lib/tf2/hud/pictures";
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

/** Steam avatars stand in as class portraits, in the ones both teams have. */
const ROW_AVATARS: readonly TfClass[] = [
	"soldier",
	"medic",
	"scout",
	"sniper",
	"pyro",
	"demoman",
];

/** clientscheme.res TeamBlue and TeamRed: the scoreboard writes each row in its team's colour. */
const TEAM_TEXT = { blu: "rgb(153 204 255)", red: "rgb(255 64 64)" } as const;

/**
 * What the scoreboard adds in code: the column heads over the rows, the gap
 * under a row (`linegap`), the medal and killstreak columns
 * (`medal_column_width`, `killstreak_image_width`) and the avatar's size.
 */
const TABLE = { avatar: 16, gap: 5, head: 9, medal: 18, streakImage: 15 };

/** Players on each team, as the counts over the lists say. */
const TEAM_SIZE = { blu: 12, red: 11 } as const;

/**
 * One team's players on the scoreboard, in the column widths scoreboard.res
 * sets and in TF2's order: avatar, name, score, class icon, ping. TF2 keeps
 * the enemy's classes to itself, so RED's icons stay empty.
 */
function Players({ ctx, element, panel }: ArtProps) {
	const team = panel.def.id === "bluePlayers" ? "blu" : "red";
	const blue = team === "blu";
	const avatarWide = settingNumber(element, "avatarWidth", 28);
	const classWide = settingNumber(element, "classWidth", 15);
	const pingWide = settingNumber(element, "pingWidth", 15);
	const tall = Math.max(8, settingNumber(element, "lineSpacing", 18));
	const avatar = Math.min(TABLE.avatar, avatarWide, tall);
	const icon = Math.min(classWide, tall);
	// The score sits right after the killstreak and the two nemesis columns.
	const scoreWide =
		settingNumber(element, "killstreakWidth", 18) +
		TABLE.streakImage +
		2 * settingNumber(element, "nemesisWidth", 15) +
		settingNumber(element, "scoreWidth", 25);
	const nameStyle = { width: units(settingNumber(element, "nameWidth", 118)) };
	const scoreStyle = { width: units(scoreWide) };
	const pingStyle = { minWidth: units(pingWide) };
	const medal = <span style={{ width: units(TABLE.medal) }} />;
	const rows = Math.min(
		TEAM_SIZE[team],
		Math.floor((panel.frame.tall - TABLE.head + TABLE.gap) / (tall + TABLE.gap))
	);
	const font =
		panelFont(panel, ctx.layout) ?? faceFont(FACES.small, ctx.layout);
	const colour = panel.style?.colour ?? TEAM_TEXT[team];
	const word = (text: number | string | undefined) => (
		<Words colour={colour} font={font}>
			{text}
		</Words>
	);
	const head = (text: string) => (
		<FaceWords ctx={ctx} face={FACES.columnHead}>
			{text}
		</FaceWords>
	);
	return (
		<span className="hb-fill hb-table" style={{ gap: units(TABLE.gap) }}>
			<span
				className="hb-table__head"
				style={{ height: units(TABLE.head), marginBottom: units(-TABLE.gap) }}
			>
				{medal}
				<span style={{ width: units(avatarWide) }} />
				<span style={nameStyle}>{head("Name")}</span>
				<span className="hb-table__right" style={scoreStyle}>
					{head("Score")}
				</span>
				<span className="hb-table__class" style={{ width: units(classWide) }} />
				<span className="hb-table__right" style={pingStyle}>
					{head("Ping")}
				</span>
			</span>
			{Array.from({ length: Math.max(0, rows) }, (_, index) => {
				const name = PLAYERS[(index + (blue ? 0 : 6)) % PLAYERS.length];
				const face = ROW_AVATARS[(index + (blue ? 0 : 3)) % ROW_AVATARS.length];
				const cls = ROW_CLASSES[index % ROW_CLASSES.length];
				return (
					<span
						className={cn("hb-table__row", index === 0 && blue && "is-you")}
						key={name}
						style={{ height: units(tall) }}
					>
						{medal}
						<span
							className="hb-table__avatar"
							style={{ width: units(avatarWide) }}
						>
							<span style={{ height: units(avatar), width: units(avatar) }}>
								{face ? (
									<Picture name={`portrait/${classFile(face, team)}`} />
								) : null}
							</span>
						</span>
						<span style={nameStyle}>{word(name)}</span>
						<span className="hb-table__right" style={scoreStyle}>
							{word(24 - index * 2)}
						</span>
						<span
							className="hb-table__class"
							style={{ width: units(classWide) }}
						>
							{blue ? (
								<span style={{ height: units(icon), width: units(icon) }}>
									<Picture name={`leaderboard/${cls}`} />
								</span>
							) : null}
						</span>
						<span className="hb-table__right" style={pingStyle}>
							{word(40 + index * 7)}
						</span>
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
