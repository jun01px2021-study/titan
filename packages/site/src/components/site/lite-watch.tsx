"use client";

import { useEffect } from "react";

import { useLook } from "@/hooks/use-look";
import { type Device, isWeakDevice, verdictOf } from "@/lib/slow-device";
import { toast } from "@/lib/toast";

/** The first look waits until the page has loaded and settled. */
const FIRST_LOOK_MS = 8000;
const NEXT_LOOK_MS = 12_000;
const LOOK_LASTS_MS = 2000;
/** One gap this long is a sleeping or covered window, not a slow page. */
const ASLEEP_MS = 1000;
const TOAST_MS = 12_000;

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

/** Calls `onSlow` once for a weak device or a page that stays slow. */
function watchSpeed(onSlow: () => void): () => void {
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
		if (isWeakDevice(readDevice())) {
			onSlow();
			return;
		}
		look().catch(() => undefined);
	}, FIRST_LOOK_MS);

	return () => {
		stopped = true;
		window.clearTimeout(timer);
	};
}

/**
 * The "Auto" of low performance mode: turns it on for a weak device, or when
 * the page stays slow for about a minute, and says so once, with an undo.
 * Browsers driven by a program (tests, crawlers) always get the full site.
 */
export function LiteWatch() {
	const { look, setLook } = useLook();
	const watching = look.lite === "auto" && !look.liteAuto;

	useEffect(() => {
		if (!watching || navigator.webdriver) {
			return;
		}
		return watchSpeed(() => {
			setLook({ liteAuto: true });
			toast("Low performance mode is on, because this device looks slow.", {
				action: { label: "Undo", onClick: () => setLook({ lite: "off" }) },
				description: "You can change it in Settings, Customization.",
				duration: TOAST_MS,
				id: "lite-auto",
			});
		});
	}, [watching, setLook]);

	return null;
}
