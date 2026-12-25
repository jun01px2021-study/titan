"use client";

import type { LookMotion as Film } from "@hype/contracts/avatar-look";
import { useEffect, useState } from "react";

import type { FlairContext } from "./flair-model";
import { sheetStyle } from "./sheet-style";
import { useAvatarMotion, useMovingMark } from "./use-avatar-motion";

/** The address of a picture, once it can be shown at once. */
async function loaded(address: string): Promise<string> {
	const image = new Image();
	image.src = address;
	await image.decode();
	return address;
}

/**
 * A Titan 3D avatar in the pose its player wears (#1969), moving: the film
 * their browser made once, played by the stylesheet over the still beside it.
 * It loads and plays only on screen, everywhere an avatar shows (#1996): the
 * small sheet in a list, the full one on a profile. With reduced motion or low
 * performance mode the still stays.
 */
export function LookMotion({
	context,
	motion: { frames, ms, sheet, small },
}: {
	context: FlairContext;
	motion: Film;
}) {
	const { plays, ref } = useAvatarMotion<HTMLSpanElement>(context);
	const [film, setFilm] = useState<string | null>(null);
	useMovingMark(ref, film !== null);
	const first = context === "list" && small ? small : sheet;
	useEffect(() => {
		if (!plays) {
			return;
		}
		let gone = false;
		loaded(first)
			// An avatar from before the small sheets has none yet.
			.catch(() => (first === sheet ? null : loaded(sheet)))
			.then((address) => {
				if (!gone) {
					setFilm(address);
				}
			})
			// The sheet or the connection is gone: the still stays.
			.catch(() => undefined);
		return () => {
			gone = true;
			setFilm(null);
		};
	}, [first, plays, sheet]);
	return (
		<span
			aria-hidden="true"
			className="look-motion"
			data-playing={film ? "" : undefined}
			ref={ref}
			style={film ? sheetStyle(film, frames, ms) : undefined}
		/>
	);
}
