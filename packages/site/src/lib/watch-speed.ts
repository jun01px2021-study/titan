// The "Auto" of low performance mode, in the browser: what this device is and
// how fast its page draws. What counts as slow is in slow-device.ts.
import { type Device, isWeakDevice, verdictOf } from "./slow-device";
import { deviceJudged } from "./when-judged";
import { whenUsable } from "./when-usable";

/** The first look at its speed waits until the page has loaded and settled. */
const FIRST_LOOK_MS = 8000;
const NEXT_LOOK_MS = 12_000;
const LOOK_LASTS_MS = 2000;
/** One gap this long is a sleeping or covered window, not a slow page. */
const ASLEEP_MS = 1000;

interface DeviceHints extends Navigator {
	connection?: { saveData?: boolean };
	deviceMemory?: number;
}

/** What draws 3D here: null without any 3D, "" when the browser won't say. */
function rendererName(): string | null {
	const canvas = document.createElement("canvas");
	const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
	if (!gl) {
		return null;
	}
	const info = gl.getExtension("WEBGL_debug_renderer_info");
	const name = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
	gl.getExtension("WEBGL_lose_context")?.loseContext();
	return String(name ?? "");
}

let fast: boolean | null = null;

/**
 * WebGL on a graphics card, not worked out by the processor. For 3D that has a
 * flat picture to fall back on, asked before its code loads: `watchSpeed` only
 * looks once the page can be used.
 */
export function drawsFast(): boolean {
	if (fast === null) {
		const gl = document
			.createElement("canvas")
			.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
		gl?.getExtension("WEBGL_lose_context")?.loseContext();
		fast = gl !== null;
	}
	return fast;
}

function readDevice(): Device {
	const hints: DeviceHints = navigator;
	return {
		cores: hints.hardwareConcurrency,
		memory: hints.deviceMemory,
		renderer: rendererName(),
		saveData: hints.connection?.saveData === true,
	};
}

/** Pictures a second for two seconds; null when the window was asleep. */
const countFrames = () =>
	new Promise<number | null>((resolve) => {
		const start = performance.now();
		let frames = 0;
		let previous = start;
		let slept = false;
		const count = (now: number) => {
			frames += 1;
			slept ||= now - previous > ASLEEP_MS;
			previous = now;
			if (now - start < LOOK_LASTS_MS) {
				requestAnimationFrame(count);
				return;
			}
			resolve(slept ? null : (frames * 1000) / (now - start));
		};
		requestAnimationFrame(count);
	});

/** A look counts only while the player is on this page. */
const watched = () =>
	document.visibilityState === "visible" && document.hasFocus();

/**
 * Calls `onSlow` once: for a weak device as soon as the page can be used, when
 * its heavy 3D would start (that waits for this look: when-judged.ts), or later
 * for a page that stays slow. The website
 * (components/site/lite-watch.tsx) and the launcher (its lib/lite.ts) use it.
 */
export function watchSpeed(onSlow: () => void): () => void {
	const looks: number[] = [];
	let stopped = false;
	let timer: number | undefined;

	const look = async () => {
		const fps = watched() ? await countFrames() : null;
		if (stopped) {
			return;
		}
		if (fps !== null && watched()) {
			looks.push(fps);
		}
		const verdict = verdictOf(looks);
		if (verdict === "slow") {
			onSlow();
		} else if (verdict === "look") {
			timer = window.setTimeout(look, NEXT_LOOK_MS);
		}
	};
	timer = window.setTimeout(() => {
		look().catch(() => undefined);
	}, FIRST_LOOK_MS);
	const forget = whenUsable(() => {
		if (stopped) {
			return;
		}
		if (isWeakDevice(readDevice())) {
			stopped = true;
			window.clearTimeout(timer);
			onSlow();
		}
		deviceJudged();
	});

	return () => {
		stopped = true;
		forget();
		window.clearTimeout(timer);
	};
}
