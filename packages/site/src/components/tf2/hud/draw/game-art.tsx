// The in-game panels TF2 draws in code rather than from labels and images:
// the kill feed, the crosshair glyphs, damage numbers, target IDs, building
// status, teammates, voice, notices, weapon slots and chat. Each draws inside
// its panel's box, with the panel's settings (the kill feed's lines, colours
// and font) as the game reads them. The objectives are in objective-art.tsx.

import { cn } from "@hype/ui/lib/utils";

import { inMoment, playerHealth } from "@/lib/tf2/hud/moment";
import {
	faceFont,
	panelColour,
	panelFont,
	pictureColour,
	textStyle,
	units,
} from "@/lib/tf2/hud/paint";
import { classFile } from "@/lib/tf2/hud/pictures";
import { PLAYERS, sampleText } from "@/lib/tf2/hud/samples";
import {
	settingBool,
	settingColour,
	settingFont,
	settingNumber,
	settingText,
} from "@/lib/tf2/hud/setting-values";
import { Buildings } from "./building-art";
import type { ArtProps, ArtTable } from "./context";
import { Icon } from "./icons";
import { at, Bar, FACES, FaceWords, HealthCross, Plate, Words } from "./kit";
import { OBJECTIVE_ART, TimerRing } from "./objective-art";
import { Picture } from "./pictures";
import { PanelText } from "./text";

const KILLS = [
	{ icon: "scattergun", killer: 0, team: "red", victim: 1 },
	{ icon: "sentry", killer: 3, team: "blu", victim: 11 },
	{ icon: "headshot", killer: 7, team: "red", victim: 5 },
	{ icon: "rocket", killer: 6, local: true, team: "blu", victim: 9 },
	{ icon: "minigun", killer: 8, team: "red", victim: 2 },
	{ icon: "shotgun", killer: 10, team: "blu", victim: 4 },
] as const;

/** The size of each kill icon in TF2's texture. */
const ICON_WIDTHS = { headshot: 42 } as const;
const ICON_WIDE = 96;
const ICON_TALL = 32;

const MAX_LINES = 12;

/** HudDeathNotice: one line per kill, with every setting the game reads. */
function KillFeed({ ctx, element }: ArtProps) {
	const lines = Math.min(MAX_LINES, settingNumber(element, "lines", 4));
	const lineHeight = settingNumber(element, "lineHeight", 16);
	const spacing = settingNumber(element, "lineSpacing", 4);
	const radius = settingNumber(element, "cornerRadius", 3);
	const iconScale = settingNumber(element, "iconScale", 0.35);
	const right = settingBool(element, "rightAligned", true);
	const font = settingFont(element, "font", ctx.layout, FACES.small);
	const colours = {
		blu: settingColour(element, "blue"),
		red: settingColour(element, "red"),
	};
	const iconColour = element.style?.settings?.icon
		? settingColour(element, "icon")
		: undefined;
	const rows = Array.from({ length: lines }, (_, index) => {
		const kill = KILLS[index % KILLS.length];
		return { ...kill, key: index };
	});
	return (
		<span
			className={cn("hb-feed", right && "is-right")}
			style={{ gap: units(spacing) }}
		>
			{rows.map((row) => {
				const local = "local" in row;
				const other = row.team === "red" ? colours.blu : colours.red;
				return (
					<span
						className="hb-feed__line"
						key={row.key}
						style={{
							background: settingColour(
								element,
								local ? "localBackground" : "background"
							),
							borderRadius: units(radius),
							height: units(lineHeight),
						}}
					>
						<Words colour={colours[row.team]} font={font}>
							{PLAYERS[row.killer % PLAYERS.length]}
						</Words>
						<span
							className="hb-feed__icon"
							style={{
								height: units(ICON_TALL * iconScale),
								width: units(
									iconScale *
										(row.icon === "headshot" ? ICON_WIDTHS.headshot : ICON_WIDE)
								),
							}}
						>
							<Picture
								colour={iconColour}
								name={`kills/${row.icon}${local ? "-local" : ""}`}
							/>
						</span>
						<Words
							colour={local ? settingColour(element, "localText") : other}
							font={font}
						>
							{PLAYERS[row.victim % PLAYERS.length]}
						</Words>
					</span>
				);
			})}
		</span>
	);
}

