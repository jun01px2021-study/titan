/**
 * One post that is being written in the plus button's window (#240), without
 * React (unit-tested): it saves itself to the writer's account while they
 * write, when the window closes and when the page is left. It lives longer
 * than the window, so a picture that was still on its way is saved as well.
 */
import { plainMentions } from "@hype/contracts/mentions";
import type { PostDraft, PostDraftInput } from "@hype/contracts/post-drafts";

import { type Attachments, storedUrl } from "./picture-attachments";

/** Wait after a change before it is saved. */
const SAVE_AFTER_MS = 2000;
/** Waits before a failed save is tried again. */
const RETRY_AFTER_MS = [5000, 15_000, 45_000];

/** What the account has: no draft, or nobody knows after a failed save. */
const NOTHING = "";
const UNKNOWN = "?";

/** What the writer chose, apart from the pictures. */
export type DraftWords = Pick<
	PostDraft,
	"approveReplies" | "audience" | "cardOff" | "replyAudience" | "text"
>;

export const NO_WORDS: DraftWords = {
	approveReplies: false,
	audience: "public",
	cardOff: null,
	replyAudience: "anyone",
	text: "",
};

export interface DraftSessionDeps {
	/** `posted`: its pictures belong to the post now and stay. */
	remove: (id: string, posted: boolean) => Promise<unknown>;
	save: (id: string, body: PostDraftInput) => Promise<unknown>;
	saveAfterMs?: number;
}

export interface DraftSessionStart {
	/** Whose guestbook it is for (null: an ordinary post). */
	guestbook: PostDraft["guestbook"];
	/** Made by the browser: saving again updates the same draft. */
	id: string;
	pictures: Attachments;
	/** The account has it already, exactly like this. */
	saved: boolean;
	words: DraftWords;
}

export function createDraftSession(
	deps: DraftSessionDeps,
	{ guestbook, id, pictures, saved, words: first }: DraftSessionStart
) {
	let words = first;
	/** Posted, deleted or put away: it never saves again. */
	let ended = false;
	/** The post itself is on its way. */
	let sending = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let problem: unknown = null;
	let running: Promise<boolean> | null = null;
	/** The content that is being saved right now. */
	let flying: string | null = null;

	const body = (): PostDraftInput | null => {
		const urls = pictures.get().flatMap((item) => storedUrl(item) ?? []);
		return words.text.trim() || urls.length > 0
			? {
					...words,
					guestbookSteamId: guestbook?.steamId ?? null,
					pictures: urls,
				}
			: null;
	};
	const content = () => {
		const now = body();
		return now ? JSON.stringify(now) : NOTHING;
	};
	const uploading = () =>
		pictures
			.get()
			.some(({ state }) => state === "uploading" || state === "waiting");

	const opened = content();
	let kept = saved ? opened : NOTHING;

	const dirty = () => {
		if (ended) {
			return false;
		}
		const now = content();
		// Its only picture is still on its way: not an empty draft.
		return now !== kept && !(now === NOTHING && uploading());
	};

	const send = async (): Promise<boolean> => {
		const now = body();
		const sent = content();
		flying = sent;
		try {
			await (now ? deps.save(id, now) : deps.remove(id, false));
			kept = sent;
			failures = 0;
			problem = null;
			return true;
		} catch (error) {
			kept = UNKNOWN;
			failures += 1;
			problem = error;
			return false;
		} finally {
			flying = null;
		}
	};

	const rest = () => {
		clearTimeout(timer);
		timer = undefined;
	};
	const later = () => {
		if (timer !== undefined || running || sending || !dirty()) {
			return;
		}
		const wait =
			failures > 0
				? RETRY_AFTER_MS[failures - 1]
				: (deps.saveAfterMs ?? SAVE_AFTER_MS);
		if (wait !== undefined) {
			timer = setTimeout(() => {
				timer = undefined;
				once();
			}, wait);
		}
	};
	/** One save at a time; what changed meanwhile waits for the next. */
	const once = async (): Promise<boolean> => {
		rest();
		running = send();
		const done = await running;
		running = null;
		later();
		return done;
	};

	const save = async (): Promise<boolean> => {
		if (running) {
			await running;
			return save();
		}
		if (sending || !dirty()) {
			return true;
		}
		return (await once()) ? save() : false;
	};

	const end = () => {
		ended = true;
		rest();
		unsubscribe();
	};
	const unsubscribe = pictures.subscribe(later);

	return {
		/** The writer deleted it in the list. */
		async drop(): Promise<void> {
			end();
			await running;
			pictures.clear();
			await deps.remove(id, false);
		},
		guestbook,
		id,
		/** The page goes away: what is not saved yet goes out at once. */
		leave() {
			if (!sending && dirty() && flying !== content()) {
				rest();
				// The page may stay after all: a failed one is tried again.
				send().then(later);
			}
		},
		pictures,
		/** It is posted: the draft goes, its pictures are the post's. */
		async posted(): Promise<void> {
			end();
			await running;
			if (kept !== NOTHING) {
				await deps.remove(id, true);
			}
		},
		/** Why the last save failed. */
		problem: () => problem,
		/** Its window shows another draft: gives the previews' memory back. */
		release() {
			end();
			// The account has the files: they are not deleted.
			pictures.send();
			pictures.clear();
		},
		/** Saves what is not saved yet. False: it could not be saved. */
		save,
		/** The post went out (true), or was refused (false). */
		sending(now: boolean) {
			sending = now;
			if (now) {
				rest();
			} else {
				later();
			}
		},
		/** For what the writer is told when the window closes. */
		state: () => ({
			/** Since it was opened. */
			changed: content() !== opened,
			empty: content() === NOTHING,
			/** A picture could not be sent, so the draft is without it. */
			failedPicture: pictures.get().some(({ state }) => state === "failed"),
			uploading: uploading(),
		}),
		/** Not for the list: it is being posted, or is gone. */
		taken: () => sending || ended,
		/** Something in it is only here: this window must not lose it. */
		unsaved: () =>
			!(ended || sending) &&
			(running !== null ||
				dirty() ||
				pictures.get().some(({ state }) => state !== "done")),
		uploading: () => !ended && uploading(),
		words: () => words,
		write(next: DraftWords) {
			words = next;
			if (failures > 0) {
				failures = 0;
				rest();
			}
			later();
		},
	};
}

export type DraftSession = ReturnType<typeof createDraftSession>;

const PICTURE_RE = /!\[[^\]]*\]\([^)]*\)/g;
const MARKS_RE = /[*_`~]+|\[([^\]]*)\]\([^)]*\)|^\s*(?:>|#{1,6}|[-+])\s+/gm;
const SPACES_RE = /\s+/g;

/** A draft's words on one line, without the marks of its formatting. */
export const draftLine = (text: string): string =>
	plainMentions(text)
		.replace(PICTURE_RE, " ")
		.replace(MARKS_RE, (_mark, label?: string) => label ?? "")
		.replace(SPACES_RE, " ")
		.trim();
