// Logging on to Steam: with the stored refresh token, or the password and a
// mobile code, and again after an error. A rejected token without a password,
// a Steam Guard code the bot cannot make and another login that keeps taking
// the account are fatal. Secrets are never logged here.
import type { Logger } from "pino";
import type SteamUser from "steam-user";

import { backoffDelay } from "./backoff";
import { type BotConfig, hasPasswordLogin } from "./config";
import type { HealthStatus } from "./health";
import type { PlayingStatus } from "./playing";
import type { SteamFactories } from "./steam";
import { EResult, THROTTLED, TOKEN_REJECTED } from "./steam-results";
import type { TokenStore } from "./token-store";

/** Kicked off by another login this often within the window → stop instead of flapping. */
const ELSEWHERE_MAX = 3;
const ELSEWHERE_WINDOW_MS = 10 * 60_000;

interface SteamLogonDeps {
	client: SteamUser;
	config: BotConfig;
	factories: Pick<SteamFactories, "totp">;
	/** Unrecoverable: stops the bot. */
	fatal: (reason: string, fields?: Record<string, unknown>) => void;
	isStopped: () => boolean;
	log: Logger;
	playing: Pick<PlayingStatus, "kicked">;
	status: HealthStatus;
	tokens: TokenStore;
}

export class SteamLogon {
	private readonly client: SteamUser;
	private readonly config: BotConfig;
	private readonly factories: SteamLogonDeps["factories"];
	private readonly fatal: SteamLogonDeps["fatal"];
	private readonly isStopped: () => boolean;
	private readonly log: Logger;
	private readonly playing: SteamLogonDeps["playing"];
	private readonly status: HealthStatus;
	private readonly tokens: TokenStore;
	private usingRefreshToken = false;
	private loginAttempt = 0;
	private reloginTimer: ReturnType<typeof setTimeout> | null = null;
	private readonly elsewhere: number[] = [];

	constructor(deps: SteamLogonDeps) {
		this.client = deps.client;
		this.config = deps.config;
		this.factories = deps.factories;
		this.fatal = deps.fatal;
		this.isStopped = deps.isStopped;
		this.log = deps.log;
		this.playing = deps.playing;
		this.status = deps.status;
		this.tokens = deps.tokens;
	}

	/** Read through a method: the flag changes from event handlers. */
	private loggedInWithToken(): boolean {
		return this.usingRefreshToken;
	}

	/** steam-user `loggedOn`: the next problem starts with a short wait again. */
	succeeded(): void {
		this.loginAttempt = 0;
	}

	/** The bot stops: no login any more. */
	stop(): void {
		if (this.reloginTimer) {
			clearTimeout(this.reloginTimer);
		}
	}

	logOn(): void {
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

	wire(): void {
		const { client } = this;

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
	}
}