/** The font TF2 draws the crosshair and hitmarker in when the layout picks none (the compiler's default). */
const GLYPH_FACE = { family: "TF2 Build", tall: 24, weight: 500 };

/** The crosshair or hitmarker: its characters in its font and colour, centred. */
function Glyph({ ctx, element, panel }: ArtProps) {
	const font = panelFont(panel, ctx.layout);
	return (
		<span className="hb-centre hb-fill">
			<FaceWords
				colour={panelColour(panel, ctx.layout, ctx.state)}
				ctx={ctx}
				face={GLYPH_FACE}
				style={textStyle(font, undefined)}
			>
				{settingText(element, "glyph", "+")}
			</FaceWords>
		</span>
	);
}

/** Damage you deal, floating over the enemy you hit, right of the crosshair. */
function DamageNumbers({ ctx, element, panel }: ArtProps) {
	const font = settingFont(element, "font", ctx.layout, FACES.number);
	const big = settingFont(element, "bigFont", ctx.layout, FACES.number);
	const centre = { x: panel.frame.wide / 2, y: panel.frame.tall / 2 };
	return (
		<>
			<Words
				className="hb-float"
				colour={settingColour(element, "damage") ?? "#ff2b2b"}
				font={font}
				style={at(centre.x + 60, centre.y - 80)}
			>
				-62
			</Words>
			<Words
				className="hb-float"
				colour={settingColour(element, "damage") ?? "#ff2b2b"}
				font={big}
				style={at(centre.x + 110, centre.y - 50)}
			>
				-117
			</Words>
		</>
	);
}

/** A player plate: avatar, name and health, as target IDs draw it. */
function TargetPlate({ ctx }: ArtProps) {
	return (
		<Plate className="hb-fill hb-row">
			<HealthCross ctx={ctx} value={150} />
			<FaceWords ctx={ctx} face={FACES.name}>
				{PLAYERS[4]}
			</FaceWords>
		</Plate>
	);
}

/** The health cross beside a player's name. */
function TargetHealth({ ctx }: ArtProps) {
	return (
		<span className="hb-centre hb-fill">
			<HealthCross ctx={ctx} value={playerHealth(ctx.state).health} />
		</span>
	);
}

/** Units the game leaves between a target ID's avatar and the name. */
const AVATAR_GAP = 3;

/** A player's name, moved right past the avatar as the game moves it. */
export function TargetName(props: ArtProps) {
	const { ctx, element, panel } = props;
	const avatar = element.parts.find((part) => part.def.id === "avatar");
	const drawn =
		avatar?.shown &&
		inMoment(ctx.screen, avatar.target, avatar.defaults?.visible, ctx.state);
	const indent = drawn
		? avatar.frame.left + avatar.frame.wide + AVATAR_GAP - panel.frame.left
		: 0;
	return <PanelText {...props} indent={Math.max(0, indent)} />;
}

/** A meter on its own: the bow and the boss bars. */
function Meter({ element }: ArtProps) {
	return <Bar fill={element.def.id === "bowCharge" ? 0.7 : 0.55} />;
}

const TEAM_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"medic",
	"sniper",
] as const;

/** hudmatchstatus.res: where each team's row starts from the middle, a tile and the gap in 6v6. */
const TEAM_ROW = { blu: -45, red: 47 } as const;
const TILE = 19;
const TILE_GAP = 4;

/** hudmatchstatus.res BGFrame: the match bar's frame behind both rows, in a match only. */
const MATCH_FRAME = { tall: 28, top: -5, wide: 365 } as const;

