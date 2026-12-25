"use client";

import type { OwnTheme } from "@hype/contracts/theme-look";

import {
	type OwnDesign,
	useOwnDesigns,
	useWearSiteTheme,
} from "@/components/site-themes/use-wear-site-theme";

import { CUSTOM_THEME, DESIGN_QUALITY, DesignPicture } from "./design-slot";
import { ChoiceTile } from "./look-tiles";
import { useMyFlair } from "./use-my-flair";

/** The saved designs, and the worn one also where the list does not have it. */
export const listedDesigns = (
	designs: readonly OwnDesign[],
	worn: OwnTheme | undefined
): readonly OwnDesign[] =>
	!worn || designs.some(({ id }) => id === worn.id)
		? designs
		: [{ ...worn, name: CUSTOM_THEME }, ...designs];

/**
 * The member's own designs in a theme slot: a press wears one on the profile
 * (#2009) or on the whole website (#1947).
 */
export function DesignTiles({
	kind,
	onDone,
	onTry,
	worn,
}: {
	kind: "siteTheme" | "theme";
	onDone: () => void;
	/** The design pointed at; undefined when the pointer leaves. */
	onTry: (design: OwnTheme | undefined) => void;
	/** The design worn there. */
	worn: OwnTheme | undefined;
}) {
	const designs = listedDesigns(useOwnDesigns(), worn);
	const site = useWearSiteTheme();
	const { wearOwn } = useMyFlair();
	const wear = (design: OwnTheme) =>
		kind === "theme" ? wearOwn.mutate(design) : site.mutate(design);
	return designs.map(({ id, look, name }) => (
		<ChoiceTile
			key={id}
			name={name}
			note={name === CUSTOM_THEME ? undefined : CUSTOM_THEME}
			onClick={() => {
				if (id !== worn?.id) {
					wear({ id, look });
				}
				onDone();
			}}
			onTry={(on) => onTry(on ? { id, look } : undefined)}
			quality={DESIGN_QUALITY}
			selected={id === worn?.id}
		>
			<DesignPicture look={look} />
		</ChoiceTile>
	));
}
