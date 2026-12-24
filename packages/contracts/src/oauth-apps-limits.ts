// Login with Titan (#539): the limits and address rules the site's forms and
// the API share. No zod here (zod-free.test.ts).

/** Apps one player can register. */
export const OAUTH_APPS_MAX = 5;
export const OAUTH_APP_NAME_MIN = 3;
export const OAUTH_APP_NAME_MAX = 40;
export const OAUTH_APP_REDIRECTS_MAX = 5;
export const OAUTH_APP_URL_MAX = 300;
/** Reads per app and minute on /api/v1. */
export const PUBLIC_API_LIMIT_PER_MINUTE = 120;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const parse = (value: string): URL | null => {
	try {
		return new URL(value);
	} catch {
		return null;
	}
};

/** Why an app's website address is refused, or null. */
export function appWebsiteProblem(value: string): string | null {
	const url = parse(value);
	if (url?.protocol !== "https:" || url.username || url.password) {
		return "Enter the full https:// address of the website.";
	}
	return null;
}

/**
 * Why a redirect address is refused, or null. The address in a sign-in
 * request must equal a registered one character for character, so there are
 * no patterns to allow here.
 */
export function redirectUriProblem(value: string): string | null {
	const url = parse(value);
	if (!url) {
		return "Enter a full address, such as https://example.com/callback.";
	}
	if (url.username || url.password || value.includes("#")) {
		return "The address can't hold a login or a # part.";
	}
	if (value.includes("*")) {
		return "Wildcards don't work. Add each address in full.";
	}
	if (url.protocol === "https:") {
		return null;
	}
	return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname)
		? null
		: "The address must start with https:// (http:// only for localhost).";
}
