// The main menu as TF2 draws it (mainmenuoverride.res and the matchmaking
// bar, matchmakingdashboard.res): its buttons are plates with TF2's own
// glyphs on them, the character art is the class's menu picture, and the
// side panels carry their titles from tf_english.txt. The bar along the
// bottom is the team and class menus' too.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { pictureColour, units } from "@/lib/tf2/hud/paint";
import { classFile } from "@/lib/tf2/hud/pictures";
import { PLAYERS } from "@/lib/tf2/hud/samples";

import type { ArtProps, ArtTable } from "./context";
import { Silhouette } from "./icons";
import { at, Bar, FACES, FaceWords } from "./kit";
import { Picture } from "./pictures";

/** The scheme's TanLight and TanDark, which the menu's buttons are drawn in. */
const TAN_LIGHT = "rgb(235 226 202)";
const TAN_DARK = "rgb(117 107 94)";
/** GreenSolid, the Find a Game button. */
const GREEN = "rgb(76 107 34)";
/** The quit button: 192 28 0 at alpha 50, on its plate. */
const QUIT = "rgb(99 35 33)";
/** CreditsGreen, the xp bar. */
const CREDITS_GREEN = "rgb(94 150 49)";
/** An item's description. */
const ITEM_TEXT = "rgb(177 173 172)";

/** HudFontSmallBold, the menu buttons' labels. */
const BUTTON_FACE = FACES.smallNumber;
/** HudFontSmallBold too, the side panels' titles. */
const TITLE_FACE = FACES.smallNumber;
/** HudFontSmallishBold and HudFontSmallestBold: your name and your level. */
const RANK_NAME_FACE = { family: "TF2 Build", tall: 16, weight: 500 } as const;
const LEVEL_FACE = { family: "TF2 Build", tall: 11, weight: 500 } as const;
/** ItemFontAttribSmall, the xp under the rank's bar: where you are and where the next level is. */
const XP_FACE = { family: "TF2 Secondary", tall: 8, weight: 500 } as const;
/** A friend's name in the friends list. */
const FRIEND_FACE = { family: "TF2 Secondary", tall: 10, weight: 500 } as const;

/** A menu button: a plate in its colour with a glyph and maybe a label. */
function MenuButton({
	background = TAN_DARK,
	children,
	className,
	glyph,
	glyphStyle = at(6, 6, 14, 14),
}: {
	background?: string;
	children?: ReactNode;
	className?: string;
	glyph: string;
	glyphStyle?: CSSProperties;
}) {
	return (
		<span
			className={cn("hb-fill hb-menubtn", className)}
			style={{ background }}
		>
			<span style={glyphStyle}>
				<Picture colour={TAN_LIGHT} name={`glyph/${glyph}`} />
			</span>
			{children}
		</span>
	);
}

/** A square button on the bottom bar, with its glyph (SubImage at 6,6 14x14) and maybe a mark beside it. */
const glyphButton =
	(glyph: string, label?: string) =>
	({ ctx }: ArtProps) => (
		<MenuButton glyph={glyph}>
			{label ? (
				<span style={at(18, 0)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.small}>
						{label}
					</FaceWords>
				</span>
			) : null}
		</MenuButton>
	);

/** Items and Shop: a glyph and the label beside it (textinsetx 25). */
const labelButton =
	(glyph: string, label: string) =>
	({ ctx }: ArtProps) => (
		<MenuButton className="hb-menubtn--label" glyph={glyph}>
			<FaceWords colour={TAN_LIGHT} ctx={ctx} face={BUTTON_FACE}>
				{label}
			</FaceWords>
		</MenuButton>
	);

/** Find a Game: GreenSolid, glyph_multiplayer, "FIND A GAME" (#MMenu_FindAGame). */
function FindAGame({ ctx }: ArtProps) {
	return (
		<MenuButton
			background={GREEN}
			className="hb-menubtn--bar hb-menubtn--label"
			glyph="multiplayer"
			glyphStyle={at(6, 10, 14, 14)}
		>
			<FaceWords colour={TAN_LIGHT} ctx={ctx} face={BUTTON_FACE}>
				FIND A GAME
			</FaceWords>
		</MenuButton>
	);
}

/** How far below its button's middle a glyph on the top bar sits: the bar starts above the screen. */
const BAR_DROP = 2.5;

