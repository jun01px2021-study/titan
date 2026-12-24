// Steam adapter: steam-user (CM login, refresh tokens, reconnects),
// steamcommunity (web session) and steam-tradeoffer-manager (polling +
// offers + GetTradeStatus). Implements SteamPort for the processor and
// exposes health status. Secrets stay in this module; nothing here logs them
// (and the logger scrubs them anyway, including the web session cookies
// reported through `onSecret`).
//
// Fail closed: every fatal condition goes to `handlers.onFatal` (the process
// exits non-zero) and no handler does anything once the bot is stopped.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Logger } from "pino";
import SteamTotp from "steam-totp";
import TradeOfferManager from "steam-tradeoffer-manager";
import SteamUser from "steam-user";
import SteamCommunity from "steamcommunity";

import { backoffDelay } from "./backoff";
import { Backpack, countKeysIn, holdsAssets } from "./backpack";
import { type BotConfig, hasPasswordLogin, idles } from "./config";
import { GameDetails, type PrivacyCommunity } from "./game-details";
import type { HealthStatus } from "./health";
import { idleServerGame } from "./idle-seat";
import { PlayingStatus } from "./playing";
import { withTimeout } from "./steam-call";
import {
	type EconItemLike,
	mapItem,
	sessionSecrets,
	snapshotOffer,
	type TradeOffer,
} from "./steam-mapping";
import { STEAM_USER_OPTIONS } from "./steam-options";
import { type AskingManager, SteamOrderOffers } from "./steam-order-offers";
import {
	LIVE_SENT_STATES,
	type PayoutManager,
	SteamPayouts,
} from "./steam-payouts";
import { EResult, THROTTLED, TOKEN_REJECTED } from "./steam-results";
import type { TokenStore } from "./token-store";
import type { SteamPort, TradeExchange } from "./trade-wait";
import type { OfferSnapshot } from "./validator";

export { mapItem, sessionSecrets, snapshotOffer } from "./steam-mapping";

/** Kicked off by another login this often within the window → stop instead of flapping. */
const ELSEWHERE_MAX = 3;
const ELSEWHERE_WINDOW_MS = 10 * 60_000;

export interface SecurityEvent {
	kind: "sent-offer";
	offerId: string;
	state: number;
}

export interface SteamBotHandlers {
	/** Unrecoverable: stop everything, exit non-zero. */
	onFatal: (reason: string, fields?: Record<string, unknown>) => void;
	onNewOffer: (offer: OfferSnapshot) => void;
	onPollOffers: (offers: OfferSnapshot[]) => void;
	onReady: () => void;
	/** A runtime credential (web session cookie, access token) to scrub from logs. */
	onSecret: (value: string) => void;
	/** An offer sent from the bot's account: an intruder's, unless the bot made it. */
	onSecurityEvent: (event: SecurityEvent) => void;
}

/** Library constructors (replaced by fakes in tests). */
export interface SteamFactories {
	client: () => SteamUser;
	community: () => SteamCommunity;
	manager: (options: {
		community: SteamCommunity;
		pollData: unknown;
		pollInterval: number;
		steam: SteamUser;
	}) => TradeOfferManager;
	totp: (sharedSecret: string) => string;
}

const realFactories: SteamFactories = {
	client: () => new SteamUser({ ...STEAM_USER_OPTIONS }),
	community: () => new SteamCommunity(),
	manager: (o) =>
		new TradeOfferManager({
			community: o.community,
			dataDirectory: null,
			language: "en", // load asset descriptions (market_hash_name, tradable, craftability)
			pollData: o.pollData,
			pollInterval: o.pollInterval,
			savePollData: false,
			steam: o.steam,
		}),
	totp: (secret) => SteamTotp.generateAuthCode(secret),
};

export class SteamBot implements SteamPort {
	private readonly client: SteamUser;
	private readonly community: SteamCommunity;
	private readonly manager: TradeOfferManager;
	/** The only reader of the bot's own items: Steam refuses two reads at once. */
	private readonly backpack: Backpack;
	/** The only way to send an item; refuses while PAYOUTS_ENABLED is off. */
	readonly payouts: SteamPayouts;
	/** Asks players for items, never gives one; refuses while ORDER_OFFERS_ENABLED is off. */
	readonly orderOffers: SteamOrderOffers;
	private readonly config: BotConfig;
	private readonly gameDetails: GameDetails;
	private readonly log: Logger;
	private readonly tokens: TokenStore;
	private readonly handlers: SteamBotHandlers;
	private readonly factories: SteamFactories;
	private readonly pollDataFile: string | null;
	private usingRefreshToken = false;
	private loginAttempt = 0;
	private reloginTimer: ReturnType<typeof setTimeout> | null = null;
	private webRefreshTimer: ReturnType<typeof setInterval> | null = null;
	private lastWebLogOn = 0;
	private readonly elsewhere: number[] = [];
	private stopped = false;
	/** The game shown; the idle seat (idle-seat.ts) takes it off for work. */
	readonly playing: PlayingStatus;

