// The main menu as TF2 draws it (mainmenuoverride.res and the matchmaking
// bar, matchmakingdashboard.res): its buttons are plates with TF2's own
// glyphs on them, the character art is the class's menu picture, and the
// side panels carry their titles from tf_english.txt.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { classFile } from "@/lib/tf2/hud/pictures";
import { PLAYERS } from "@/lib/tf2/hud/samples";

import type { ArtProps, ArtTable } from "./context";
import { at, Bar, FACES, FaceWords, Plate } from "./kit";
import { Picture } from "./pictures";

/** The scheme's TanLight and TanDark, which the menu's buttons are drawn in. */
const TAN_LIGHT = "rgb(235 226 202)";
const TAN_DARK = "rgb(117 107 94)";
/** GreenSolid, the Find a Game button. */
const GREEN = "rgb(76 107 34)";
/** The quit button: 192 28 0 at alpha 50. */
const QUIT = "rgb(192 28 0 / 0.2)";
/** CreditsGreen, the xp bar and a store price. */
const CREDITS_GREEN = "rgb(94 150 49)";

/** HudFontSmallBold, the menu buttons' labels. */
const BUTTON_FACE = FACES.smallNumber;
/** HudFontMediumSmallBold, the side panels' titles. */
const TITLE_FACE = { family: "TF2 Build", tall: 18, weight: 500 } as const;
/** The xp under the rank's bar: where you are and where the next level is. */
const XP_FACE = { family: "TF2 Secondary", tall: 9, weight: 500 } as const;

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

/** A square button on the bottom bar, with its glyph (SubImage at 6,6 14x14). */
const glyphButton =
	(glyph: string, label?: string) =>
	({ ctx }: ArtProps) => (
		<MenuButton glyph={glyph}>
			{label ? (
				<span style={at(18, 0)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={BUTTON_FACE}>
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
			className="hb-menubtn--label"
			glyph="multiplayer"
			glyphStyle={{ ...at(6, 0, 14, 14), top: "calc(50% - var(--u) * 7)" }}
		>
			<FaceWords colour={TAN_LIGHT} ctx={ctx} face={BUTTON_FACE}>
				FIND A GAME
			</FaceWords>
		</MenuButton>
	);
}

/** A glyph centred in its button, as the quit and party chat buttons place it. */
const centredGlyph = (size: number) => ({
	height: `calc(var(--u) * ${size})`,
	left: `calc(50% - var(--u) * ${size / 2})`,
	position: "absolute" as const,
	top: `calc(50% - var(--u) * ${size / 2})`,
	width: `calc(var(--u) * ${size})`,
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

/** A side panel of the menu: a dark plate, its title and a darker inner box. */
function SidePanel({
	children,
	ctx,
	title,
}: Pick<ArtProps, "ctx"> & { children: ReactNode; title: string }) {
	return (
		<Plate className="hb-fill hb-sidepanel">
			<span style={at(10, 4)}>
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={TITLE_FACE}>
					{title}
				</FaceWords>
			</span>
			<span className="hb-sidepanel__inner">{children}</span>
		</Plate>
	);
}

/** EventPromo: "Featured" (#MMenu_Update) with an item from the Mann Co. Store. */
function Featured({ ctx }: ArtProps) {
	return (
		<SidePanel ctx={ctx} title="FEATURED">
			<span className="hb-stack hb-pad">
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.label}>
					Mann Co. Supply Crate Key
				</FaceWords>
				<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.small}>
					Used to open locked supply crates.
				</FaceWords>
				<span className="hb-price" style={{ background: CREDITS_GREEN }}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.small}>
						$2.49
					</FaceWords>
				</span>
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
];

/** FriendsContainer: "FRIENDS" (#TF_Competitive_Friends) and who is online. */
function Friends({ ctx }: ArtProps) {
	return (
		<SidePanel ctx={ctx} title="FRIENDS">
			<span className="hb-friends hb-pad">
				{FRIENDS.map(([index, cls]) => (
					<span className="hb-row" key={index}>
						<span className="hb-img hb-img--avatar">
							<Picture name={`portrait/${classFile(cls, "blu")}`} />
						</span>
						<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.label}>
							{PLAYERS[index]}
						</FaceWords>
					</span>
				))}
			</span>
		</SidePanel>
	);
}

/**
 * RankPanel, as CPvPRankPanel fills it (pvprankpanel.res): a plate with the
 * casual badge at its left (the RankModelPanel's 12v12 badge, drawn flat),
 * your name, your level, the xp bar and the xp under it.
 */
function Rank({ ctx }: ArtProps) {
	return (
		<span className="hb-fill">
			<Plate style={at(60, 20, 260, 60)}>
				<span style={at(65, 5)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.name}>
						{PLAYERS[0]}
					</FaceWords>
				</span>
				<span style={at(65, 22)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={FACES.label}>
						Level 42
					</FaceWords>
				</span>
				<span className="hb-xp" style={at(65, 38, 185, 7)}>
					<Bar colour={CREDITS_GREEN} fill={0.6} />
				</span>
				<span style={at(65, 47)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={XP_FACE}>
						Current: 21600 xp
					</FaceWords>
				</span>
				<span className="hb-xp-next" style={at(65, 47, 185)}>
					<FaceWords colour={TAN_LIGHT} ctx={ctx} face={XP_FACE}>
						22000 xp
					</FaceWords>
				</span>
			</Plate>
			<span style={at(54, 18, 76, 60)}>
				<Picture name="badge-casual" />
			</span>
		</span>
	);
}

export const MENU_ART: ArtTable = {
	"menu:achievements": glyphButton("achievements"),
	"menu:advanced": glyphButton("options", "+"),
	"menu:character": Character,
	"menu:chatToggle": () => (
		<MenuButton
			background="transparent"
			glyph="chat"
			glyphStyle={centredGlyph(20)}
		/>
	),
	"menu:coach": glyphButton("commentary"),
	"menu:commentary": glyphButton("forums"),
	"menu:event": Featured,
	"menu:forums": glyphButton("tutorial"),
	"menu:friends": Friends,
	"menu:items": labelButton("items", "ITEMS"),
	"menu:newsButton": roundButton("motd"),
	"menu:notificationsButton": roundButton("alert"),
	"menu:play": FindAGame,
	"menu:questsButton": roundButton("quests-pda"),
	"menu:quit": () => (
		<MenuButton background={QUIT} glyph="quit" glyphStyle={centredGlyph(14)} />
	),
	"menu:rank": Rank,
	"menu:replay": glyphButton("tv"),
	"menu:reportBug": glyphButton("bug"),
	"menu:settings": glyphButton("options"),
	"menu:store": labelButton("store", "SHOP"),
	"menu:streamsButton": roundButton("streaming"),
	"menu:workshop": glyphButton("steamworkshop"),
};
