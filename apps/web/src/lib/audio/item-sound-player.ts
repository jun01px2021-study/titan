// The one player behind every sound item preview and every Workshop sound
// (workshop/designer/use-audio.ts, #2018): a page plays at most one of them
// at a time, so pressing play on a second one stops the first.
// Sounds are fetched once, decoded with Web Audio (duration and waveform come
// from the decoded samples) and kept for the rest of the visit. Everything
// plays through one gain node at the saved preview volume
// (item-sound-volume.ts), and a playing sound can jump to any second of it.

import { gainOf, soundVolume, subscribeSoundVolume } from "./item-sound-volume";
import { markSoundMissing } from "./missing-sounds";

export interface LoadedSound {
	buffer: AudioBuffer;
	duration: number;
	/** 0..1 loudness of each waveform bar. */
	peaks: Float32Array;
}

export interface PlayerState {
	/** Seconds into the sound it started from at `startedAt`. */
	offset: number;
	/** URL (or a clip's own key) of the sound that plays now, else null. */
	playing: string | null;
	/** `AudioContext.currentTime` when it started, or last jumped. */
	startedAt: number;
}

export const WAVEFORM_BARS = 48;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let source: AudioBufferSourceNode | null = null;
const IDLE: PlayerState = { offset: 0, playing: null, startedAt: 0 };
let state: PlayerState = IDLE;
/** Bumped by every stop: a play that finishes loading late checks it. */
let ticket = 0;
/** The sound last asked for: it plays, or is about to. */
let wanted: string | null = null;
const listeners = new Set<() => void>();
const loads = new Map<string, Promise<LoadedSound>>();

type AudioContextCtor = new () => AudioContext;

/** One AudioContext for the page (browsers cap how many a tab may open). */
export function audioContext(): AudioContext | null {
	if (context) {
		return context;
	}
	const scope = globalThis as unknown as {
		AudioContext?: AudioContextCtor;
		webkitAudioContext?: AudioContextCtor;
	};
	const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
	context = Ctor ? new Ctor() : null;
	return context;
}

function setState(next: PlayerState) {
	state = next;
	for (const listener of listeners) {
		listener();
	}
}

export function subscribePlayer(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export const playerSnapshot = (): PlayerState => state;

export const playerServerSnapshot = (): PlayerState => IDLE;

/** A second to play from: inside the sound, 0 for anything that is not a time. */
export function clampTime(seconds: number, duration: number): number {
	if (!(Number.isFinite(seconds) && Number.isFinite(duration))) {
		return 0;
	}
	return Math.min(Math.max(0, duration), Math.max(0, seconds));
}

/** Seconds into a sound that started from `offset` at `startedAt`. */
export const timeAt = (now: number, playing: PlayerState): number =>
	playing.playing ? playing.offset + Math.max(0, now - playing.startedAt) : 0;

/** Seconds into the sound that plays now (a loop starts over). */
export function playerTime(): number {
	const at = context ? timeAt(context.currentTime, state) : 0;
	const length = source?.buffer?.duration;
	if (!length) {
		return at;
	}
	return source?.loop ? at % length : Math.min(at, length);
}

/** The one gain node every sound plays through, at the saved volume. */
function outputOf(ctx: AudioContext): AudioNode {
	if (output) {
		return output;
	}
	const gain = ctx.createGain();
	gain.gain.value = gainOf(soundVolume());
	gain.connect(ctx.destination);
	output = gain;
	// A change of the level, here or in another tab, applies to what plays.
	subscribeSoundVolume(() => {
		gain.gain.setValueAtTime(gainOf(soundVolume()), ctx.currentTime);
	});
	return gain;
}

/** Loudest sample of each of `bars` equal slices, scaled so the top is 1. */
export function waveformPeaks(
	channels: readonly Float32Array[],
	bars = WAVEFORM_BARS
): Float32Array {
	const length = channels[0]?.length ?? 0;
	const peaks = new Float32Array(bars);
	if (length === 0) {
		return peaks;
	}
	const step = length / bars;
	// Every 4th sample is plenty for a 48 bar picture of a song.
	const stride = length > 400_000 ? 4 : 1;
	let top = 0;
	for (let bar = 0; bar < bars; bar += 1) {
		const from = Math.floor(bar * step);
		const to = Math.min(length, Math.floor((bar + 1) * step));
		let peak = 0;
		for (const channel of channels) {
			for (let i = from; i < to; i += stride) {
				const v = Math.abs(channel[i] ?? 0);
				if (v > peak) {
					peak = v;
				}
			}
		}
		peaks[bar] = peak;
		top = Math.max(top, peak);
	}
	if (top > 0) {
		for (let bar = 0; bar < bars; bar += 1) {
			peaks[bar] = (peaks[bar] ?? 0) / top;
		}
	}
	return peaks;
}

/** Fetches and decodes a sound once per visit. */
export function loadSound(url: string): Promise<LoadedSound> {
	const known = loads.get(url);
	if (known) {
		return known;
	}
	const load = (async () => {
		const ctx = audioContext();
		if (!ctx) {
			throw new Error("This browser cannot play sounds.");
		}
		const response = await fetch(url);
		if (response.status === 404) {
			markSoundMissing(url);
		}
		if (!response.ok) {
			throw new Error("The sound could not be loaded.");
		}
		const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
		const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
			buffer.getChannelData(i)
		);
		return {
			buffer,
			duration: buffer.duration,
			peaks: waveformPeaks(channels),
		};
	})();
	loads.set(url, load);
	// A failed load may be tried again later.
	load.catch(() => loads.delete(url));
	return load;
}

