/**
 * What this browser remembers of the writer's drafts (#240) while their
 * account does not have it: text that could not be saved (offline, or signed
 * out meanwhile), what was typed right before the page was left, and drafts
 * that were posted or deleted a moment ago. Without React (unit-tested).
 */
import type { PostDraft } from "@hype/contracts/post-drafts";

import type { DraftCopies } from "./post-draft-session";

const PREFIX = "titan:draft:";

/** `draft.updatedAt`: when the account had saved it before ("": never). */
export interface DraftCopy {
	at: number;
	draft: PostDraft;
}
export type GoneDraft = "deleted" | "posted";

export interface KeptHere {
	copies: DraftCopy[];
	gone: Map<string, GoneDraft>;
}

/** The storage of one browser; a private window may have none. */
export type DraftStorage = Pick<
	Storage,
	"getItem" | "key" | "length" | "removeItem" | "setItem"
>;

const browserStorage = (): DraftStorage | null => {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
};

function parsed(text: string | null): DraftCopy | GoneDraft | null {
	try {
		const value = JSON.parse(text ?? "null") as
			| (Partial<DraftCopy> & { gone?: GoneDraft })
			| null;
		if (value?.gone) {
			return value.gone;
		}
		return value?.draft && typeof value.at === "number"
			? { at: value.at, draft: value.draft }
			: null;
	} catch {
		return null;
	}
}

/** The copies of player `userId`: nobody else who signs in here sees them. */
export function draftCopies(
	userId: string,
	storage: () => DraftStorage | null = browserStorage
): DraftCopies & { read: () => KeptHere } {
	const mine = `${PREFIX}${userId}:`;
	const put = (id: string, value: object) => {
		try {
			storage()?.setItem(mine + id, JSON.stringify(value));
		} catch {
			// Full or switched off: the account is the only place then.
		}
	};
	return {
		forget(id) {
			try {
				storage()?.removeItem(mine + id);
			} catch {
				// Switched off: there is no copy either.
			}
		},
		gone: (id, posted) => put(id, { gone: posted ? "posted" : "deleted" }),
		keep: (draft) => put(draft.id, { at: Date.now(), draft }),
		read() {
			const found: KeptHere = { copies: [], gone: new Map() };
			try {
				const store = storage();
				for (let index = 0; index < (store?.length ?? 0); index += 1) {
					const key = store?.key(index);
					if (!(store && key?.startsWith(mine))) {
						continue;
					}
					const value = parsed(store.getItem(key));
					if (typeof value === "string") {
						found.gone.set(key.slice(mine.length), value);
					} else if (value) {
						found.copies.push(value);
					}
				}
			} catch {
				// Switched off.
			}
			return found;
		},
	};
}

/** A draft of the account, or of this browser when that one is newer. */
export interface FoundDraft extends PostDraft {
	/** When the account saved it last ("": never). */
	base: string;
	/** Only here: it still has to be saved. */
	local: boolean;
}

/**
 * The account's drafts of one list (`items`; null: it did not answer) with
 * what only this browser has, last written first. `belongs`: whether a copy
 * is for this list. `stale`: copies the account has moved on from.
 */
export function mergeDrafts(
	items: readonly PostDraft[] | null,
	{ copies, gone }: KeptHere,
	belongs: (draft: PostDraft) => boolean
): { drafts: FoundDraft[]; stale: string[] } {
	const found = new Map<string, FoundDraft>(
		(items ?? [])
			.filter(({ id }) => !gone.has(id))
			.map((draft) => [
				draft.id,
				{ ...draft, base: draft.updatedAt, local: false },
			])
	);
	const stale: string[] = [];
	for (const { at, draft } of copies) {
		if (!belongs(draft)) {
			continue;
		}
		const known = found.get(draft.id);
		const newer = known
			? known.updatedAt === draft.updatedAt || at > Date.parse(known.updatedAt)
			: items === null || draft.updatedAt === "";
		if (newer) {
			found.set(draft.id, {
				...draft,
				base: known?.base ?? draft.updatedAt,
				local: true,
				updatedAt: new Date(at).toISOString(),
			});
		} else {
			stale.push(draft.id);
		}
	}
	return {
		drafts: [...found.values()].sort((a, b) =>
			b.updatedAt.localeCompare(a.updatedAt)
		),
		stale,
	};
}
