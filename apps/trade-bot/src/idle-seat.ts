// Idle on one game server (the Idle server) while the bot has
// nothing to do (#1332). Work (an offer being checked, a withdrawal being
// sent, a Steam chat message) takes the game off at once; IDLE_RESUME_MS after
// the last work the bot is back on the server. Whether a game may be shown at
// all (logged on, nobody else on the account playing, the wait after another
// session played or kicked the bot) stays with PlayingStatus: the seat only
// says "away" or "back", so it can never kick another session.
import type { Logger } from "pino";

import type { GamePlayed } from "./playing";

/** How often the seat looks for work in progress. */
export const IDLE_CHECK_MS = 5000;

/** "a.b.c.d:port" → the gamesPlayed entry for that server (steam-user wants the IPv4 as a number). */
export function idleServerGame(appId: number, server: string): GamePlayed {
	const [host = "", port = ""] = server.split(":");
	const ip = host.split(".").reduce((acc, part) => acc * 256 + Number(part), 0);
	return { game_id: appId, game_ip_address: ip, game_port: Number(port) };
}

export interface SeatPlaying {
	setAway: (away: boolean, reason: string) => void;
}

export interface IdleSeatOptions {
	/** Work in progress right now (offers being processed). */
	busy: () => boolean;
	log: Logger;
	now?: () => number;
	playing: SeatPlaying;
	/** Back on the server this long after the last work. */
	resumeMs: number;
	/** Name of the server, for the log. */
	server: string;
}

export class IdleSeat {
	private readonly options: IdleSeatOptions;
	private readonly now: () => number;
	private lastWork = 0;
	private away = false;
	private timer: ReturnType<typeof setInterval> | null = null;

	constructor(options: IdleSeatOptions) {
		this.options = options;
		this.now = options.now ?? Date.now;
	}

	/** Read through a method: work() and check() change it from events and timers. */
	private isAway(): boolean {
		return this.away;
	}

	start(): void {
		this.options.log.info(
			{ resumeMs: this.options.resumeMs, server: this.options.server },
			"idles on the game server when there is no work"
		);
		this.timer = setInterval(() => this.check(), IDLE_CHECK_MS);
	}

	stop(): void {
		if (this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
	}

	/** Work came in: leave the server now. */
	work(kind: string): void {
		this.lastWork = this.now();
		if (this.isAway()) {
			return;
		}
		this.away = true;
		this.options.log.info({ kind }, "work came in: stepping away");
		this.options.playing.setAway(true, kind);
	}

	/** Busy keeps the bot away; quiet for resumeMs brings it back. */
	check(): void {
		if (this.options.busy()) {
			this.work("offer");
			return;
		}
		if (this.isAway() && this.now() - this.lastWork >= this.options.resumeMs) {
			this.away = false;
			this.options.log.info("no work: back to the game server");
			this.options.playing.setAway(false, "idle");
		}
	}
}
