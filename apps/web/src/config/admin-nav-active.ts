// Which staff console entry a path belongs to (the entries of admin-nav.ts).
import { adminNavGroups } from "./admin-nav";

const ALL_ADMIN_HREFS: string[] = adminNavGroups.flatMap((g) =>
	g.items.map((i) => i.href as string)
);

const matches = (pathname: string, href: string) =>
	href === "/admin"
		? pathname === "/admin"
		: pathname === href || pathname.startsWith(`${href}/`);

/**
 * The nav entry for `pathname`: the longest matching href, so
 * /admin/servers/logs highlights "Server joins" only, not "Game servers".
 * (/admin/servers/news is an old address that redirects to Updates.)
 */
export function activeAdminHref(pathname: string): string | null {
	let best: string | null = null;
	for (const href of ALL_ADMIN_HREFS) {
		if (matches(pathname, href) && (!best || href.length > best.length)) {
			best = href;
		}
	}
	return best;
}

export const isActiveAdminPath = (pathname: string, href: string): boolean =>
	activeAdminHref(pathname) === href;
