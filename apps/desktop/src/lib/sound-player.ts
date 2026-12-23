// Listening to a sound before it goes into TF2: one plays at a time, at the
// volume of the sounds page.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { setSoundsView, soundsView } from "./sounds-view";
import { errorMessage } from "./tauri";

export interface Listening {
	id: string;
	/** Not heard yet: it is still being fetched. */
	loading: boolean;
}

/** An address, or how to get one. */
export type SoundSource = string | (() => Promise<string>);

let now: Listening | null = null;
let audio: HTMLAudioElement | null = null;
/** Goes up with each start and stop, so a late answer knows it is late. */
let turn = 0;
const watchers = new Set<() => void>();

function show(next: Listening | null) {
	now = next;
	for (const notify of watchers) {
		notify();
	}
}

const level = () => soundsView().volume / 100;

export function stopListening() {
	turn += 1;
	audio?.pause();
	audio = null;
	if (now) {
		show(null);
	}
}

export async function listen(id: string, source: SoundSource) {
	stopListening();
	const mine = turn;
	show({ id, loading: true });
	const failed = (error: unknown) => {
		// Stopped, or another one plays by now.
		if (mine !== turn) {
			return;
		}
		stopListening();
		const { code } = (error ?? {}) as { code?: unknown };
		toast.error(
			typeof code === "string"
				? errorMessage(error)
				: "This sound didn't play. Check your internet and try again."
		);
	};
	try {
		const url = typeof source === "string" ? source : await source();
		if (mine !== turn) {
			return;
		}
		const next = new Audio(url);
		next.volume = level();
		next.addEventListener("ended", () => {
			if (mine === turn) {
				stopListening();
			}
		});
		next.addEventListener("error", () => failed(next.error?.message));
		audio = next;
		await next.play();
		if (mine === turn) {
			show({ id, loading: false });
		}
	} catch (error) {
		failed(error);
	}
}

/** The one that plays gets louder or quieter at once. */
export function setListeningVolume(volume: number) {
	setSoundsView({ volume });
	if (audio) {
		audio.volume = level();
	}
}

const subscribe = (notify: () => void) => {
	watchers.add(notify);
	return () => {
		watchers.delete(notify);
	};
};

/** What plays, or null. */
export const useListening = () => useSyncExternalStore(subscribe, () => now);
