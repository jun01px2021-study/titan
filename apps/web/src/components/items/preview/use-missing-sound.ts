"use client";

import { useSyncExternalStore } from "react";

import {
	isSoundMissing,
	subscribeMissingSounds,
} from "@/lib/audio/missing-sounds";
import type { ItemSound } from "@/lib/item-sounds";

const never = () => false;

/**
 * Whether a sound turned out to have no file: its item then gets no player.
 * A voice pack is never hidden for one missing line.
 */
export function useMissingSound(sound: ItemSound | null): boolean {
	const url = sound && !sound.clips ? sound.url : null;
	return useSyncExternalStore(
		subscribeMissingSounds,
		() => url !== null && isSoundMissing(url),
		never
	);
}