/** A glyph on the top bar, as the quit and party chat buttons place it. */
const barGlyph = (size: number) => ({
	height: units(size),
	left: `calc(50% - var(--u) * ${size / 2})`,
	position: "absolute" as const,
	top: `calc(50% - var(--u) * ${size / 2 - BAR_DROP})`,
	width: units(size),
});

/** A round button at the top right: TF2's picture, drawn in TanLight. */
const roundButton = (name: string) => () => (
	<span className="hb-fill">
		<Picture colour={TAN_LIGHT} name={`button/${name}`} />
	</span>
);

/** The character art: the class's main menu picture (TFCharacterImage). */
function Character({ ctx }: ArtProps) {
	return <Picture name={`characters/${ctx.state.cls}`} />;
}

/**
 * A panel of the menu: an opaque plate, its title in a row 30 tall and a
 * darker box under it that starts `top` below the panel's edge.
 */
function SidePanel({
	children,
	ctx,
	style,
	title,
	top,
}: Pick<ArtProps, "ctx"> & {
	children: ReactNode;
	style?: CSSProperties;
	title: string;
	top: number;
}) {
	return (
		<span className="hb-fill hb-sidepanel" style={style}>
			<span className="hb-label" style={at(12, 0, 200, 30)}>
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={TITLE_FACE}>
					{title}
				</FaceWords>
			</span>
			<span className="hb-sidepanel__inner" style={{ top: units(top) }}>
				{children}
			</span>
		</span>
	);
}

/**
 * EventPromo: "Featured" (#MMenu_Update) with an item from the Mann Co.
 * Store. Its Background panel is 260 wide in an element of 270.
 */
function Featured({ ctx, panel }: ArtProps) {
	const wide = Math.min(260, panel.frame.wide);
	return (
		<SidePanel
			ctx={ctx}
			style={{ right: "auto", width: units(wide) }}
			title="FEATURED"
			top={27}
		>
			<span style={at(7, 3)}>
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.label}>
					Mann Co. Supply Crate Key
				</FaceWords>
			</span>
			<span style={at(10, 13.5)}>
				<FaceWords colour={ITEM_TEXT} ctx={ctx} face={FACES.columnHead}>
					Used to open locked supply crates.
				</FaceWords>
			</span>
			<span
				className="hb-price"
				style={{ ...at(180.6, 45, 40, 10), background: GREEN }}
			>
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.columnHead}>
					$2.49
				</FaceWords>
			</span>
		</SidePanel>
	);
}

/**
 * Friends online, by the class their names suggest: a Steam avatar stands in
 * as the class's portrait, as it does on the win panel and freeze cam.
 */
const FRIENDS: readonly (readonly [number, TfClass])[] = [
	[1, "spy"],
	[4, "demoman"],
	[6, "soldier"],
	[2, "medic"],
	[9, "heavy"],
	[5, "engineer"],
	[10, "scout"],
	[7, "sniper"],
];

/** FriendsContainer: "FRIENDS" (#TF_Competitive_Friends) and who is online, each as steamfriendpanel.res lays it out. */
function Friends({ ctx }: ArtProps) {
	return (
		<SidePanel ctx={ctx} title="FRIENDS" top={30}>
			<span className="hb-friends">
				{FRIENDS.map(([index, cls]) => (
					<span key={index}>
						<span style={at(1, 1, 18, 18)}>
							<Picture name={`portrait/${classFile(cls, "blu")}`} />
						</span>
						<span style={at(22, 0)}>
							<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FRIEND_FACE}>
								{PLAYERS[index]}
							</FaceWords>
						</span>
						<span style={at(22, 8)}>
							<FaceWords colour={TAN_DARK} ctx={ctx} face={FACES.tiny}>
								Online
							</FaceWords>
						</span>
					</span>
				))}
			</span>
		</SidePanel>
	);
}

/**
 * RankPanel, as CPvPRankPanel fills it (pvprankpanel.res): a plate with the
 * casual badge at its left (the RankModelPanel's 12v12 badge, drawn flat),
 * your name, your level, the xp bar in ten blocks and the xp under it.
 */
