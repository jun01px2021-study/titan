// One panel drawn the way the game draws it: a drawing of its own when TF2
// draws it in code (the kill feed, the class buttons), else by how it paints:
// a label in its scheme font and colour, a progress bar, the picture TF2's
// file names (a plain shape where it names none), or a plain fill.

import type { PanelDef, ScreenId } from "@hype/tf-hud";
import type { TfClass } from "@hype/tf-stage";
import type { CSSProperties } from "react";

import type { BoardPanel } from "@/lib/tf2/hud/frames";
import { panelKey } from "@/lib/tf2/hud/layout";
import type { PreviewState } from "@/lib/tf2/hud/moment";
import { panelColour, pictureColour, units } from "@/lib/tf2/hud/paint";
import { classFile, panelPicture } from "@/lib/tf2/hud/pictures";
import { barFill, isBar } from "@/lib/tf2/hud/samples";
import { rgbaColour } from "@/lib/tf2/hud/scheme";

import { CLASS_ART } from "./class-art";
import type { ArtProps } from "./context";
import { GAME_ART } from "./game-art";
import { Bar, Coin } from "./kit";
import { MENU_ART } from "./menu-art";
import { MVM_ART } from "./mvm-art";
import { MVM_STATUS_ART } from "./mvm-status-art";
import { Picture } from "./pictures";
import { ROUND_ART } from "./round-art";
import { SCREEN_ART } from "./screen-art";
import { SELECT_ART } from "./select-art";
import { PanelText } from "./text";

const ART = {
	...GAME_ART,
	...SCREEN_ART,
	...ROUND_ART,
	...SELECT_ART,
	...MENU_ART,
	...CLASS_ART,
	...MVM_ART,
	...MVM_STATUS_ART,
};

type Shape = "avatar" | "coin" | "line" | "plate";

const SHAPES: Readonly<Record<string, Shape>> = {
	divider: "line",
	footerLine: "line",
	line: "line",
	line2: "line",
	you: "coin",
};

const AVATAR = /avatar|leader/i;
const PLACE = /\d/;
const RED_AVATAR = /red/i;

/** The winning team's top players, in the order the samples name their classes. */
const TOP_CLASSES: readonly TfClass[] = ["scout", "soldier", "medic"];

/**
 * A Steam avatar stands in as the player's class portrait: the killer is a
 * RED Soldier, the win panel's top players BLU's Scout, Soldier and Medic.
 */
function avatarPortrait(screen: ScreenId, def: PanelDef): string {
	if (screen === "freezecam") {
		return `portrait/${classFile("soldier", "red")}`;
	}
	if (screen === "scores") {
		return RED_AVATAR.test(def.id)
			? `portrait/${classFile("soldier", "red")}`
			: `portrait/${classFile("scout", "blu")}`;
	}
	const place = Number(PLACE.exec(def.id)?.[0] ?? 1);
	const cls = TOP_CLASSES[(place - 1) % TOP_CLASSES.length] ?? "scout";
	return `portrait/${classFile(cls, "blu")}`;
}

function shapeOf(def: PanelDef): Shape {
	if (AVATAR.test(def.id)) {
		return "avatar";
	}
	return SHAPES[def.id] ?? "plate";
}

/** An image panel: the picture TF2's file names, else the shape of what the game fills in. */
function PanelImage({
	colour,
	panel,
	screen,
	state,
	tint,
}: {
	colour?: string;
	panel: BoardPanel;
	screen: ScreenId;
	state: PreviewState;
	/** The colour the layout sets, over a picture's own. */
	tint?: string;
}) {
	const picture = panelPicture(panel, state.cls);
	if (picture) {
		return <Picture colour={tint} name={picture} />;
	}
	const { def } = panel;
	const shape = shapeOf(def);
	const style = colour ? { color: colour } : undefined;
	if (shape === "coin") {
		return (
			<span className="hb-img hb-img--coin" style={style}>
				<Coin cls={state.cls} />
			</span>
		);
	}
	if (shape === "avatar") {
		return (
			<span className="hb-img hb-img--avatar">
				<Picture name={avatarPortrait(screen, def)} />
			</span>
		);
	}
	return <i className={`hb-img hb-img--${shape}`} style={style} />;
}

/** An element or a part, drawn by its own drawing or by how it paints. */
export function PanelBody(props: ArtProps) {
	const { ctx, element, panel } = props;
	const part = panel === element ? undefined : panel.def.id;
	const Art = ART[panelKey(ctx.screen, element.def.id, part)];
	if (Art) {
		return <Art {...props} />;
	}
	const colour = panelColour(panel, ctx.layout, ctx.state);
	if (isBar(panel.def)) {
		return <Bar colour={colour} fill={barFill(element.def.id, ctx.state)} />;
	}
	switch (panel.def.paint) {
		case "text":
			return <PanelText {...props} />;
		case "image":
			return (
				<PanelImage
					colour={colour}
					panel={panel}
					screen={ctx.screen}
					state={ctx.state}
					tint={pictureColour(panel, ctx.layout, ctx.state)}
				/>
			);
		case "fill": {
			// A plain panel fills with its bgcolor_override, unless restyled.
			const fill = panel.style?.colour
				? colour
				: (rgbaColour(panel.defaults?.background) ?? colour);
			return (
				<i
					className="hb-img hb-img--fill"
					style={fill ? { color: fill } : undefined}
				/>
			);
		}
		default:
			return null;
	}
}

/** Where a panel sits inside its parent box, in TF2's units. */
export function boxStyle(
	panel: BoardPanel,
	parent?: BoardPanel
): CSSProperties {
	const left = panel.frame.left - (parent?.frame.left ?? 0);
	const top = panel.frame.top - (parent?.frame.top ?? 0);
	return {
		height: units(panel.frame.tall),
		left: units(left),
		top: units(top),
		width: units(panel.frame.wide),
	};
}
