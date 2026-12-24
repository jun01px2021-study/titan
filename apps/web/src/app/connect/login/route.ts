import { connectLoginPath } from "@/lib/connect-login";

/**
 * Login with Titan (#539): the OAuth provider sends a signed-out player here
 * (LOGIN_RESUME_PATH in packages/auth). Steam sign-in first, then the same
 * request again.
 */
export function GET(request: Request) {
	const path = connectLoginPath(new URL(request.url).searchParams);
	if (!path) {
		return new Response(
			"This sign-in request is too long. The app that sent you here has to use a shorter state or redirect address.",
			{
				headers: {
					"Cache-Control": "no-store",
					"Content-Type": "text/plain; charset=utf-8",
				},
				status: 400,
			}
		);
	}
	// Relative: behind the proxy the request's own host is not titan.tf.
	return new Response(null, {
		headers: { "Cache-Control": "no-store", Location: path },
		status: 302,
	});
}
