// The animation a merc's act plays: one of TF2's clips, or several one after
// the other as one little story (a joke, then the laugh about it).

import type * as Three from "three";

import { type ClipLibrary, holdsWeapon } from "./clips";

/** An act as a page asks for it: clips by name. */
export interface ActClips {
	/** One of TF2's animations by name ("kazotsky_kick"), or a dance file by its
	 * address (dance-file.ts), or some to play in this order. */
	clip: string | readonly string[];
	/** Plays only the first of the clips the class has, not all in a row. */
	first?: boolean;
	/** Held at this moment, from 0 to 1 of its length, instead of played. */
	hold?: number;
	/** For the clip of a taunt item (@hype/tf-equipped): TF2 puts the weapon away
	 * in all of those, the camera stands back for raised arms and kicks, and a
	 * stage that holds still shows a moment of it. */
	taunt?: boolean;
}

/** The clip of an act, loaded, and joined when it is more than one. */
export interface LoadedAct {
	/** Whether TF2 shows the weapon in his hands in it. */
	armed: boolean;
	clip: Three.AnimationClip;
}

/** Seconds in which he moves from the end of one clip into the next. */
const JOIN = 0.35;

/** Fractions of a second that count as the same key. */
const SAME = 1e-3;

interface Keys {
	size: number;
	times: number[];
	values: number[];
}

function addKey(keys: Keys, time: number, value: readonly number[]) {
	keys.times.push(time);
	keys.values.push(...value);
}

/**
 * One clip of these in a row. Between two, and from the last back to the
 * first, each bone turns straight from where one ends to where the next
 * begins, so the whole repeats without a jump.
 */
export function joinClips(
	THREE: typeof Three,
	clips: readonly Three.AnimationClip[]
): Three.AnimationClip {
	const bones = new Map<string, Keys>();
	let start = 0;
	for (const clip of clips) {
		for (const track of clip.tracks) {
			const size = track.getValueSize();
			const keys = bones.get(track.name) ?? { size, times: [], values: [] };
			bones.set(track.name, keys);
			for (let at = 0; at < track.times.length; at += 1) {
				const value = track.values.slice(at * size, (at + 1) * size);
				addKey(keys, start + (track.times[at] ?? 0), Array.from(value));
			}
			// A bone that holds still has one key: it holds to the clip's end.
			const end = start + clip.duration;
			if ((keys.times.at(-1) ?? 0) < end - SAME) {
				addKey(keys, end, keys.values.slice(-size));
			}
		}
		start += clip.duration + JOIN;
	}
	const tracks = [...bones].map(([name, keys]) => {
		addKey(keys, start, keys.values.slice(0, keys.size));
		const Track = name.endsWith(".quaternion")
			? THREE.QuaternionKeyframeTrack
			: THREE.VectorKeyframeTrack;
		return new Track(name, keys.times, keys.values);
	});
	const joined = clips.map((clip) => clip.name).join("+");
	return new THREE.AnimationClip(joined, start, tracks);
}

/** What a class plays for an act; null if it has none of the clips. */
export async function actClip(
	THREE: typeof Three,
	library: ClipLibrary,
	cls: string,
	act: ActClips
): Promise<LoadedAct | null> {
	const names = typeof act.clip === "string" ? [act.clip] : act.clip;
	const all = await Promise.all(names.map((name) => library.clip(cls, name)));
	const has = all.filter((entry) => entry !== null);
	const found = act.first ? has.slice(0, 1) : has;
	const [first] = found;
	if (!first) {
		return null;
	}
	return {
		armed: found.every(({ info }) => holdsWeapon(cls, info)),
		clip:
			found.length === 1
				? first.clip
				: joinClips(
						THREE,
						found.map((entry) => entry.clip)
					),
	};
}
