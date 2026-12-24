"use client";

/** What the player hears and reads as the fight goes on: TF2's sounds, and the
 * words over the field when a wave starts or ends. */
import { useEffect, useRef, useState } from "react";

import { playTf2Sound, warmTf2Sounds } from "@/lib/tf2-sound-player";
import {
	changesBetween,
	type DefenceChanges,
	isNewRun,
} from "./defence-changes";
import type { DefenceView } from "./defence-loop";
import { createDefenceSounds, FIRST_SOUNDS, soundsOf } from "./defence-sounds";

export interface DefenceBanner {
	text: string;
	tone: "held" | "lost" | "wave";
}

const BANNER_MS = 2000;

function bannerOf(
	{ held, lost, started }: DefenceChanges,
	view: DefenceView
): DefenceBanner | null {
	if (lost) {
		return { text: "The barn is lost", tone: "lost" };
	}
	if (held) {
		return { text: `Wave ${view.held} held`, tone: "held" };
	}
	return started ? { text: `Wave ${view.wave}`, tone: "wave" } : null;
}

export function useDefenceMoments(view: DefenceView): DefenceBanner | null {
	const last = useRef<DefenceView | null>(null);
	const [hear] = useState(() => createDefenceSounds(playTf2Sound));
	const [banner, setBanner] = useState<DefenceBanner | null>(null);

	useEffect(() => warmTf2Sounds(FIRST_SOUNDS), []);

	useEffect(() => {
		const before = last.current;
		last.current = view;
		if (!before || before === view || isNewRun(before, view)) {
			return;
		}
		const changes = changesBetween(before, view);
		hear(soundsOf(changes, before, view), performance.now());
		const next = bannerOf(changes, view);
		if (next) {
			setBanner(next);
		}
	}, [hear, view]);

	useEffect(() => {
		// The last words stay until the field closes.
		if (!banner || banner.tone === "lost") {
			return;
		}
		const timer = setTimeout(() => setBanner(null), BANNER_MS);
		return () => clearTimeout(timer);
	}, [banner]);

	return banner;
}