function Rank({ ctx }: ArtProps) {
	return (
		<span className="hb-fill">
			<span className="hb-sidepanel" style={at(60, 20, 260, 60)}>
				<span style={at(65, 5)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={RANK_NAME_FACE}>
						{PLAYERS[0]}
					</FaceWords>
				</span>
				<span style={at(65, 19)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={LEVEL_FACE}>
						Level: 42
					</FaceWords>
				</span>
				<span className="hb-xp" style={at(65, 40, 190, 7)}>
					<Bar colour={CREDITS_GREEN} fill={0.6} />
				</span>
				<span style={at(65, 49)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={XP_FACE}>
						Current: 21600 xp
					</FaceWords>
				</span>
				<span className="hb-xp-next" style={at(65, 49, 190)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={XP_FACE}>
						22000 xp
					</FaceWords>
				</span>
			</span>
			<span style={at(54, 18, 76, 60)}>
				<Picture name="badge-casual" />
			</span>
		</span>
	);
}

/** matchmakingdashboard.res PartySlot0 to 5: 24 square, side by side from 40, 5 below the bar's top. */
const PARTY_SLOTS = [0, 1, 2, 3, 4, 5] as const;
const PARTY = { left: 40, size: 24, top: 5 } as const;

/** The top bar with your party on it: you, and five places to invite to. */
function TopBar({ ctx }: ArtProps) {
	return (
		<>
			<span className="hb-bar-top hb-fill" />
			{PARTY_SLOTS.map((slot) => (
				<span
					className="hb-party-slot"
					key={slot}
					style={at(
						PARTY.left + slot * PARTY.size,
						PARTY.top,
						PARTY.size,
						PARTY.size
					)}
				>
					{slot === 0 ? (
						<Picture name={`portrait/${classFile(ctx.state.cls, "blu")}`} />
					) : (
						<Silhouette />
					)}
				</span>
			))}
		</>
	);
}

/** The bar along a menu's bottom (loadout_bottom_gradient), in the layout's colour if it sets one. */
const footer =
	(gradient: string) =>
	({ ctx, panel }: ArtProps) => (
		<i
			className="hb-fill hb-footer"
			style={{
				backgroundColor: pictureColour(panel, ctx.layout, ctx.state),
				backgroundImage: gradient,
			}}
		/>
	);

const MENU_FOOTER = footer("linear-gradient(#3c3733, #312e29)");
const PICK_FOOTER = footer("linear-gradient(#37322e, #37322e)");

/** The line along the menu footer's top (loadout_solid_line). */
function FooterLine({ ctx, panel }: ArtProps) {
	const colour = pictureColour(panel, ctx.layout, ctx.state);
	return (
		<i
			className="hb-fill hb-footer-line"
			style={colour ? { color: colour } : undefined}
		/>
	);
}

export const MENU_ART: ArtTable = {
	"classes:footer": PICK_FOOTER,
	"menu:achievements": glyphButton("achievements"),
	"menu:advanced": glyphButton("options", "+"),
	"menu:character": Character,
	"menu:chatToggle": () => (
		<MenuButton
			className="hb-menubtn--bar"
			glyph="chat"
			glyphStyle={barGlyph(20)}
		/>
	),
	"menu:coach": glyphButton("commentary"),
	"menu:commentary": glyphButton("forums"),
	"menu:event": Featured,
	"menu:footer": MENU_FOOTER,
	"menu:footerLine": FooterLine,
	"menu:forums": glyphButton("tutorial"),
	"menu:friends": Friends,
	"menu:items": labelButton("items", "ITEMS"),
	"menu:newsButton": roundButton("motd"),
	"menu:notificationsButton": roundButton("alert"),
	"menu:play": FindAGame,
	"menu:questsButton": roundButton("quests-pda"),
	"menu:quit": () => (
		<MenuButton
			background={QUIT}
			className="hb-menubtn--bar"
			glyph="quit"
			glyphStyle={barGlyph(14)}
		/>
	),
	"menu:rank": Rank,
	"menu:replay": glyphButton("tv"),
	"menu:reportBug": glyphButton("bug"),
	"menu:settings": glyphButton("options"),
	"menu:store": labelButton("store", "SHOP"),
	"menu:streamsButton": roundButton("streaming"),
	"menu:topBar": TopBar,
	"menu:workshop": glyphButton("steamworkshop"),
	"team:footer": PICK_FOOTER,
};
