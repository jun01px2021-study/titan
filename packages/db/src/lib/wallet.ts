import {
	COLOURED_GEM_CURRENCIES,
	type ColouredGemCurrency,
} from "@hype/contracts/coloured-gem-rules";
import { fullCents, fullNumber } from "@hype/contracts/number-format";
import type { ClientSession, Types } from "mongoose";

import {
	CURRENCY_FIELDS,
	type Currency,
	type LedgerCurrencyField,
	LedgerEntryModel,
	ProfileModel,
} from "../models/core";
import { moveGemParts } from "./gem-parts";
import { withTransaction } from "./tx";

export { CURRENCY_FIELDS, type Currency } from "../models/core";

/** Better Auth user id (string) or ObjectId. Wallet ops address the Profile by `userId`. */
export type UserIdLike = string | Types.ObjectId;

export interface WalletRef {
	id?: string | Types.ObjectId;
	type: string;
}

export interface WalletOptions {
	meta?: Record<string, unknown>;
	/** Machine-readable reason, e.g. "shop.purchase", "coinflip.win". Required. */
	reason: string;
	/** What caused the change (stored as LedgerEntry.refType / refId). */
	ref?: WalletRef;
	/** Join an existing transaction. Without it the op runs in its own transaction. */
	session?: ClientSession | null;
}

export type Balances = Record<Currency, number>;
export type ColouredGemBalances = Record<ColouredGemCurrency, number>;

const CURRENCY_WORDS: Record<LedgerCurrencyField, string> = {
	bluegems: "blue gems",
	credits: "credits",
	gems: "gems",
	greengems: "green gems",
	luckycoins: "lucky coins",
	redgems: "red gems",
	tickets: "reward tickets",
	tokens: "tokens",
	yellowgems: "yellow gems",
};

/** Players read this on the website and in the game (#2223). */
const notEnough = (currency: LedgerCurrencyField, required: number): string => {
	const words = CURRENCY_WORDS[currency];
	const amount =
		currency === "credits"
			? fullCents(required)
			: `${fullNumber(required)} ${words}`;
	return `Not enough ${words}: this needs ${amount}.`;
};

export class InsufficientFunds extends Error {
	readonly code = "INSUFFICIENT_FUNDS";
	readonly currency: LedgerCurrencyField;
	readonly required: number;
	constructor(
		currency: LedgerCurrencyField,
		required: number,
		message = notEnough(currency, required)
	) {
		super(message);
		this.name = "InsufficientFunds";
		this.currency = currency;
		this.required = required;
	}
}

export class WalletError extends Error {
	readonly code: "PROFILE_NOT_FOUND" | "INVALID_AMOUNT" | "INVALID_CURRENCY";
	constructor(code: WalletError["code"], message: string) {
		super(message);
		this.name = "WalletError";
		this.code = code;
	}
}

function assertAmount(amount: number): void {
	if (!Number.isSafeInteger(amount) || amount <= 0) {
		throw new WalletError(
			"INVALID_AMOUNT",
			`Amount must be a positive integer, got ${amount}`
		);
	}
}

/** Credits are stored in cents. 12.34 → 1234. */
export const toCents = (dollars: number): number => Math.round(dollars * 100);
/** 1234 → "12.34" */
export const formatCredits = (cents: number): string =>
	(cents / 100).toFixed(2);

/** One applied balance change, as reported to the wallet observer. */
export interface WalletChange {
	balanceAfter: number;
	currency: LedgerCurrencyField;
	delta: number;
	reason: string;
	refId?: string;
	refType?: string;
	userId: string;
}

export type WalletObserver = (changes: WalletChange[]) => void;

let walletObserver: WalletObserver | null = null;

/**
 * Register the observer of applied wallet changes (the server records them on
 * the request's wide event as `economy`). It runs after the ledger rows are
 * written, inside the transaction, so a retried transaction reports again;
 * it must be synchronous and must not throw (errors are swallowed).
 */
export function setWalletObserver(observer: WalletObserver | null): void {
	walletObserver = observer;
}

function reportChanges(changes: WalletChange[]): void {
	if (!walletObserver || changes.length === 0) {
		return;
	}
	try {
		walletObserver(changes);
	} catch {
		// Observability must never fail a wallet operation.
	}
}

/**
 * How a change of gems moves their withdrawable part; null when it has none.
 * A withdrawal of more than that part holds is refused.
 */
