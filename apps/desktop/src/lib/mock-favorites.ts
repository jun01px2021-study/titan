// Browser mock of the server list, connect and favourites
// (src-tauri/src/launcher.rs, favorites.rs), split out of mock.ts.
// Scenarios: `servers-error` (the list fails to load), `no-servers`,
// `favourite-on-site` (a second server is starred on titan.tf), `ping-none`
// (no server answers the launcher's ping, ping.rs).
import { mockServers } from "./mock-servers";
import { isValidHost } from "./servers";
import type { Commands, FavoriteServer, Settings } from "./types";

type ServerCommands = {
	[K in
		| "connect_server"
		| "list_servers"
		| "ping_servers"
		| "toggle_favorite"]: (args: Commands[K]["args"]) => Commands[K]["result"];
};

export function createFavoritesMock(
	scenarios: ReadonlySet<string>,
	fail: (code: string, message: string) => Error,
	settings: Settings,
	emit: (event: "favorites://changed", list: FavoriteServer[]) => void
) {
	/** `validate_address` in launcher.rs: refuses what Steam can't dial. */
	const checkAddress = (address: string) => {
		if (!isValidHost(address)) {
			throw fail("INVALID", "That server address isn't valid.");
		}
	};

	/** A star pressed on titan.tf: Rust reads it and sends the new list. */
	const starOnSite = () => {
		const [, server] = mockServers;
		if (
			server &&
			!settings.favorites.some((f) => f.serverId === server.serverId)
		) {
			settings.favorites = [
				...settings.favorites,
				{
					address: server.address,
					name: server.state?.hostname ?? server.alias,
					serverId: server.serverId,
				},
			];
			emit("favorites://changed", settings.favorites);
		}
	};

	const commands: ServerCommands = {
		connect_server: ({ address }) => {
			checkAddress(address);
			document.documentElement.dataset.mockJoined = address;
			return null;
		},
		list_servers: () => {
			if (scenarios.has("servers-error")) {
				throw fail(
					"NETWORK",
					"Couldn't connect. Check your internet and try again."
				);
			}
			if (scenarios.has("favourite-on-site")) {
				setTimeout(starOnSite, 400);
			}
			return scenarios.has("no-servers") ? [] : mockServers;
		},
		// The third server never answers, so the "No reply" state shows too.
		ping_servers: ({ addresses }) =>
			addresses.map((address, i) => ({
				address,
				ms: scenarios.has("ping-none") || i === 2 ? null : 18 + i * 41,
			})),
		// Same matching as `favorites::toggle` (server id or address).
		toggle_favorite: ({ address, name, serverId = "" }) => {
			checkAddress(address);
			const i = settings.favorites.findIndex(
				(f) => (serverId && f.serverId === serverId) || f.address === address
			);
			if (i >= 0) {
				settings.favorites.splice(i, 1);
			} else {
				settings.favorites.push({ address, name, serverId });
			}
			return settings.favorites;
		},
	};
	return { commands };
}
