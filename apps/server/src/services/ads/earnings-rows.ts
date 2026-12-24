// The rows of the ad earnings page (titantf/titan#953), one a day, source and
// place, built from three records: our own counts, the figures staff typed in
// and the paid invoices of sponsored servers. A number nobody has stays null.
import {
	AD_SOURCES,
	type AdEarningsRow,
	type AdFigure,
	type AdMoney,
} from "@hype/contracts/ad-earnings";

/** Our counts of one day, source and place, all lines together. */
export interface CountBucket {
	day: string;
	opened: number;
	place: string;
	shown: number;
	source: "line" | "message";
}

/** Paid invoices of one day and sponsored server, in US cents. */
export interface InvoiceBucket {
	cents: number;
	day: string;
	place: string;
}

/** Adds money to a list that has one entry a currency. */
export function addMoney(list: AdMoney[] | null, money: AdMoney): AdMoney[] {
	const others = (list ?? []).filter((m) => m.currency !== money.currency);
	const same = list?.find((m) => m.currency === money.currency);
	return [
		...others,
		{ cents: money.cents + (same?.cents ?? 0), currency: money.currency },
	].sort((a, b) => a.currency.localeCompare(b.currency));
}

/** Two networks on the same place and day stay two rows (#953 compares them). */
const keyOf = (row: Omit<AdEarningsRow, "earned" | "opened" | "shown">) =>
	[row.day, row.source, row.place, row.payer ?? ""].join("|");

const byDaySourcePlace = (a: AdEarningsRow, b: AdEarningsRow) =>
	b.day.localeCompare(a.day) ||
	AD_SOURCES.indexOf(a.source) - AD_SOURCES.indexOf(b.source) ||
	a.place.localeCompare(b.place) ||
	(a.payer ?? "").localeCompare(b.payer ?? "");

/** Every day something is known of, newest first. */
export function earningsRows(
	counts: CountBucket[],
	figures: AdFigure[],
	invoices: InvoiceBucket[]
): AdEarningsRow[] {
	const rows = new Map<string, AdEarningsRow>();
	const rowOf = (
		at: Pick<AdEarningsRow, "day" | "payer" | "place" | "source">
	): AdEarningsRow => {
		const key = keyOf(at);
		const row = rows.get(key) ?? {
			...at,
			earned: null,
			opened: null,
			shown: null,
		};
		rows.set(key, row);
		return row;
	};

	for (const { day, opened, place, shown, source } of counts) {
		const row = rowOf({ day, payer: null, place, source });
		row.shown = (row.shown ?? 0) + shown;
		// The game chat cannot tell who opens the address.
		row.opened = source === "message" ? (row.opened ?? 0) + opened : null;
	}
	for (const figure of figures) {
		const { cents, currency, day, place, source } = figure;
		const slot = source === "slot";
		const row = rowOf({
			day,
			payer: slot ? figure.payer : null,
			place,
			source,
		});
		if (slot) {
			row.shown = figure.shown;
			row.opened = figure.opened;
		}
		if (cents !== null) {
			row.earned = addMoney(row.earned, { cents, currency });
		}
	}
	for (const { cents, day, place } of invoices) {
		const row = rowOf({ day, payer: null, place, source: "server" });
		row.earned = addMoney(row.earned, { cents, currency: "USD" });
	}
	return [...rows.values()].sort(byDaySourcePlace);
}