/**
 * Wakes the audio output inside a click, before anything is awaited: Safari
 * only lets a page start sound in the click itself. For buttons that look
 * the sound up first (item-sound-chip.tsx).
 */
export function primeAudio(): void {
	const ctx = audioContext();
	if (ctx?.state === "suspended") {
		ctx.resume().catch(() => undefined);
	}
}

/** Silences the source that plays now, without telling anyone. */
function releaseSource(): void {
	const playing = source;
	source = null;
	if (playing) {
		playing.onended = null;
		try {
			playing.stop();
		} catch {
			// Already stopped.
		}
		playing.disconnect();
	}
}

/** Starts `buffer` (the sound at `url`) from `from` seconds in. */
function startSource(
	ctx: AudioContext,
	url: string,
	buffer: AudioBuffer,
	from: number,
	loop = false
): void {
	const node = ctx.createBufferSource();
	node.buffer = buffer;
	node.loop = loop;
	node.connect(outputOf(ctx));
	node.onended = () => {
		if (source === node) {
			source = null;
			setState(IDLE);
		}
	};
	source = node;
	const offset = clampTime(from, buffer.duration);
	node.start(0, offset);
	setState({ offset, playing: url, startedAt: ctx.currentTime });
}

/** Stops whatever sound plays; with `only`, just that one. */
export function stopSound(only?: string): void {
	if (only !== undefined && wanted !== only) {
		return;
	}
	ticket += 1;
	wanted = null;
	releaseSource();
	if (state.playing) {
		setState(IDLE);
	}
}

/**
 * Jumps the sound that plays now to `seconds` in: its source restarts there
 * (a buffer source plays once). The end of the sound ends it. Does nothing
 * while nothing plays.
 */
export function seekSound(seconds: number): void {
	const ctx = context;
	const buffer = source?.buffer;
	const url = state.playing;
	if (!(ctx && buffer && url)) {
		return;
	}
	const loop = source?.loop;
	releaseSource();
	startSource(ctx, url, buffer, seconds, loop);
}

/**
 * Plays one item sound, stopping any other first; `from`: seconds in to
 * start at (a jump on a stopped sound's waveform, or a paused one going on).
 */
export async function playSound(url: string, from = 0): Promise<void> {
	stopSound();
	const ctx = audioContext();
	if (!ctx) {
		throw new Error("This browser cannot play sounds.");
	}
	// Resume inside the click, before the load, so Safari allows it.
	const resumed = ctx.state === "suspended" ? ctx.resume() : null;
	wanted = url;
	const mine = ticket;
	const sound = await loadSound(url);
	await resumed;
	if (mine !== ticket) {
		return; // stopped, or another sound was asked for, while this loaded
	}
	startSource(ctx, url, sound.buffer, from);
}

/**
 * Plays samples the page already has (a Workshop sound, a cut in the Item
 * Designer), stopping any other sound first. `key` names it in the player's
 * state, as the URL does for an item sound.
 */
export async function playClip(
	key: string,
	{ sampleRate, samples }: { sampleRate: number; samples: Float32Array },
	{ from = 0, loop = false }: { from?: number; loop?: boolean } = {}
): Promise<void> {
	stopSound();
	const ctx = audioContext();
	if (!ctx || samples.length === 0) {
		return;
	}
	wanted = key;
	const mine = ticket;
	if (ctx.state === "suspended") {
		await ctx.resume();
	}
	if (mine !== ticket) {
		return; // stopped, or another sound was asked for, meanwhile
	}
	const buffer = ctx.createBuffer(1, samples.length, sampleRate);
	buffer.getChannelData(0).set(samples);
	startSource(ctx, key, buffer, from, loop);
}
