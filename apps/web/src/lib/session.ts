import { cookies } from "next/headers";
import { cache } from "react";

import { apiGetOrNull } from "@/lib/api";
import { hasSessionCookie } from "@/lib/session-cookie";
import type { Me } from "@/lib/types";

/**
 * Signed-in user for server components, deduplicated per request. Without a
 * session cookie nobody can be signed in, so the answer is `null` without
 * calling the API (every anonymous page view and crawler would otherwise
 * wait on `/api/core/viewer` before any HTML is sent).
 * Gate pages on the server and pass data down as `initialData`:
 * @example
 * const me = await getMe();
 * if (!me) return <SignInRequired callbackURL="/orders" />;
 */
export const getMe = cache(async (): Promise<Me | null> => {
	if (!hasSessionCookie(await cookies())) {
		return null;
	}
	return apiGetOrNull<Me>("/api/core/viewer");
});
