"use client";

import { useSyncExternalStore } from "react";

import { useSeason } from "@/hooks/use-seasonal-theme";
import { useMusicSetting } from "./music-setting";
import {
	musicHosted,
	pauseMusic,
	playMusic,
	subscribeMusicHost,
} from "./player";

/** The switch while the Christmas season is on, else null. Turning it on
    plays at once: the press itself lets the page make sound. Used by the
    settings row (./music-setting-row) and the menus' display switches
    (components/site/display-switches.tsx, #1218). */
export function useMusicToggle() {
	const season = useSeason();
	const [on, setOn] = useMusicSetting();
	const hosted = useSyncExternalStore(
		subscribeMusicHost,
		musicHosted,
		() => false
	);
	if (season !== "christmas" || !hosted) {
		return null;
	}
	const set = (next: boolean) => {
		setOn(next);
		if (next) {
			playMusic();
		} else {
			pauseMusic();
		}
	};
	return { on, set, title: on ? "Turn music off" : "Turn music on" };
}