	/** Read through methods: these flags change from event handlers. */
	isStopped(): boolean {
		return this.stopped;
	}

	private loggedInWithToken(): boolean {
		return this.usingRefreshToken;
	}
	readonly status: HealthStatus = {
		inventoryPaused: false,
		lastPollSuccessAt: null,
		loggedOn: false,
		pollFailures: 0,
		shuttingDown: false,
		startedAt: Date.now(),
		webSessionAt: null,
	};

	constructor(options: {
		config: BotConfig;
		factories?: Partial<SteamFactories>;
		handlers: SteamBotHandlers;
		logger: Logger;
		tokens: TokenStore;
		/** Tests shorten the wait for Steam's first playingState. */
		playingStateGraceMs?: number;
	}) {
		this.config = options.config;
		this.log = options.logger;
		this.tokens = options.tokens;
		this.handlers = options.handlers;
		this.factories = { ...realFactories, ...options.factories };
		this.pollDataFile =
			options.config.DATA_DIR === "none"
				? null
				: join(options.config.DATA_DIR, "poll-data.json");

		this.client = this.factories.client();
		this.community = this.factories.community();
		this.manager = this.factories.manager({
			community: this.community,
			pollData: this.loadPollData(),
			pollInterval: this.config.POLL_INTERVAL_MS,
			steam: this.client,
		});
		this.gameDetails = new GameDetails({
			community: this.community as unknown as PrivacyCommunity,
			config: this.config,
			log: this.log,
		});
		this.backpack = new Backpack({ log: this.log, manager: this.manager });
		this.payouts = new SteamPayouts({
			backpack: this.backpack,
			enabled: this.config.PAYOUTS_ENABLED,
			isStopped: () => this.isStopped(),
			manager: this.manager as unknown as PayoutManager,
		});
		this.orderOffers = new SteamOrderOffers({
			enabled: this.config.ORDER_OFFERS_ENABLED,
			isStopped: () => this.isStopped(),
			manager: this.manager as unknown as AskingManager,
		});
		const { IDLE_SERVER: idle, PLAYING_APP_ID: appId } = this.config;
		// Only the record's id is set: no game until its address is read.
		const unread = this.config.IDLE_SERVER_ID ? null : undefined;
		this.playing = new PlayingStatus({
			appId,
			canPlay: () => !this.isStopped() && this.status.loggedOn,
			game: idle ? idleServerGame(appId, idle) : unread,
			graceMs: options.playingStateGraceMs,
			label: idles(this.config) ? this.config.IDLE_SERVER_NAME : undefined,
			log: this.log,
			send: (apps) => this.client.gamesPlayed(apps as never),
			yieldMs: this.config.PLAYING_YIELD_MS,
		});
		this.wire();
	}

	/* ------------------------------- lifecycle ------------------------------ */

	start(): void {
		this.logOn();
		if (this.isStopped()) {
			return;
		}
		this.webRefreshTimer = setInterval(() => {
			this.refreshWebSession("scheduled");
		}, this.config.WEB_SESSION_REFRESH_MS);
		this.playing.start();
	}

	shutdown(): void {
		if (this.isStopped()) {
			return;
		}
		this.stopped = true;
		this.status.shuttingDown = true;
		if (this.reloginTimer) {
			clearTimeout(this.reloginTimer);
		}
		if (this.webRefreshTimer) {
			clearInterval(this.webRefreshTimer);
		}
		this.playing.stop();
		// shutdown() keeps pollInterval: a late setCookies would restart polling.
		this.manager.pollInterval = -1;
		this.manager.shutdown();
		this.client.logOff();
	}

	private fatal(reason: string, fields: Record<string, unknown> = {}): void {
		this.shutdown();
		this.handlers.onFatal(reason, fields);
	}

