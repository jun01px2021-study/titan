// A request the network never answered, in words a player understands. Every
// browser has its own: "Failed to fetch", "Load failed", "NetworkError when
// attempting to fetch resource". Notices and error states show the message.

export const LOST_CONNECTION =
	"Titan could not be reached. Check your internet connection.";

/** Chrome (some versions add the host), Safari and Firefox. */
const BROWSER_WORDS =
	/^(?:Failed to fetch|Load failed)(?: \([^)]*\))?$|^NetworkError when attempting to fetch resource/i;

/** Still a TypeError, as `fetch` throws one, with the browser's as `cause`. */
export class LostConnectionError extends TypeError {
	constructor(cause: unknown) {
		super(LOST_CONNECTION, { cause });
	}
}

/**
 * The browser's own words for a lost connection become ours; any other error
 * (an answer of the API, a stopped request, a timeout) stays as it is.
 */
export function asLostConnection(error: unknown): unknown {
	return error instanceof TypeError && BROWSER_WORDS.test(error.message)
		? new LostConnectionError(error)
		: error;
}
