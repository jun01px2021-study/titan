// Login with Titan (#539): where a signed-out player goes on from
// /connect/login. The OAuth provider sends them there with the sign-in
// request plus its own signature; after the Steam sign-in the plain request
// starts again at the provider, which checks all of it anew.

const AUTHORIZE = "/api/auth/oauth2/authorize";

/** What the provider adds to a request it signs (oauth-provider 1.7.30). */
const SIGNING = ["ba_iat", "ba_param", "ba_pl", "exp", "sig"];

/** The Steam sign-in keeps at most this much of an address to come back to. */
const CALLBACK_MAX = 2048;

/** The sign-in page's address for this request, or null when it is too long. */
export function connectLoginPath(query: URLSearchParams): string | null {
	const request = new URLSearchParams(query);
	for (const name of SIGNING) {
		request.delete(name);
	}
	const back = `${AUTHORIZE}?${request}`;
	return back.length > CALLBACK_MAX
		? null
		: `/login?callbackURL=${encodeURIComponent(back)}`;
}