	private logOn(): void {
		if (this.isStopped()) {
			return;
		}
		const refreshToken = this.tokens.read();
		this.usingRefreshToken = Boolean(refreshToken);
		if (!(refreshToken || hasPasswordLogin(this.config))) {
			this.fatal("no-refresh-token", {
				hint: "run `bun run login` to store a refresh token",
			});
			return;
		}
		this.log.info(
			{ method: refreshToken ? "refresh-token" : "password+totp" },
			"logging on to Steam"
		);
		if (refreshToken) {
			this.client.logOn({ refreshToken });
		} else {
			this.client.logOn({
				accountName: this.config.STEAM_ACCOUNT_NAME,
				password: this.config.STEAM_PASSWORD as string,
				twoFactorCode: this.factories.totp(
					this.config.STEAM_SHARED_SECRET as string
				),
			});
		}
	}

	private scheduleRelogin(baseMs: number, reason: string): void {
		if (this.isStopped() || this.reloginTimer) {
			return;
		}
		const delay = backoffDelay(this.loginAttempt, {
			baseMs,
			maxMs: 30 * 60_000,
		});
		this.loginAttempt += 1;
		this.log.warn({ delayMs: delay, reason }, "scheduling Steam re-login");
		this.reloginTimer = setTimeout(() => {
			this.reloginTimer = null;
			this.logOn();
		}, delay);
	}

	/** Never throws: webLogOn() throws synchronously while disconnected (steamID null). */
	private refreshWebSession(reason: string): void {
		if (this.isStopped()) {
			return;
		}
		if (!(this.client.steamID && this.status.loggedOn)) {
			this.log.debug({ reason }, "not logged on; web session refresh skipped");
			return;
		}
		const now = Date.now();
		if (now - this.lastWebLogOn < 60_000) {
			return; // throttle
		}
		this.lastWebLogOn = now;
		this.log.info({ reason }, "refreshing Steam web session");
		try {
			this.client.webLogOn();
		} catch (error) {
			this.log.warn({ err: error, reason }, "web session refresh failed");
		}
	}

	private loadPollData(): unknown {
		if (!(this.pollDataFile && existsSync(this.pollDataFile))) {
			return undefined;
		}
		try {
			return JSON.parse(readFileSync(this.pollDataFile, "utf8"));
		} catch {
			return undefined;
		}
	}

	private onLoggedInElsewhere(): void {
		this.playing.kicked();
		const now = Date.now();
		this.elsewhere.push(now);
		while (
			this.elsewhere.length > 0 &&
			now - (this.elsewhere[0] as number) > ELSEWHERE_WINDOW_MS
		) {
			this.elsewhere.shift();
		}
		if (this.elsewhere.length >= ELSEWHERE_MAX) {
			// Another bot (or a person) keeps using this account: stop flapping.
			this.fatal("logged-in-elsewhere-repeatedly", {
				count: this.elsewhere.length,
			});
			return;
		}
		this.scheduleRelogin(60_000, "logged-in-elsewhere");
	}

	private reportSentOffer(offer: TradeOffer): void {
		if (this.isStopped() || !LIVE_SENT_STATES.has(offer.state)) {
			return;
		}
		this.handlers.onSecurityEvent({
			kind: "sent-offer",
			offerId: String(offer.id),
			state: offer.state,
		});
	}