async function gemPartOf(
	userId: UserIdLike,
	delta: number,
	{ meta, reason, ref }: WalletOptions,
	session: ClientSession
): Promise<{ after: number; before: number } | null> {
	if (delta === 0) {
		return null;
	}
	const refId = ref?.id ? String(ref.id) : undefined;
	const move = { delta, meta, reason, refId, refType: ref?.type };
	const part = await moveGemParts(userId, move, session);
	if (part && part.after < 0) {
		throw new InsufficientFunds(
			"gems",
			-delta,
			`Only ${part.before} of your gems can be withdrawn, ${-delta} required`
		);
	}
	return part;
}

/**
 * One change of balances of ONE kind of wallet: `fields` are the only
 * currencies it may touch, so coloured gems and the others never meet in one.
 */
async function applyTo<F extends LedgerCurrencyField>(
	fields: readonly F[],
	userId: UserIdLike,
	deltas: Partial<Record<F, number>>,
	options: WalletOptions
): Promise<Record<F, number>> {
	const entries = Object.entries(deltas).filter(([, v]) => v !== 0) as [
		F,
		number,
	][];
	for (const [currency, delta] of entries) {
		if (!fields.includes(currency)) {
			throw new WalletError("INVALID_CURRENCY", `Unknown currency ${currency}`);
		}
		assertAmount(Math.abs(delta));
	}
	const gems = entries.find(([currency]) => currency === "gems")?.[1] ?? 0;
	return await withTransaction(
		async (session) => {
			const filter: Record<string, unknown> = { userId };
			const inc: Record<string, number> = {};
			for (const [currency, delta] of entries) {
				inc[currency] = delta;
				if (delta < 0) {
					filter[currency] = { $gte: -delta };
				}
			}
			// Read in this transaction: a second change at once conflicts and retries.
			const part = await gemPartOf(userId, gems, options, session);
			const update = part
				? { $inc: inc, $set: { gemsWithdrawable: part.after } }
				: { $inc: inc };
			const projection = Object.fromEntries(fields.map((c) => [c, 1]));
			const updated = entries.length
				? await ProfileModel.findOneAndUpdate(filter, update, {
						projection,
						returnDocument: "after",
						session,
					}).lean<Partial<Record<F, number>>>()
				: await ProfileModel.findOne({ userId }, projection, {
						session,
					}).lean<Partial<Record<F, number>>>();
			if (!updated) {
				const current = await ProfileModel.findOne({ userId }, projection, {
					session,
				}).lean<Partial<Record<F, number>>>();
				if (!current) {
					throw new WalletError(
						"PROFILE_NOT_FOUND",
						`No profile for user ${String(userId)}`
					);
				}
				const short = entries.find(
					([cur, d]) => d < 0 && (current[cur] ?? 0) < -d
				);
				const [shortCurrency, shortDelta] = short ??
					entries[0] ?? ["credits" as const, 0];
				throw new InsufficientFunds(shortCurrency, -shortDelta);
			}
			const balances = Object.fromEntries(
				fields.map((c) => [c, updated[c] ?? 0])
			) as Record<F, number>;
			if (entries.length) {
				await LedgerEntryModel.insertMany(
					entries.map(([currency, delta]) => ({
						balanceAfter: balances[currency],
						currency,
						delta,
						gemsWithdrawable:
							part && currency === "gems"
								? part.after - part.before
								: undefined,
						meta: options.meta,
						reason: options.reason,
						refId: options.ref?.id ? String(options.ref.id) : undefined,
						refType: options.ref?.type,
						userId,
					})),
					{ session }
				);
				reportChanges(
					entries.map(([currency, delta]) => ({
						balanceAfter: balances[currency],
						currency,
						delta,
						reason: options.reason,
						refId: options.ref?.id ? String(options.ref.id) : undefined,
						refType: options.ref?.type,
						userId: String(userId),
					}))
				);
			}
			return balances;
		},
		{ session: options.session }
	);
}

/**
 * Atomically apply several deltas (possibly across currencies) to ONE profile.
 * Negative deltas are guarded with `$gte` so balances never go below zero;
 * throws `InsufficientFunds` (for the first currency that is short) otherwise.
 * Appends one LedgerEntry per non-zero delta. Returns balances after the op.
 * A gem change moves the withdrawable part with it (./gem-parts).
 */
export const applyDeltas = (
	userId: UserIdLike,
	deltas: Partial<Record<Currency, number>>,
	options: WalletOptions
): Promise<Balances> => applyTo(CURRENCY_FIELDS, userId, deltas, options);

