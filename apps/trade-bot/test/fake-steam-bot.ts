// SteamBot on fake steam-user / steamcommunity / TradeOfferManager emitters
// (no Steam login anywhere).
import { EventEmitter } from "node:events";

import { loadConfig } from "../src/config";
import {
	type SecurityEvent,
	SteamBot,
	type SteamFactories,
} from "../src/steam";
import { captureLogger } from "./fixtures";

export class FakeClient extends EventEmitter {
	steamID: { getSteamID64: () => string } | null = null;
	logOns: unknown[] = [];
	webLogOns = 0;
	loggedOff = false;
	games: unknown[][] = [];
	personas: unknown[] = [];
	gamesPlayed(apps: unknown[], force?: boolean) {
		this.games.push(apps);
		if (force) {
			throw new Error("the bot must never kick another session");
		}
	}
	setPersona(state: unknown) {
		this.personas.push(state);
	}
	logOn(details: unknown) {
		this.logOns.push(details);
	}
	logOff() {
		this.loggedOff = true;
	}
	webLogOn() {
		if (!this.steamID) {
			// what steam-user does while disconnected
			throw new Error(
				"Cannot log onto steamcommunity.com without first being connected to Steam network"
			);
		}
		this.webLogOns += 1;
	}
}

class FakeManager extends EventEmitter {
	pollInterval = 30_000;
	cookies: string[][] = [];
	shut = false;
	setCookies(cookies: string[], cb: (err: Error | null) => void) {
		this.cookies.push(cookies);
		cb(null);
	}
	shutdown() {
		this.shut = true;
	}
}

export const BOT = "76561198000000001";

export function makeBot(
	env: Record<string, string> = {},
	token: string | null = "refresh-token-value",
	playingStateGraceMs = 60_000
) {
	const { config } = loadConfig({
		BACKEND_URL: "https://hype.example.com",
		BOT_API_TOKEN: "tok_0123456789abcdef0123456789abcdef",
		BOT_HMAC_SECRET: "hmac_0123456789abcdef0123456789abcdef",
		BOT_STEAM_ID: BOT,
		DATA_DIR: "none",
		PLAYING_YIELD_MS: "0",
		STEAM_ACCOUNT_NAME: "hypebot",
		...env,
	});
	const client = new FakeClient();
	const community = new EventEmitter();
	const manager = new FakeManager();
	const events = {
		fatal: [] as { fields?: Record<string, unknown>; reason: string }[],
		ready: 0,
		secrets: [] as string[],
		security: [] as SecurityEvent[],
	};
	let stored = token;
	const factories: SteamFactories = {
		client: () => client as never,
		community: () => community as never,
		manager: () => manager as never,
		totp: () => "ABCDE",
	};
	const bot = new SteamBot({
		config,
		factories,
		handlers: {
			onFatal: (reason, fields) => events.fatal.push({ fields, reason }),
			onNewOffer: () => undefined,
			onPollOffers: () => undefined,
			onReady: () => {
				events.ready += 1;
			},
			onSecret: (v) => events.secrets.push(v),
			onSecurityEvent: (e) => events.security.push(e),
		},
		logger: captureLogger().logger,
		playingStateGraceMs,
		tokens: {
			clear: () => {
				stored = null;
			},
			read: () => stored,
			write: (t) => {
				stored = t;
			},
		},
	});
	return { bot, client, community, events, manager, token: () => stored };
}
