import type { Route } from "next";

/**
 * The addresses of the server machines pages: every part, folder and file has
 * its own. No client code, so the pages themselves can use them too.
 */
export type HostPart = "backups" | "console" | "edit" | "files";

export const HOSTS_HREF = "/admin/servers/hosts" satisfies Route;
export const hostHref = (id: string) => `${HOSTS_HREF}/${id}` as Route;

/** One part of a server's page; `path` is the folder or the file. */
export function hostPartHref(id: string, part: HostPart, path = ""): Route {
	if (part === "console") {
		return hostHref(id);
	}
	const steps = path.split("/").filter(Boolean).map(encodeURIComponent);
	return [HOSTS_HREF, id, part, ...steps].join("/") as Route;
}

/** The path in an address (`files/cfg/a%20b.cfg`); null when it is broken. */
export function hostPathOf(steps: readonly string[] = []): string | null {
	try {
		return steps.map(decodeURIComponent).join("/");
	} catch {
		return null;
	}
}
