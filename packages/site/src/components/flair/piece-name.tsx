"use client";

import type { NamePiece } from "@hype/contracts/flair-piece";
import {
	SITE_FONT,
	themeFontFamily,
	themeFontHref,
} from "@hype/contracts/theme-lettering";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useState } from "react";

import { useOnScreen } from "@/hooks/use-on-screen";

import { FontSheet } from "./font-sheet";
import { nameVars } from "./piece-model";

/**
 * A name in a style a player designed (#1630). The font loads once the name
 * has been on screen, so a long list of players does not fetch them all.
 */
export function PieceName({
	children,
	piece,
}: {
	children: ReactNode;
	piece: NamePiece;
}) {
	const { font, move } = piece;
	const moves = move !== "none";
	const own = font !== SITE_FONT;
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>(moves || own);
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		if (onScreen) {
			setSeen(true);
		}
	}, [onScreen]);
	return (
		<>
			{own && seen ? <FontSheet href={themeFontHref(font)} /> : null}
			<span
				className={cn(
					"flair-name flair-name--piece",
					moves && `flair-anim flair-name--piece-${move}`
				)}
				data-still={moves && !onScreen ? "" : undefined}
				ref={ref}
				style={nameVars(piece, own ? themeFontFamily(font) : null)}
			>
				{children}
			</span>
		</>
	);
}
