"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { fetchMe } from "@/hooks/use-me";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import { drawOwnAvatar, saveAvatar, showSavedAvatar } from "./titan-avatar";

/** Someone who tries several poses on gets the last one drawn. */
const SETTLE_MS = 800;
/** How often one page tries the same pose. */
const TRIES = 2;
/** One tab draws at a time. */
const LOCK = "titan-avatar-draw";

/** Failed tries by pose, for as long as the page is open. */
const failed = new Map<string, number>();

/** Resolves when the player looks at the page: a hidden one draws nothing. */
function seen(signal: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		const look = () => {
			if (document.visibilityState === "visible") {
				document.removeEventListener("visibilitychange", look);
				resolve();
			}
		};
		document.addEventListener("visibilitychange", look, { signal });
		look();
	});
}

/** Runs `work` when no other tab does. */
const alone = (signal: AbortSignal, work: () => Promise<void>) =>
	"locks" in navigator
		? navigator.locks.request(LOCK, { signal }, work)
		: work();

/** Draws the player's avatar in the pose they wear, and saves it. */
export function AvatarRedrawRun({
	act,
	steamId,
}: {
	act: string;
	steamId: string;
}) {
	const queryClient = useQueryClient();
	const router = useRouter();
	useEffect(() => {
		if ((failed.get(act) ?? 0) >= TRIES) {
			return;
		}
		const stop = new AbortController();
		const { signal } = stop;
		const redraw = async () => {
			// Another tab may have drawn it while this one waited.
			const me = await fetchMe();
			queryClient.setQueryData(ME_QUERY_KEY, me);
			const due = me?.avatarDue;
			if (signal.aborted || due?.act !== act) {
				return;
			}
			const avatar = await drawOwnAvatar(queryClient, {
				steamId,
				tfClass: due.tfClass,
				wardrobe: due.wardrobe,
			});
			if (signal.aborted) {
				return;
			}
			const choice = await saveAvatar(avatar);
			failed.delete(act);
			showSavedAvatar(queryClient, choice);
			router.refresh();
		};
		const timer = window.setTimeout(() => {
			seen(signal)
				.then(() => alone(signal, redraw))
				.catch(() => {
					if (!signal.aborted) {
						// The avatar stays as it was; the next visit tries again.
						failed.set(act, (failed.get(act) ?? 0) + 1);
						queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
					}
				});
		}, SETTLE_MS);
		return () => {
			window.clearTimeout(timer);
			stop.abort();
		};
	}, [act, queryClient, router, steamId]);
	return null;
}
