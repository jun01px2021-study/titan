/**
 * "Confirm it's you" for refused staff requests (#484). The API answers a
 * critical action with `TWO_STEP_REQUIRED`; the api client asks here, the
 * one dialog (`TwoStepHost` of the website) shows the question, and the
 * client sends the same request again after a yes. An app without that
 * dialog (Titan Desktop) answers no at once, so the caller sees the refusal.
 */
import type { ConfirmDetails } from "@hype/contracts/two-step";

/** One open question. */
export interface ConfirmRequest {
	details: ConfirmDetails;
	/** A new number per question: the dialog starts clean for each. */
	id: number;
	/** The person confirmed, or closed the dialog. */
	settle: (confirmed: boolean) => void;
}

interface Asked extends ConfirmRequest {
	answer: Promise<boolean>;
}

const listeners = new Set<() => void>();
let queue: readonly Asked[] = [];
let lastId = 0;
/** The page's own loading asked, and the person closed the dialog. */
let dismissed = false;

function update(next: readonly Asked[]) {
	queue = next;
	for (const listener of listeners) {
		listener();
	}
}

/** For `useSyncExternalStore`: runs `listener` when the question changes. */
export function subscribeConfirm(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			// Nobody can answer any more: the waiting requests give up.
			for (const request of queue) {
				request.settle(false);
			}
		}
	};
}

/** The question to show now, or null. */
export const currentConfirm = (): ConfirmRequest | null => queue[0] ?? null;

function newRequest(details: ConfirmDetails): Asked {
	let answered: (confirmed: boolean) => void = () => undefined;
	const answer = new Promise<boolean>((resolve) => {
		answered = resolve;
	});
	lastId += 1;
	const id = lastId;
	const settle = (confirmed: boolean) => {
		if (!queue.some((request) => request.id === id)) {
			return;
		}
		if (confirmed) {
			dismissed = false;
		} else if (details.reason === "session") {
			dismissed = true;
		}
		update(queue.filter((request) => request.id !== id));
		answered(confirmed);
	};
	return { answer, details, id, settle };
}

/**
 * Asks the person to confirm; true when the request may be sent again.
 * Requests refused together share one question, because one check opens them
 * all. An action that always asks gets its own: its check opens only that
 * action, once. `changes` is false for a page's own loading (GET), which
 * does not ask again after the person closed the dialog.
 */
export function askConfirm(
	details: ConfirmDetails,
	changes: boolean
): Promise<boolean> {
	const quiet = dismissed && !changes && details.reason === "session";
	if (listeners.size === 0 || quiet) {
		return Promise.resolve(false);
	}
	const shared = details.reason === "always" ? undefined : queue[0];
	if (shared) {
		return shared.answer;
	}
	const asked = newRequest(details);
	update([...queue, asked]);
	return asked.answer;
}
