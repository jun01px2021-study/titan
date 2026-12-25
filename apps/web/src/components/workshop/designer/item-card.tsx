"use client";

import { isDeathRagdollLook } from "@hype/contracts/death-ragdolls";
import type { DesignerKind } from "@hype/contracts/workshop-designer";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";

import { shownText } from "@/components/items/effect-art";
import { GeneratedItemArt } from "@/components/items/generated-art";
import { itemFrame, QualityDot } from "@/components/items/item-image";
import { PaintCanArt } from "@/components/items/paint-can-art";
import { SiteLookArt } from "@/components/items/site-look-art";
import { TextPropArt, textPropOf } from "@/components/items/text-prop-art";
import { qualityColor } from "@/lib/items";
import { qualityTextColor } from "@/lib/name-color";

import { RARITIES } from "../types";
import { RagdollPicture } from "./ragdoll-picture";

/** The item's picture, for the kinds that are not drawn on a text prop. */
function CardArt({
	artColor,
	kind,
	look,
	picture,
	quality,
	shown,
}: {
	artColor: string;
	kind: DesignerKind;
	look: string;
	picture: string;
	quality: string;
	shown: string;
}) {
	if (kind.art === "paint-can") {
		return <PaintCanArt fn={artColor} name={shown} />;
	}
	if (kind.art === "ragdoll") {
		return isDeathRagdollLook(look) ? (
			<RagdollPicture
				alt={shown}
				className="size-full object-contain"
				look={look}
			/>
		) : null;
	}
	if (kind.art === "picture") {
		return picture ? (
			// biome-ignore lint/performance/noImgElement: an upload of the player (no next/image loader)
			<img
				alt={shown}
				className="size-full object-contain"
				height={160}
				src={picture}
				width={160}
			/>
		) : null;
	}
	if (kind.art === "site-look") {
		return <SiteLookArt id={look} name={shown} />;
	}
	return (
		<GeneratedItemArt
			color={artColor}
			kind={kind.art}
			name={shown}
			qualityColor={qualityColor(quality)}
		/>
	);
}

/**
 * The item as it will sit in a backpack: the quality frame, the art the
 * site draws for this kind of item (from its own name, text and colours),
 * its name and kind.
 */
export function DesignItemCard({
	artColor,
	className,
	kind,
	look = "",
	name,
	picture = "",
	quality,
	text,
}: {
	/** One hex, `red,blu` for a Name Dye, or a Title's gradient spec. */
	artColor: string;
	className?: string;
	kind: DesignerKind;
	/** A Death Ragdoll's look, or the id of a look of the website. */
	look?: string;
	name: string;
	/** Address of the picture of a Trail, an Emote or a Badge. */
	picture?: string;
	quality: string;
	/** The line of a text kind: it is written on the item's picture. */
	text: string;
}) {
	const shown = name || kind.label;
	const prop = kind.text ? textPropOf(kind.itemType, quality) : null;
	return (
		<div
			className={cn(
				"item-frame flex w-full max-w-56 flex-col gap-2 rounded-xl bg-card p-3",
				className
			)}
			{...itemFrame(quality)}
		>
			<div className="mx-auto aspect-square w-full max-w-40">
				{prop ? (
					<TextPropArt
						color={`#${artColor}`}
						label={shown}
						prop={prop}
						text={shownText(text)}
					/>
				) : (
					<CardArt
						artColor={artColor}
						kind={kind}
						look={look}
						picture={picture}
						quality={quality}
						shown={shown}
					/>
				)}
			</div>
			<div className="min-w-0 space-y-0.5">
				<p
					className="truncate font-semibold text-sm"
					style={{ color: qualityTextColor(quality) }}
				>
					{shown}
				</p>
				<p className="flex items-center gap-1.5 text-muted-foreground text-xs">
					<QualityDot quality={quality} />
					{quality} {kind.label}
				</p>
			</div>
		</div>
	);
}

/** The item's quality: the ten the workshop offers, in their real colours. */
export function QualityPicker({
	onChange,
	value,
}: {
	onChange: (quality: string) => void;
	value: string;
}) {
	return (
		<fieldset className="grid gap-2">
			<legend className="mb-2 font-medium text-sm">Quality</legend>
			<div className="flex flex-wrap gap-1.5">
				{RARITIES.map((quality) => (
					<button
						aria-pressed={quality === value}
						className={cn(
							"flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring",
							quality === value
								? "bg-tint-strong font-medium"
								: "bg-tint text-muted-foreground hover:bg-tint-strong"
						)}
						key={quality}
						onClick={() => onChange(quality)}
						type="button"
					>
						<QualityDot quality={quality} />
						{quality}
						{quality === value ? (
							<CheckIcon aria-hidden className="size-3.5" />
						) : null}
					</button>
				))}
			</div>
		</fieldset>
	);
}
