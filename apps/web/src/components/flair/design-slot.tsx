"use client";

import type { FlairKind, FlairLoadout } from "@hype/contracts/flair-catalog";
import type { OwnTheme, ThemeLook } from "@hype/contracts/theme-look";
import { PaletteIcon } from "lucide-react";

import { ownThemeColours } from "@/components/flair/own-theme";
import { DesignThumb } from "@/components/flair/theme-scene";
import { useOwnDesigns } from "@/components/site-themes/use-wear-site-theme";

import { SlotTile } from "./look-tiles";

/** What a player's own design is called beside its name. */
export const CUSTOM_THEME = "Custom theme";
/** The frame of its tile: a design has no quality of its own. */
export const DESIGN_QUALITY = "Unique";

/** The player's own design in a theme slot (#1783, #1947). */
export const designIn = (
	equipped: FlairLoadout,
	kind: FlairKind
): OwnTheme | undefined => {
	if (kind === "siteTheme") {
		return equipped.siteOwn;
	}
	return kind === "theme" ? equipped.own : undefined;
};

/**
 * Whether the Theme designer opens with the design in this slot: it takes the
 * one on the profile first (theme-designer/worn-places.ts, lastUsed).
 */
export const opensInDesigner = (
	equipped: FlairLoadout,
	kind: FlairKind
): boolean => {
	const design = designIn(equipped, kind);
	return (
		design !== undefined && design.id === (equipped.own ?? equipped.siteOwn)?.id
	);
};

/**
 * A design as the picture of a tile (#2009): its scene over its page colour, so
 * the box is never blank, and a palette in the colours of its buttons.
 */
export function DesignPicture({ look }: { look: ThemeLook }) {
	return (
		<span
			className="relative block h-12 w-full overflow-hidden rounded-md bg-(--day-page) dark:bg-(--night-page)"
			style={ownThemeColours(look)}
		>
			<DesignThumb className="size-full" scene={look.scene} />
			<span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-(--day-button) text-(--day-onbutton) ring-(--day-card) ring-2 dark:bg-(--night-button) dark:text-(--night-onbutton) dark:ring-(--night-card)">
				<PaletteIcon aria-hidden="true" className="size-3" />
			</span>
		</span>
	);
}

/** A theme slot with the player's own design in it. */
export function DesignSlotTile({
	design,
	label,
	onClick,
}: {
	design: OwnTheme;
	label: string;
	onClick: () => void;
}) {
	const name = useOwnDesigns().find(({ id }) => id === design.id)?.name;
	return (
		<SlotTile
			ariaLabel={`${label}: ${name ? `${CUSTOM_THEME}, ${name}` : CUSTOM_THEME}`}
			label={label}
			onClick={onClick}
			quality={DESIGN_QUALITY}
			tip="Press to edit it, change it or take it off."
		>
			<DesignPicture look={design.look} />
		</SlotTile>
	);
}