	private wire(): void {
		const { client, community, manager } = this;

		client.on("loggedOn", () => {
			if (this.isStopped()) {
				return;
			}
			this.loginAttempt = 0;
			this.status.loggedOn = true;
			const steamId = client.steamID?.getSteamID64();
			if (steamId !== this.config.BOT_STEAM_ID) {
				this.fatal("wrong-steam-account", {
					expected: this.config.BOT_STEAM_ID,
					steamId,
				});
				return;
			}
			this.log.info({ steamId }, "logged on to Steam");
			// steam-user resets the persona and game on every logon.
			try {
				client.setPersona(SteamUser.EPersonaState.Online);
			} catch (error) {
				this.log.warn({ err: error }, "could not set the persona state");
			}
			this.playing.loggedOn();
		});

		client.on("playingState", (blocked: boolean, playingApp: number) => {
			if (!this.isStopped()) {
				this.playing.onPlayingState(blocked, playingApp);
			}
		});

		client.on("refreshToken", (token: string) => {
			if (this.isStopped()) {
				return;
			}
			try {
				this.tokens.write(token);
				this.log.info("refresh token persisted");
			} catch (error) {
				this.log.error({ err: error }, "could not persist refresh token");
			}
		});

		client.on("steamGuard", (domain, callback, lastCodeWrong) => {
			if (this.isStopped()) {
				return;
			}
			if (domain) {
				this.fatal("email-steam-guard", {
					hint: "a mobile authenticator is required",
				});
				return;
			}
			const secret = this.config.STEAM_SHARED_SECRET;
			if (!secret) {
				this.fatal("steam-guard-code-required", {
					hint: "run `bun run login` to store a refresh token",
				});
				return;
			}
			// Mobile code rejected (clock drift or reused code): wait for the next 30 s window.
			const delay = lastCodeWrong ? 31_000 : 0;
			setTimeout(() => {
				if (!this.isStopped()) {
					callback(this.factories.totp(secret));
				}
			}, delay);
		});

		client.on("webSession", (_sessionId, cookies: string[]) => {
			// webLogOn() resolves asynchronously and can land after shutdown/logOff.
			if (this.isStopped()) {
				return;
			}
			for (const secret of sessionSecrets(cookies)) {
				this.handlers.onSecret(secret);
			}
			manager.setCookies(cookies, (err) => {
				if (this.isStopped()) {
					return;
				}
				if (err) {
					this.log.error({ err }, "setCookies failed");
					this.scheduleWebRetry();
					return;
				}
				this.status.webSessionAt = Date.now();
				this.log.info("web session ready, trade offer polling active");
				this.handlers.onReady();
				this.gameDetails.apply();
			});
		});

		client.on("disconnected", (eresult, msg) => {
			this.status.loggedOn = false;
			// steam-user reconnects by itself (autoRelogin) for non-fatal disconnects.
			this.log.warn({ eresult, msg }, "disconnected from Steam");
		});

		client.on("error", (err) => {
			this.status.loggedOn = false;
			if (this.isStopped()) {
				return;
			}
			const eresult = (err as { eresult?: number }).eresult ?? 0;
			this.log.error({ eresult, message: err.message }, "Steam client error");
			if (this.loggedInWithToken() && TOKEN_REJECTED.has(eresult)) {
				this.tokens.clear();
				if (!hasPasswordLogin(this.config)) {
					// token-only mode: never fall back to a password the host does not have
					this.fatal("refresh-token-rejected", {
						eresult,
						hint: "run `bun run login` to store a new refresh token",
					});
					return;
				}
				this.log.warn("refresh token rejected; falling back to password login");
				this.scheduleRelogin(5000, "token-rejected");
			} else if (THROTTLED.has(eresult)) {
				this.scheduleRelogin(10 * 60_000, "rate-limited");
			} else if (eresult === EResult.LoggedInElsewhere) {
				this.onLoggedInElsewhere();
			} else if (eresult === EResult.InvalidPassword) {
				// wrong credentials: keep trying slowly (operator must fix the secret)
				this.scheduleRelogin(30 * 60_000, "invalid-password");
			} else {
				this.scheduleRelogin(10_000, "error");
			}
		});

		community.on("sessionExpired", () =>
			this.refreshWebSession("community-expired")
		);
		manager.on("sessionExpired", () =>
			this.refreshWebSession("manager-expired")
		);

		manager.on("pollData", (data: unknown) => {
			if (this.isStopped() || !this.pollDataFile) {
				return;
			}
			try {
				writeFileSync(this.pollDataFile, JSON.stringify(data), { mode: 0o600 });
			} catch (error) {
				this.log.warn({ err: error }, "could not save poll data");
			}
		});

		manager.on("pollSuccess", () => {
			if (this.isStopped()) {
				return;
			}
			this.status.lastPollSuccessAt = Date.now();
			if (this.status.pollFailures > 0) {
				this.log.info({ after: this.status.pollFailures }, "polling recovered");
			}
			this.status.pollFailures = 0;
			manager.pollInterval = this.config.POLL_INTERVAL_MS;
		});

		manager.on("pollFailure", (err) => {
			if (this.isStopped()) {
				return;
			}
			this.status.pollFailures += 1;
			// Steam outage / rate limit: back off the poll interval (never below the configured one).
			manager.pollInterval = Math.max(
				this.config.POLL_INTERVAL_MS,
				backoffDelay(this.status.pollFailures, {
					baseMs: this.config.POLL_INTERVAL_MS,
					maxMs: 10 * 60_000,
				})
			);
			this.log.warn(
				{
					failures: this.status.pollFailures,
					message: err.message,
					nextPollMs: manager.pollInterval,
				},
				"trade offer poll failed"
			);
		});

		manager.on("newOffer", (offer: TradeOffer) => {
			if (this.isStopped()) {
				return;
			}
			this.handlers.onNewOffer(snapshotOffer(offer));
		});

		manager.on("sentOfferChanged", (offer: TradeOffer) =>
			this.reportSentOffer(offer)
		);

		manager.on(
			"offerList",
			(_filter, sent: TradeOffer[], received: TradeOffer[]) => {
				if (this.isStopped()) {
					return;
				}
				for (const offer of sent) {
					this.reportSentOffer(offer);
				}
				this.handlers.onPollOffers(received.map(snapshotOffer));
			}
		);
	}