/**
 * `applyDeltas` for coloured gems (#184), and for nothing else: they have a
 * door of their own, so no change of balances can turn them into gems, credits
 * or Lucky Coins, and no shop, trade or gift can take them.
 */
export const applyColouredGems = (
	userId: UserIdLike,
	deltas: Partial<ColouredGemBalances>,
	options: WalletOptions
): Promise<ColouredGemBalances> =>
	applyTo(COLOURED_GEM_CURRENCIES, userId, deltas, options);

/** Remove `amount` of `currency`. Throws InsufficientFunds. Returns the new balance. */
export async function debit(
	userId: UserIdLike,
	currency: Currency,
	amount: number,
	options: WalletOptions
): Promise<number> {
	assertAmount(amount);
	const balances = await applyDeltas(userId, { [currency]: -amount }, options);
	return balances[currency];
}

/** Add `amount` of `currency`. Returns the new balance. */
export async function credit(
	userId: UserIdLike,
	currency: Currency,
	amount: number,
	options: WalletOptions
): Promise<number> {
	assertAmount(amount);
	const balances = await applyDeltas(userId, { [currency]: amount }, options);
	return balances[currency];
}

/** Move `amount` from one user to another in a single transaction. */
export async function transfer(
	fromUserId: UserIdLike,
	toUserId: UserIdLike,
	currency: Currency,
	amount: number,
	options: WalletOptions
): Promise<{ from: number; to: number }> {
	assertAmount(amount);
	if (String(fromUserId) === String(toUserId)) {
		throw new WalletError("INVALID_AMOUNT", "Cannot transfer to yourself");
	}
	return await withTransaction(
		async (session) => {
			const opts = { ...options, session };
			const from = await debit(fromUserId, currency, amount, {
				...opts,
				meta: { ...options.meta, to: String(toUserId) },
			});
			const to = await credit(toUserId, currency, amount, {
				...opts,
				meta: { ...options.meta, from: String(fromUserId) },
			});
			return { from, to };
		},
		{ session: options.session }
	);
}

/** A row of an older ledger, moved in with its own id and date. */
export interface ImportedRow {
	_id: Types.ObjectId;
	createdAt: Date;
	delta: number;
	meta?: Record<string, unknown>;
	reason: string;
	refId?: string;
	refType?: string;
}

/**
 * Moves rows of an older ledger of `currency` (oldest first) into this one and
 * adds them to the balance. They keep their ids, so a second try fails instead
 * of paying twice, and their dates, except behind a row that is already here:
 * the newest row always holds the balance. Returns what was added.
 */
export async function importLedger(
	userId: UserIdLike,
	currency: Currency,
	rows: ImportedRow[],
	session: ClientSession
): Promise<number> {
	const balances = await getBalances(userId, session);
	if (!balances) {
		throw new WalletError(
			"PROFILE_NOT_FOUND",
			`No profile for user ${String(userId)}`
		);
	}
	const last = await LedgerEntryModel.findOne(
		{ currency, userId },
		{ createdAt: 1 }
	)
		.sort({ createdAt: -1, _id: -1 })
		.session(session)
		.lean<{ createdAt: Date }>();
	const earliest = last ? last.createdAt.getTime() + 1 : 0;
	let balance = balances[currency];
	const entries = rows.map((row) => {
		const delta = Math.max(row.delta, 0 - balance);
		balance += delta;
		return {
			...row,
			balanceAfter: balance,
			createdAt: new Date(Math.max(row.createdAt.getTime(), earliest)),
			currency,
			delta,
			userId,
		};
	});
	const added = balance - balances[currency];
	await ProfileModel.updateOne(
		{ userId },
		{ $inc: { [currency]: added } },
		{ session }
	);
	await LedgerEntryModel.insertMany(entries, { session });
	return added;
}

/** Read balances (no lock). */
export async function getBalances(
	userId: UserIdLike,
	session?: ClientSession | null
): Promise<Balances | null> {
	const projection = Object.fromEntries(CURRENCY_FIELDS.map((c) => [c, 1]));
	const doc = await ProfileModel.findOne({ userId }, projection, {
		session,
	}).lean<Partial<Balances>>();
	if (!doc) {
		return null;
	}
	return Object.fromEntries(
		CURRENCY_FIELDS.map((c) => [c, doc[c] ?? 0])
	) as Balances;
}
