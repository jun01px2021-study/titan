"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { useMe } from "@/hooks/use-me";
import { BANNED_PATH, isBanOpenPage } from "@/lib/ban-lockout";

/**
 * The ban lockout (#835): a signed-in account with an active ban (`ban` on
 * `useMe()`; staff never have it) sees only the ban page, the rules and the
 * legal pages. Every other page is replaced by the ban page. `replace`, not
 * `push`, so Back leaves the site instead of coming back here. The API
 * refuses everything else for them anyway (apps/server lib/ban-gate.ts).
 * Signed out, nothing changes: the sign-in itself is refused for a banned
 * account and leads to the ban page.
 */
export function BanGate({ children }: { children: ReactNode }) {
	const { data: me } = useMe();
	const pathname = usePathname();
	const router = useRouter();
	const locked = Boolean(me?.ban) && !isBanOpenPage(pathname);
	useEffect(() => {
		if (locked) {
			router.replace(BANNED_PATH);
		}
	}, [locked, router]);
	return locked ? null : children;
}
