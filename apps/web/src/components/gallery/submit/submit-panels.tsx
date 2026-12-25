"use client";

import { GALLERY_SUBMISSION_LIMITS } from "@hype/contracts/gallery-submissions";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { useMe } from "@/hooks/use-me";

import type { ScreenshotLimits, ScreenshotMap } from "./submissions";
import { MINE_HASH, SUBMIT_HASH, usePageHash } from "./use-page-hash";
import { useScreenshotDraft } from "./use-screenshot-draft";

/* Most visitors only look at the pictures: the forms load when one opens. */
const SubmitDialog = dynamic(
	() => import("./submit-dialog").then((m) => m.SubmitDialog),
	{ ssr: false }
);
const MySubmissionsDialog = dynamic(
	() => import("./my-submissions-dialog").then((m) => m.MySubmissionsDialog),
	{ ssr: false }
);

/** True from the first time `on` is, so a closed panel can slide away. */
function useOnce(on: boolean): boolean {
	const [seen, setSeen] = useState(on);
	if (on && !seen) {
		setSeen(true);
	}
	return on || seen;
}

/** Opens a panel; `canSubmit` is false while screenshots are closed. */
export interface OpenPanels {
	canSubmit: boolean;
	openMine: () => void;
	openSubmit: () => void;
}

/**
 * The form to send a screenshot and the player's own list, opened by the
 * address's hash: on the wall, or with `map` on that map's page. `children`
 * draws the page's own buttons for them. Needs a <Suspense> around it.
 */
export function SubmitPanels({
	children,
	limits,
	map,
	videos = false,
}: {
	children: (panels: OpenPanels) => ReactNode;
	/** The server's limits; null while it takes no screenshots. */
	limits: ScreenshotLimits | null;
	map?: ScreenshotMap;
	/** The server takes an mp4 too (only for the wall). */
	videos?: boolean;
}) {
	const { close, hash, open } = usePageHash();
	const { data: me } = useMe();
	const canSubmit = limits !== null;
	// Closed: no form opens, the draft only waits with the contract's limits.
	const rules = limits ?? GALLERY_SUBMISSION_LIMITS;
	const form = useScreenshotDraft(rules, videos);
	const submitting = canSubmit && hash === SUBMIT_HASH;
	const listing = hash === MINE_HASH && (canSubmit || !!me);
	const submitSeen = useOnce(submitting);
	const listSeen = useOnce(listing);
	const openMine = () => open(MINE_HASH);
	const openSubmit = () => open(SUBMIT_HASH);
	const path = map ? `/maps/${encodeURIComponent(map.name)}` : undefined;
	return (
		<>
			{children({ canSubmit, openMine, openSubmit })}
			{submitSeen ? (
				<SubmitDialog
					form={form}
					limits={rules}
					map={map}
					onClose={close}
					onSent={openMine}
					open={submitting}
					path={path}
					videos={videos}
				/>
			) : null}
			{listSeen ? (
				<MySubmissionsDialog
					onClose={close}
					onSubmit={canSubmit ? openSubmit : undefined}
					open={listing}
					path={path}
					videos={videos}
				/>
			) : null}
		</>
	);
}
