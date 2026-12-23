// The idle server's live record (#1332): its address on the site's public
// server list, found by IDLE_SERVER_ID. When the server moves, the bot's Steam
// status moves with it, and a server that is no longer listed is not shown at
// all: Join Game must never point at an address that is not ours any more.
// No answer from the site changes nothing.
import type { Logger } from "pino";

import { idleServerGame } from "./idle-seat";
import type { GamePlayed } from "./playing";

/** How often the record is read. */
export const IDLE_RECORD_MS = 5 * 60_000;
const TIMEOUT_MS = 10_000;
const CONNECT_URL = /^steam:\/\/connect\/((?:\d{1,3}\.){3}\d{1,3}:\d{1,5})$/;

/**
 * The server's "ip:port", null when the list does not have the server, and
 * undefined when the answer is not a server list or the address is unreadable.
 */
export function idleServerAddress(
	body: unknown,
	serverId: string
): string | null | undefined {
	const servers = (body as { servers?: unknown } | null)?.servers;
	if (!Array.isArray(servers) || servers.length === 0) {
		return;
	}
	const record = servers.find(
		(row: { serverId?: unknown } | null) => row?.serverId === serverId
	) as { connectUrl?: unknown } | undefined;
	if (!record) {
		return null;
	}
	return typeof record.connectUrl === "string"
		? CONNECT_URL.exec(record.connectUrl)?.[1]
		: undefined;
}

export interface IdleRecordOptions {
	appId: number;
	backendUrl: string;
	fetch?: (url: string, init: RequestInit) => Promise<Response>;
	log: Logger;
	playing: { moveTo: (game: GamePlayed | null) => void };
	serverId: string;
}

export class IdleRecord {
	private readonly options: IdleRecordOptions;
	private address: string | null | undefined;
	private timer: ReturnType<typeof setInterval> | null = null;

	constructor(options: IdleRecordOptions) {
		this.options = options;
	}

	start(): void {
		this.timer = setInterval(() => {
			this.read();
		}, IDLE_RECORD_MS);
		this.read();
	}

	stop(): void {
		if (this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
	}

	/** Never throws: the bot works the same without the list. */
	async read(): Promise<void> {
		const { appId, backendUrl, log, playing, serverId } = this.options;
		let address: string | null | undefined;
		try {
			const res = await (this.options.fetch ?? fetch)(
				`${new URL(backendUrl).origin}/api/servers`,
				{ signal: AbortSignal.timeout(TIMEOUT_MS) }
			);
			if (!res.ok) {
				log.debug({ status: res.status }, "server list not read");
				return;
			}
			address = idleServerAddress(await res.json(), serverId);
		} catch (error) {
			log.debug({ err: error }, "server list not read");
			return;
		}
		if (address === undefined || address === this.address) {
			return;
		}
		this.address = address;
		if (address === null) {
			log.warn("the idle server is not on the server list: showing no game");
			playing.moveTo(null);
			return;
		}
		log.info("the idle server's address comes from its live record");
		playing.moveTo(idleServerGame(appId, address));
	}
}
