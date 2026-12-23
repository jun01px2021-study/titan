"use client";

// The one in-game preview of an item, the same in the hover card, the shop
// dialog, the inventory inspect window and the market item page: the sound
// player, the chat box, the text item in its game spot, a merc running with
// the trail or wearing the emote or AFK sprite, a title above your character,
// a robot head's own model, or an Unusual copy's effect, as itemPreviewKind
// decides. Kinds with no preview render nothing, and their places show the
// normal picture and no Preview button.
import {
	buildingTitleText,
	isBuildingTitleItemType,
} from "@hype/contracts/building-titles";
import { shownColourSpec } from "@hype/contracts/item-paint";
import { TITLE_SIZE_NORMAL } from "@hype/contracts/title-size";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";

import { plainText } from "@/components/name-tags/coloured-text";
import { itemSound } from "@/lib/item-sounds";
import { itemImageUrl } from "@/lib/items";

import { paintFirstColour, shownWords } from "../../paint/paint-look";
import { EffectPreview } from "../effect-preview";
import { ChatPreview } from "./chat-preview";
import { itemPreviewKind, soundWhen } from "./item-preview-kind";
import { type PreviewItem, previewNameColor } from "./preview-data";
import { SoundPreview } from "./sound-preview";
import { SpritePreview } from "./sprite-preview";
import { useMissingSound } from "./use-missing-sound";

const SiteLookPreview = dynamic(() =>
	import("./site-look-preview").then((m) => m.SiteLookPreview)
);

const SizedTitle = dynamic(() =>
	import("../../title-size/sized-title").then((m) => m.SizedTitle)
);

const TitleOverBuilding = dynamic(() =>
	import("../../workshop/designer/game-scenes").then((m) => m.TitleOverBuilding)
);

const UnusualBackdrop = dynamic(() =>
	import("./unusual-backdrop").then((m) => m.UnusualBackdrop)
);

const UnusualPicture = dynamic(() =>
	import("./unusual-picture").then((m) => m.UnusualPicture)
);

// The 3D head: loaded when its preview opens.
const RobotHeadStage = dynamic(
	() => import("./robot-head-stage").then((m) => m.RobotHeadStage),
	{ loading: () => <div className="tf2-skin-stage" />, ssr: false }
);

/** The game's dark panel the full previews sit on, in both site themes. */
const PANEL = "rounded-lg bg-[#2a241e] p-3 text-[#fbeccb]";

/** The effect of an Unusual copy, to go behind a title's words. */
const effectOf = ({ unusual }: PreviewItem) =>
	unusual ? <UnusualBackdrop effectId={unusual.id} /> : null;

/** A title above your character, in its colour and at its size (#1676). */
function TitlePreview({
	item,
	className,
}: {
	item: PreviewItem;
	className?: string;
}) {
	const title = (
		<SizedTitle
			effect={effectOf(item)}
			percent={item.titleSize?.percent ?? TITLE_SIZE_NORMAL}
			spec={shownColourSpec(item)}
			words={shownWords(item.name)}
		/>
	);
	return className ? <div className={className}>{title}</div> : title;
}

/** An Unusual copy of a kind without a preview of its own (#1727). */
function UnusualPreview({
	item,
	className,
}: {
	item: PreviewItem;
	className?: string;
}) {
	if (isBuildingTitleItemType(item.type)) {
		const title = (
			<TitleOverBuilding
				color={paintFirstColour(shownColourSpec(item))}
				effect={effectOf(item)}
				words={buildingTitleText(plainText(item.name))}
			/>
		);
		return className ? <div className={className}>{title}</div> : title;
	}
	return item.unusual ? (
		<UnusualPicture
			className={className}
			effect={item.unusual}
			image={item.image}
			name={plainText(item.name)}
		/>
	) : null;
}

/** A 3D effect item, such as a custom taunt, with an Unusual copy's effect. */
function EffectItemPreview({
	item,
	className,
}: {
	item: PreviewItem;
	className?: string;
}) {
	const effect = (
		<EffectPreview
			item={{ fn: item.function, type: item.type }}
			unusual={item.unusual?.id}
		/>
	);
	return className ? <div className={className}>{effect}</div> : effect;
}

/**
 * A robot head as the game's own model. The hover card's picture is already
 * this model: moving over an inventory never loads 3D.
 */
function HeadPreview({
	item,
	compact,
	className,
}: {
	item: PreviewItem;
	compact: boolean;
	className?: string;
}) {
	return compact ? null : (
		<RobotHeadStage
			className={className}
			image={item.image}
			name={plainText(item.name)}
		/>
	);
}

/**
 * The preview of an item whose fields are already filled (useItemPreview).
 * `compact` is the hover card's: no panel of its own and no extra lines.
 */
export function ItemPreview({
	item,
	compact = false,
	accent,
	className,
}: {
	item: PreviewItem;
	compact?: boolean;
	/** Colour of a sound's played part; the quality colour by default. */
	accent?: string;
	className?: string;
}) {
	const missing = useMissingSound(itemSound(item.type, item.function));
	const kind = item.tf2 || missing ? "none" : itemPreviewKind(item);
	if (kind === "sound") {
		const sound = itemSound(item.type, item.function);
		if (!sound) {
			return null;
		}
		const player = (
			<SoundPreview
				accent={accent ?? previewNameColor(item)}
				name={plainText(item.name)}
				sound={sound}
			/>
		);
		if (compact) {
			return player;
		}
		const when = soundWhen(item.type);
		return (
			<div className={cn(PANEL, "grid gap-2", className)}>
				{player}
				{when ? <p className="text-[#a59a86] text-xs">{when}</p> : null}
			</div>
		);
	}
	if (kind === "chat") {
		return compact ? (
			<ChatPreview item={item} />
		) : (
			<div className={cn(PANEL, className)}>
				<ChatPreview item={item} />
			</div>
		);
	}
	if (kind === "trail" || kind === "emote" || kind === "afk") {
		return (
			<SpritePreview
				className={className}
				compact={compact}
				kind={kind}
				name={plainText(item.name)}
				sprite={itemImageUrl(item.image)}
				unusual={item.unusual}
			/>
		);
	}
	if (kind === "site") {
		return (
			<SiteLookPreview
				className={className}
				compact={compact}
				fn={item.function}
			/>
		);
	}
	if (kind === "title") {
		return <TitlePreview className={className} item={item} />;
	}
	if (kind === "unusual") {
		return <UnusualPreview className={className} item={item} />;
	}
	if (kind === "model") {
		return <HeadPreview className={className} compact={compact} item={item} />;
	}
	if (kind === "effect") {
		return <EffectItemPreview className={className} item={item} />;
	}
	return null;
}