	private scheduleWebRetry(): void {
		setTimeout(() => this.refreshWebSession("setCookies-retry"), 60_000);
	}

	/* ------------------------------- SteamPort ------------------------------ */

	private fetchOffer(offerId: string): Promise<TradeOffer> {
		return withTimeout<TradeOffer>("getOffer", (resolve, reject) =>
			this.manager.getOffer(offerId, (err, offer) =>
				err ? reject(err) : resolve(offer)
			)
		);
	}

	async getOffer(offerId: string): Promise<OfferSnapshot> {
		return snapshotOffer(await this.fetchOffer(offerId));
	}

	async getEscrowDays(offerId: string): Promise<{ me: number; them: number }> {
		const offer = await this.fetchOffer(offerId);
		return withTimeout("getUserDetails", (resolve, reject) =>
			offer.getUserDetails((err, me, them) =>
				err
					? reject(err)
					: resolve({
							me: Number(me.escrowDays) || 0,
							them: Number(them.escrowDays) || 0,
						})
			)
		);
	}

	async accept(offerId: string): Promise<"accepted" | "pending" | "escrow"> {
		const offer = await this.fetchOffer(offerId);
		// Last line of defence: never accept anything that gives items away.
		if (offer.itemsToGive.length > 0 || offer.isOurOffer) {
			throw new Error("refusing to accept an offer that gives items");
		}
		return withTimeout("accept", (resolve, reject) =>
			offer.accept(false, (err, status) =>
				err ? reject(err) : resolve(status)
			)
		);
	}

	async decline(offerId: string): Promise<void> {
		const offer = await this.fetchOffer(offerId);
		await withTimeout<void>("decline", (resolve, reject) =>
			offer.decline((err) => (err ? reject(err) : resolve()))
		);
	}

	/** Cancel an offer sent from the bot account (compromise response; needs no confirmation). */
	async cancelSentOffer(offerId: string): Promise<void> {
		const offer = await this.fetchOffer(offerId);
		if (!offer.isOurOffer) {
			return;
		}
		await withTimeout<void>("cancel", (resolve, reject) =>
			offer.cancel((err) => (err ? reject(err) : resolve()))
		);
	}

	/** GetTradeStatus of the exchange behind an accepted offer, with the received items' new asset ids. */
	async getExchange(offerId: string): Promise<TradeExchange> {
		const offer = await this.fetchOffer(offerId);
		const tradeId = offer.tradeID;
		if (!tradeId) {
			throw new Error("no trade id yet");
		}
		return withTimeout<TradeExchange>("getExchangeDetails", (resolve, reject) =>
			(
				offer as unknown as {
					getExchangeDetails: (
						getDetailsIfFailed: boolean,
						cb: (
							err: Error | null,
							status: number,
							initTime: Date,
							received: EconItemLike[],
							given: EconItemLike[]
						) => void
					) => void;
				}
			).getExchangeDetails(true, (err, status, _init, received, given) => {
				if (err) {
					reject(err);
					return;
				}
				if (given.length > 0) {
					reject(new Error("exchange shows items given by the bot"));
					return;
				}
				resolve({
					received: received.map((i) =>
						mapItem({ ...i, assetid: i.new_assetid ?? i.assetid })
					),
					status,
					tradeId: String(tradeId),
				});
			})
		);
	}

	/** Keys currently in the bot's TF2 inventory (inventory watchdog). */
	async countKeys(): Promise<number> {
		return countKeysIn(await this.backpack.read());
	}

	/** Whether the received items are in the bot's backpack (credit waits until they are). */
	async hasAssets(assetIds: string[]): Promise<boolean> {
		return holdsAssets(await this.backpack.read(), assetIds);
	}

	/** Chat messages from Steam friends (tickets-chat.ts). */
	onFriendMessage(handler: (steamId: string, text: string) => void): void {
		this.client.chat.on("friendMessage", (m) => {
			if (!this.isStopped()) {
				handler(m.steamid_friend.getSteamID64(), m.message_no_bbcode);
			}
		});
	}

	/** Send a chat message. False when the account is not a friend, so it cannot get one. */
	async sendFriendMessage(steamId: string, text: string): Promise<boolean> {
		const { client } = this;
		if (client.myFriends[steamId] !== SteamUser.EFriendRelationship.Friend) {
			return false;
		}
		await client.chat.sendFriendMessage(steamId, text);
		return true;
	}
}