/** Every teammate and enemy along the top, either side of the timer, with their health. */
function TeamStatus({ panel }: ArtProps) {
	const middle = panel.frame.wide / 2;
	const { tall, top, wide } = MATCH_FRAME;
	const frame = (
		<Picture
			name="color-panel-brown"
			style={at(middle - wide / 2, top, wide, tall)}
		/>
	);
	const rows = (["blu", "red"] as const).map((team) =>
		TEAM_CLASSES.map((cls, index) => {
			const step = index * (TILE + TILE_GAP);
			const left =
				team === "blu"
					? middle + TEAM_ROW.blu - TILE - step
					: middle + TEAM_ROW.red + step;
			return (
				<span
					className={`hb-portrait hb-portrait--${team}`}
					key={`${team}-${cls}`}
					style={at(left, 0, TILE, TILE + 2)}
				>
					<Picture
						name={`portrait/${classFile(cls, team)}`}
						style={at(0, 0, TILE, TILE)}
					/>
				</span>
			);
		})
	);
	return (
		<>
			{frame}
			{rows}
		</>
	);
}

/** The colour TF2 gives the glow behind a hurt player's cross. */
const DYING = "#ff0000";
/** How far the glow behind the cross reaches past it, at full overheal or near death. */
const GLOW_REACH = 35 / 2.25;
const HURT_AT = 0.49;

/** The cross fills from the bottom with the health that is left. */
function HealthFill({ ctx, panel }: ArtProps) {
	const { health, max } = playerHealth(ctx.state);
	const gone = Math.max(0, 1 - health / max);
	return (
		<Picture
			colour={pictureColour(panel, ctx.layout, ctx.state)}
			name="health-color"
			style={{ clipPath: `inset(${Math.round(gone * 100)}% 0 0)` }}
		/>
	);
}

/** The cross behind the cross: white and larger while overhealed, red near death. */
function HealthGlow({ ctx, panel }: ArtProps) {
	const { health, max } = playerHealth(ctx.state);
	const over = health > max;
	const share = over
		? (health - max) / (max / 2)
		: 1 - health / (max * HURT_AT);
	const reach = units(-GLOW_REACH * Math.min(1, Math.max(0, share)));
	const colour = pictureColour(panel, ctx.layout, ctx.state);
	return (
		<Picture
			colour={colour ?? (over ? undefined : DYING)}
			name="health-over-bg"
			style={{ inset: reach }}
		/>
	);
}

/** The red panel that pulses out from behind a nearly empty ammo panel. */
function LowAmmo({ ctx, panel }: ArtProps) {
	return (
		<Picture
			colour={pictureColour(panel, ctx.layout, ctx.state)}
			name="ammo-red"
			style={{ inset: units(-5) }}
		/>
	);
}

/** Players talking on voice chat, down the right. */
function Voice({ ctx, element }: ArtProps) {
	const wide = settingNumber(element, "itemWide", 100);
	return (
		<span className="hb-stack" style={at(0, 70, wide)}>
			{[1, 6].map((index) => (
				<Plate className="hb-row" key={index}>
					<Icon name="speaker" />
					<FaceWords ctx={ctx} face={FACES.label}>
						{PLAYERS[index]}
					</FaceWords>
				</Plate>
			))}
		</span>
	);
}

/** A notice across the screen: alerts, hints and killstreaks. */
function Notice({ ctx, element }: ArtProps) {
	const big = element.def.id === "streak";
	return (
		<span className="hb-centre hb-fill">
			<Plate className="hb-pad" style={big ? at(0, 330) : undefined}>
				<FaceWords ctx={ctx} face={big ? FACES.name : FACES.label}>
					{sampleText(ctx.screen, element.def, undefined, ctx.state)}
				</FaceWords>
			</Plate>
		</span>
	);
}

const WEAPONS = ["Rocket Launcher", "Shotgun", "Shovel"];

