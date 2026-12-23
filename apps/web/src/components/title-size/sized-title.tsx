"use client";

import type { ReactNode } from "react";

import { ClassPortrait } from "@/components/servers/lobby/class-portrait";
import { useLobbyLook } from "@/components/servers/lobby/use-lobby-look";
import { TitleOverHead } from "@/components/workshop/designer/game-scenes";
import { useMe } from "@/hooks/use-me";

import { specGradient, specSolid } from "../paint/paint-look";

/**
 * A title above the viewer's own character (#1676): the class and team they
 * picked on the Play page, a Soldier before that. The figure stands 176px
 * tall for the 82 units of a player, so the 15px of a title at 100% are the
 * game's 7.5 units: what is seen here is the size it has in game.
 */
export function SizedTitle({
	effect,
	words,
	spec,
	percent,
}: {
	/** Its Unusual effect (UnusualBackdrop), behind the words. */
	effect?: ReactNode;
	words: string;
	/** Its colour or gradient: its paint, else its own. */
	spec: string;
	/** Percent of the normal size, 100 for a title nobody resized. */
	percent: number;
}) {
	const { data: me } = useMe();
	const { look } = useLobbyLook({
		fallback: "soldier",
		live: null,
		steamId: me?.user.steamId ?? null,
	});
	return (
		<TitleOverHead
			color={specSolid(spec) ?? "#FFFFFF"}
			effect={effect}
			figure={
				<ClassPortrait
					className="h-44 w-auto"
					team={look.team}
					tfClass={look.class}
				/>
			}
			gradient={specGradient(spec) ? spec : ""}
			size={percent}
			words={words}
		/>
	);
}
