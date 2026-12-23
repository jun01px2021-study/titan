import type { PostDraft } from "@hype/contracts/post-drafts";
import { POST_DRAFTS_PATH } from "@hype/contracts/social-limits";

import type { GuestbookTarget } from "@/components/social/composer";
import { createPictureStore } from "@/hooks/use-picture-attachments";
import { ApiError, api, newIdempotencyKey } from "@/lib/api-client";
import {
	createDraftSession,
	type DraftSession,
	type DraftSessionDeps,
	NO_WORDS,
} from "@/lib/post-draft-session";

/*
 * The drafts this page writes in (#240). They outlive the window: one whose
 * pictures are still uploading, or that could not be saved, goes on saving
 * itself after the window is closed, and opens again with the plus button.
 */

const live = new Map<string, DraftSession>();
let writer: string | null = null;
let listening = false;

const deps: DraftSessionDeps = {
	// `keepalive`: the request goes on after the page is left.
	remove: async (id, posted) => {
		const remove = () =>
			api.delete(
				`${POST_DRAFTS_PATH}/${id}${posted ? "?posted=1" : ""}`,
				undefined,
				{ keepalive: true }
			);
		try {
			await remove();
		} catch (error) {
			if (error instanceof ApiError && error.status < 500) {
				throw error;
			}
			await remove();
		}
	},
	save: (id, body) =>
		api.put(`${POST_DRAFTS_PATH}/${id}`, body, { keepalive: true }),
};

const leave = () => {
	for (const session of live.values()) {
		session.leave();
	}
};

/** Nothing is lost by a reload or a closed tab. */
function listen() {
	if (listening) {
		return;
	}
	listening = true;
	window.addEventListener("pagehide", leave);
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") {
			leave();
		}
	});
	window.addEventListener("beforeunload", (event) => {
		// A picture that is not up yet is only in this page: the browser asks.
		if ([...live.values()].some((session) => session.uploading())) {
			event.preventDefault();
		}
	});
}

function add(session: DraftSession): DraftSession {
	listen();
	live.set(session.id, session);
	return session;
}

/** Another player signed in on this page: the drafts here are not theirs. */
function writtenBy(userId: string) {
	if (writer !== userId) {
		for (const session of live.values()) {
			session.release();
		}
		live.clear();
		writer = userId;
	}
}

/**
 * What the window opens with: the draft for this place that is not saved
 * yet, else an empty one.
 */
export function startDraft(
	userId: string,
	guestbook: GuestbookTarget | null
): DraftSession {
	writtenBy(userId);
	const unsaved = [...live.values()].findLast(
		(session) =>
			session.unsaved() && session.guestbook?.steamId === guestbook?.steamId
	);
	return (
		unsaved ??
		add(
			createDraftSession(deps, {
				guestbook,
				id: newIdempotencyKey(),
				pictures: createPictureStore([]),
				saved: false,
				words: NO_WORDS,
			})
		)
	);
}

/** Goes on with a draft of the list. */
export function openDraft(userId: string, draft: PostDraft): DraftSession {
	writtenBy(userId);
	const here = live.get(draft.id);
	if (here?.unsaved()) {
		return here;
	}
	here?.release();
	return add(
		createDraftSession(deps, {
			// That player is gone: it is an ordinary post now.
			guestbook: draft.guestbook?.steamId ? draft.guestbook : null,
			id: draft.id,
			pictures: createPictureStore(draft.pictures),
			saved: true,
			words: {
				approveReplies: draft.approveReplies,
				audience: draft.audience,
				cardOff: draft.cardOff,
				replyAudience: draft.replyAudience,
				text: draft.text,
			},
		})
	);
}

/** Puts the drafts away that are saved and no longer in the window. */
export function keepOnly(shown: DraftSession) {
	for (const session of [...live.values()]) {
		if (session !== shown && !session.unsaved() && !session.taken()) {
			session.release();
			live.delete(session.id);
		}
	}
}

/** It is on its way out as a post, or gone: the list leaves it out. */
export const isTaken = (id: string) => live.get(id)?.taken() ?? false;

/** Deletes a draft for good, with its pictures. */
export async function deleteDraft(id: string): Promise<void> {
	try {
		await (live.get(id)?.drop() ?? deps.remove(id, false));
	} catch (error) {
		// The account still has it, so the list shows it again.
		live.delete(id);
		throw error;
	}
}
