"use client";

import type { DrawnEffect } from "@hype/contracts/drawn-effects";
import { useEffect, useState } from "react";

import { sheetStyle } from "./sheet-style";
import type { EffectFilm } from "./unusual-recorder";
import { useAvatarMotion, useMovingMark } from "./use-avatar-motion";

/**
 * A worn Unusual in motion over its still (unusual-art.tsx) on the small
 * avatar of a list (#1996). Nothing is drawn live: the browser films every
 * effect on the page once (unusual-recorder.ts), and all its wearers play that
 * one film. With reduced motion or low performance mode the still stays.
 */
export function UnusualFilm({ effect }: { effect: DrawnEffect | number }) {
	const { plays, ref } = useAvatarMotion<HTMLSpanElement>("list");
	const [film, setFilm] = useState<EffectFilm | null>(null);
	useMovingMark(ref, film !== null);
	useEffect(() => {
		if (!plays) {
			return;
		}
		let gone = false;
		let leave: (() => void) | null = null;
		import("./unusual-recorder")
			.then(({ watchFilm }) => {
				if (!gone) {
					leave = watchFilm(effect, setFilm);
				}
			})
			.catch(() => undefined);
		return () => {
			gone = true;
			leave?.();
			setFilm(null);
		};
	}, [effect, plays]);
	return (
		<span
			className="unusual-film"
			data-playing={film ? "" : undefined}
			ref={ref}
			style={film ? sheetStyle(film.address, film.frames, film.ms) : undefined}
		/>
	);
}
