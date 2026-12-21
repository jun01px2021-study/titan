// Trade holds (escrow) before an order (#1253). Steam's IEconService
// GetTradeHoldDurations says how long a trade with this player would be held
// right now: up to 15 days without the Steam Guard Mobile Authenticator, and
// after a new device, password reset or Steam Guard change. Like scrap.tf,
// marketplace.tf and mannco.store, the bot never takes a held trade: a known
// hold refuses the order with the days and how to end it. When Steam cannot
// be asked (no trade link, no API key, Steam down) the order goes ahead and
// is marked "unknown": the bot checks the hold again on every offer
// (getUserDetails) and declines or holds a held one.
import { tradeOfferPartner } from "@hype/contracts/tf2-trading/steam";
import { ProfileModel } from "@hype/db";
import { tryToSteamId64 } from "@hype/db/lib/steamid";

import type { ObjectId } from "../commerce/types";
import type { TradebotConfig } from "./config";
import { TradebotError } from "./errors";
import { AUTHENTICATOR_HELP_URL, tradeHoldMessage } from "./messages";

export const HOLD_DURATIONS_URL =
	"https://api.steampowered.com/IEconService/GetTradeHoldDurations/v1/";
const DAY_S = 86_400;
const STEAM_TIMEOUT_MS = 5000;
/** One answer per player for this long (Steam's Web API has a daily call cap). */
const CACHE_MS = 10 * 60_000;
/** The `token` of a Steam trade link. */
const TOKEN = /^[\w-]{4,32}$/u;

export interface TradeHold {
	checkedAt: string;
	/** Whole days Steam would hold a trade sent now (0 = instant). */
	days: number;
	/** When a trade sent now would be released; null without a hold. */
	endsAt: string | null;
	/** Why the hold is unknown. */
	reason?: string;
	/** clear = no hold; held = Steam would hold the trade; unknown = Steam could not be asked. */
	status: "clear" | "held" | "unknown";
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** The access token of the player's own trade link (null: missing, or another account's link). */
export function tradeTokenOf(tradeUrl: string, steamId: string): string | null {
	const url = tradeUrl.trim();
	const partner = tradeOfferPartner(url);
	if (!(partner && tryToSteamId64(partner) === steamId)) {
		return null;
	}
	const token = new URLSearchParams(url.split("?")[1] ?? "").get("token");
	return token && TOKEN.test(token) ? token : null;
}

/** Seconds of the player's hold ("their_escrow") in Steam's answer; null when malformed. */
export function holdSecondsOf(body: unknown): number | null {
	const seconds = (
		body as {
			response?: { their_escrow?: { escrow_end_duration_seconds?: unknown } };
		} | null
	)?.response?.their_escrow?.escrow_end_duration_seconds;
	const value = typeof seconds === "string" ? Number(seconds) : seconds;
	return typeof value === "number" && Number.isFinite(value) && value >= 0
		? value
		: null;
}

const notChecked = (reason: string, now: Date): TradeHold => ({
	checkedAt: now.toISOString(),
	days: 0,
	endsAt: null,
	reason,
	status: "unknown",
});

/** Ask Steam how long a trade with this player would be held. Never throws. */
export async function fetchTradeHold(
	input: { apiKey: string; steamId: string; token: string },
	fetchFn: FetchFn = fetch,
	now = new Date()
): Promise<TradeHold> {
	const query = new URLSearchParams({
		key: input.apiKey,
		steamid_target: input.steamId,
		trade_offer_access_token: input.token,
	});
	try {
		const res = await fetchFn(`${HOLD_DURATIONS_URL}?${query}`, {
			signal: AbortSignal.timeout(STEAM_TIMEOUT_MS),
		});
		if (!res.ok) {
			return notChecked(
				res.status === 429 ? "STEAM_RATE_LIMIT" : "STEAM_ERROR",
				now
			);
		}
		const seconds = holdSecondsOf(await res.json());
		if (seconds === null) {
			return notChecked("STEAM_ERROR", now);
		}
		const days = Math.ceil(seconds / DAY_S);
		return {
			checkedAt: now.toISOString(),
			days,
			endsAt:
				days > 0
					? new Date(now.getTime() + seconds * 1000).toISOString()
					: null,
			status: days > 0 ? "held" : "clear",
		};
	} catch {
		return notChecked("STEAM_UNAVAILABLE", now);
	}
}

const cache = new Map<string, { at: number; hold: TradeHold }>();

/** Test hook: forget cached answers. */
export const clearTradeHoldCache = (): void => cache.clear();

/** The player's current trade hold (cached for a few minutes per player). */
export async function tradeHoldFor(
	userId: string | ObjectId,
	config: Pick<TradebotConfig, "steamApiKey">,
	fetchFn: FetchFn = fetch,
	now = new Date()
): Promise<TradeHold> {
	const key = String(userId);
	const hit = cache.get(key);
	if (hit && now.getTime() - hit.at < CACHE_MS) {
		return hit.hold;
	}
	if (!config.steamApiKey) {
		return notChecked("NO_API_KEY", now);
	}
	const profile = await ProfileModel.findOne(
		{ userId },
		"steamId tradeUrl"
	).lean<{ steamId?: string; tradeUrl?: string }>();
	const steamId = profile?.steamId ?? "";
	const token = tradeTokenOf(profile?.tradeUrl ?? "", steamId);
	const hold = token
		? await fetchTradeHold(
				{ apiKey: config.steamApiKey, steamId, token },
				fetchFn,
				now
			)
		: notChecked("NO_TRADE_LINK", now);
	if (hold.status !== "unknown") {
		cache.set(key, { at: now.getTime(), hold });
	}
	return hold;
}

/** Refuse an order while Steam would hold the trade (409 TRADE_HOLD, with the days). */
export function assertNoTradeHold(hold: TradeHold): void {
	if (hold.status === "held") {
		throw new TradebotError(409, "TRADE_HOLD", tradeHoldMessage(hold.days), {
			details: {
				days: hold.days,
				endsAt: hold.endsAt,
				help: AUTHENTICATOR_HELP_URL,
			},
		});
	}
}

/** What the order keeps of the check (admin view, player status). */
export const holdOnOrder = (hold: TradeHold) => ({
	checkedAt: new Date(hold.checkedAt),
	days: hold.days,
	...(hold.endsAt ? { endsAt: new Date(hold.endsAt) } : {}),
	status: hold.status,
});
