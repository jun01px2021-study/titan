// The addresses of the server setup pages (titantf/titan#1746). Plain data with
// no client code, so pages, the menu and the console search can read them too.
import { parseConfigKey } from "@hype/contracts/staff-server-configs";
import type { Route } from "next";

export const TEMPLATES_HREF = "/admin/servers/templates" satisfies Route;
export const templateHref = (id: string) => `${TEMPLATES_HREF}/${id}` as Route;

/** The All servers template: its Plugins tab, then its Settings tab. */
export const ALL_SERVERS_HREF = "/admin/servers/templates/all" satisfies Route;
export const ALL_SETTINGS_HREF =
	"/admin/servers/templates/all/settings" satisfies Route;

/** One game mode, by the id of its config. */
export const modeHref = (id: string) =>
	`${TEMPLATES_HREF}/modes/${id}` as Route;

/** One game server: what it runs, its exceptions, its files and its console. */
export const serverHref = (id: string) => `/admin/servers/${id}` as Route;
export const exceptionsHref = (id: string) =>
	`${serverHref(id)}/exceptions` as Route;
export const serverFilesHref = (id: string) =>
	`${serverHref(id)}/files` as Route;

/** Where a config is edited; the list of templates for a key that is none. */
export function configHref(key: string): Route {
	const parsed = parseConfigKey(key);
	if (!parsed) {
		return TEMPLATES_HREF;
	}
	if (!parsed.id) {
		return ALL_SERVERS_HREF;
	}
	// Not a ternary: two Routes in one are too many addresses for the compiler.
	if (parsed.kind === "pack") {
		return modeHref(parsed.id);
	}
	return exceptionsHref(parsed.id);
}