/** The weapon slots that open down the right when you switch weapons. */
function WeaponSelection({ ctx, panel }: ArtProps) {
	return (
		<span className="hb-stack" style={at(panel.frame.wide - 130, 140, 120)}>
			{WEAPONS.map((name, index) => (
				<Plate
					className="hb-slot"
					key={name}
					tone={index === 0 ? "tan" : "dark"}
				>
					<FaceWords ctx={ctx} face={FACES.smallNumber}>
						{index + 1}
					</FaceWords>
					<FaceWords ctx={ctx} face={FACES.label}>
						{name}
					</FaceWords>
				</Plate>
			))}
		</span>
	);
}

/** A panel of item slots: the quick switch and the inspect panel. */
function ItemSlots({ ctx }: ArtProps) {
	return (
		<Plate className="hb-fill hb-pad hb-stack">
			{WEAPONS.map((name) => (
				<Plate className="hb-slot" key={name} tone="deep">
					<Icon name="gun" />
					<FaceWords ctx={ctx} face={FACES.label}>
						{name}
					</FaceWords>
				</Plate>
			))}
		</Plate>
	);
}

/** The chat line you type into. */
function ChatInput({ ctx }: ArtProps) {
	return (
		<Plate className="hb-fill hb-row" tone="deep">
			<FaceWords ctx={ctx} face={FACES.small}>
				Say :
			</FaceWords>
		</Plate>
	);
}

/** The model panel's picture: TF2 stands the 3D model on the panel's lower edge. */
const MODEL = { left: 10, size: 85, top: 115 };

/** The class you play, where TF2 draws its 3D model. */
function PlayerModel({ ctx }: ArtProps) {
	return (
		<Picture
			name={`class/${classFile(ctx.state.cls, "blu")}`}
			style={at(MODEL.left, MODEL.top, MODEL.size, MODEL.size)}
		/>
	);
}

const CHAT = [
	{ name: PLAYERS[5], said: "uber ready, push left", team: "blu" },
	{ name: PLAYERS[0], said: "gg", team: "red" },
	{ name: PLAYERS[3], said: "sentry up on the bridge", team: "blu" },
] as const;

/** The last lines of chat, names in their team colour, in the chat font. */
function ChatLines({ ctx, panel }: ArtProps) {
	const font =
		panelFont(panel, ctx.layout) ?? faceFont(FACES.small, ctx.layout);
	const colour = panelColour(panel, ctx.layout, ctx.state);
	return (
		<span className="hb-chat hb-fill">
			{CHAT.map((line) => (
				<Words colour={colour} font={font} key={line.name}>
					<b className={`hb-chat__${line.team}`}>{line.name}</b> : {line.said}
				</Words>
			))}
		</span>
	);
}

/** A disguised Spy's weapon. */
function WeaponModel() {
	return (
		<span className="hb-centre hb-fill hb-ink">
			<Icon name="gun" />
		</span>
	);
}

export const GAME_ART: ArtTable = {
	...OBJECTIVE_ART,
	"game:alert": Notice,
	"game:ammo.low": LowAmmo,
	"game:bowCharge": Meter,
	"game:buildings": Buildings,
	"game:chat.history": ChatLines,
	"game:chat.input": ChatInput,
	"game:crosshair": Glyph,
	"game:damage": DamageNumbers,
	"game:disguise.health": TargetHealth,
	"game:disguise.model": WeaponModel,
	"game:health.bonus": HealthGlow,
	"game:health.cross": HealthFill,
	"game:healTarget": TargetPlate,
	"game:hint": Notice,
	"game:hitmarker": Glyph,
	"game:inspect": ItemSlots,
	"game:killfeed": KillFeed,
	"game:playerClass.model": PlayerModel,
	"game:quickSwitch": ItemSlots,
	"game:spectatorTargetId": TargetPlate,
	"game:streak": Notice,
	"game:targetId.health": TargetHealth,
	"game:targetId.name": TargetName,
	"game:teamStatus": TeamStatus,
	"game:timer.progress": () => <TimerRing gone={0.5} />,
	"game:voice": Voice,
	"game:weaponSelection": WeaponSelection,
};
