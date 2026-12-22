// The item sounds whose file does not exist (the /item-sounds route answered
// 404), found when a preview loads them. Every place that shows a sound
// player reads this, so an item without a file gets no player and no Preview
// button. Kept for the visit only: a file added later plays again. Its own
// small module: pages read it without loading the player.
const missing = new Set<string>();
const listeners = new Set<() => void>();

export const isSoundMissing = (url: string): boolean => missing.has(url);

export function markSoundMissing(url: string): void {
	if (missing.has(url)) {
		return;
	}
	missing.add(url);
	for (const listener of listeners) {
		listener();
	}
}

export function subscribeMissingSounds(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
