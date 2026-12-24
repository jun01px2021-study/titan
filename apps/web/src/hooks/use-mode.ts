"use client";

import { useTheme } from "next-themes";
import { useCallback, useSyncExternalStore } from "react";

import { useSavePlayerSettings } from "@/components/core/use-player-settings";
import { useWearSiteTheme } from "@/components/site-themes/use-wear-site-theme";
import { applyLook, readLook, useLook } from "@/hooks/use-look";
import { useMe } from "@/hooks/use-me";
import { type ModeId, modeOf, rememberAccountMode, settle } from "@/lib/mode";

const noop = () => () => undefined;

/**
 * The dark looks with colours of their own. A site theme (#1784) has its own
 * day and night, so under one these are just "dark", and picking one takes the
 * theme off; Light, Dark and System keep it on.
 */
const OWN_COLOURS: ReadonlySet<ModeId> = new Set([
	"classic",
	"lightsout",
	"navy",
]);

/** The mode a picker marks: `mode`, or "dark" where a site theme covers it. */
export const shownMode = (mode: ModeId, siteTheme: string | null): ModeId =>
	siteTheme && OWN_COLOURS.has(mode) ? "dark" : mode;

/**
 * The Appearance mode (lib/mode.ts) and its picker, shared by every theme
 * switch so they all agree on which one is on. A pick changes the theme and
 * the depth at once; signed in, it is saved on the account too. Signed out,
 * next-themes keeps the theme in localStorage and the depth stays in the
 * look cookie, on this device. `current` is null until mount (next-themes
 * only knows the theme in the browser).
 */
export function useMode() {
	const { theme, setTheme } = useTheme();
	const { look } = useLook();
	const { data: me } = useMe();
	const save = useSavePlayerSettings();
	const { mutate } = save;
	const { mutate: wearSiteTheme } = useWearSiteTheme();
	const signedIn = Boolean(me);
	const mounted = useSyncExternalStore<boolean>(
		noop,
		() => true,
		() => false
	);
	const pick = useCallback(
		(id: ModeId) => {
			const current = readLook();
			const next = settle(id);
			setTheme(next.theme);
			if (next.depth !== current.depth) {
				applyLook({ ...current, depth: next.depth });
			}
			if (current.siteTheme && OWN_COLOURS.has(id)) {
				wearSiteTheme(null);
			}
			if (signedIn) {
				rememberAccountMode(next.dark);
				mutate({ appearance: id });
			}
		},
		[mutate, setTheme, signedIn, wearSiteTheme]
	);
	return {
		current: mounted
			? shownMode(modeOf(theme, look.depth), look.siteTheme)
			: null,
		pending: save.isPending,
		pick,
	};
}
