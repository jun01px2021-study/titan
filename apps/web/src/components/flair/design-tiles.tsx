"use client";

import type { ThemeLook } from "@hype/contracts/theme-look";

import { DesignThumb } from "@/components/flair/theme-scene";
import {
	useOwnDesigns,
	useWearSiteTheme,
} from "@/components/site-themes/use-wear-site-theme";

import { ChoiceTile } from "./look-tiles";

/**
 * The member's own designs in the website slot (#1947): a press wears one on
 * the whole website.
 */
export function DesignTiles({
	onDone,
	onTry,
	worn,
}: {
	onDone: () => void;
	/** The design pointed at; undefined when the pointer leaves. */
	onTry: (look: ThemeLook | undefined) => void;
	/** The id of the design worn there. */
	worn: string | undefined;
}) {
	const designs = useOwnDesigns();
	const { mutate } = useWearSiteTheme();
	return designs.map(({ id, look, name }) => (
		<ChoiceTile
			key={id}
			name={name}
			note="Your design"
			onClick={() => {
				mutate({ id, look });
				onDone();
			}}
			onTry={(on) => onTry(on ? look : undefined)}
			selected={id === worn}
		>
			<DesignThumb className="h-12 rounded-md" scene={look.scene} />
		</ChoiceTile>
	));
}
