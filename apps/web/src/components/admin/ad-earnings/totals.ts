// The sums of the ad earnings page (titantf/titan#953). A missing number is
// never counted as 0: every sum also says on how many days it is missing, and
// money in different currencies is never added together.
import {
	AD_NUMBERS,
	AD_SOURCES,
	type AdEarningsRow,
	type AdMoney,
	type AdSource,
} from "@hype/contracts/ad-earnings";

export interface Total<T> {
	/** Days that have a row but not this number. */
	missing: number;
	/** Null when no row has it. */
	value: T | null;
}

export interface Totals {
	earned: Total<AdMoney[]>;
	opened: Total<number>;
	shown: Total<number>;
}

/** One line of the table: a day, or the whole period when `day` is null. */
export interface EarningsLine extends Totals {
	day: string | null;
	key: string;
	payer: string | null;
	place: string;
	source: AdSource;
}

export const SOURCE_LABELS: Record<AdSource, string> = {
	line: "Sponsor line in game",
	message: "Sponsor line on the chat page",
	server: "Sponsored servers",
	slot: "Ad slots",
};

type Field = "earned" | "opened" | "shown";

const missingDays = (rows: readonly AdEarningsRow[], field: Field) =>
	new Set(rows.filter((row) => row[field] === null).map((row) => row.day)).size;

function countTotal(
	rows: readonly AdEarningsRow[],
	field: "opened" | "shown"
): Total<number> {
	let value: number | null = null;
	for (const row of rows) {
		const count = row[field];
		if (count !== null) {
			value = (value ?? 0) + count;
		}
	}
	return { missing: missingDays(rows, field), value };
}

function moneyTotal(rows: readonly AdEarningsRow[]): Total<AdMoney[]> {
	const sums = new Map<string, number>();
	let known = false;
	for (const { earned } of rows) {
		if (earned === null) {
			continue;
		}
		known = true;
		for (const { cents, currency } of earned) {
			sums.set(currency, (sums.get(currency) ?? 0) + cents);
		}
	}
	const value = [...sums]
		.map(([currency, cents]) => ({ cents, currency }))
		.sort((a, b) => a.currency.localeCompare(b.currency));
	return { missing: missingDays(rows, "earned"), value: known ? value : null };
}

export const totalsOf = (rows: readonly AdEarningsRow[]): Totals => ({
	earned: moneyTotal(rows),
	opened: countTotal(rows, "opened"),
	shown: countTotal(rows, "shown"),
});

/** The rows of one source and one place; "all" keeps every one. */
export const filterRows = <T extends { place: string; source: AdSource }>(
	rows: readonly T[],
	{ place, source }: { place: string; source: string }
): T[] =>
	rows.filter(
		(row) =>
			(place === "all" || row.place === place) &&
			(source === "all" || row.source === source)
	);

/** A line per day, or with `whole` one per source, place and network. */
export function earningsLines(
	rows: readonly AdEarningsRow[],
	whole: boolean
): EarningsLine[] {
	const groups = new Map<string, AdEarningsRow[]>();
	for (const row of rows) {
		const key = JSON.stringify([
			whole ? "" : row.day,
			row.source,
			row.place,
			row.payer,
		]);
		const group = groups.get(key);
		if (group) {
			group.push(row);
		} else {
			groups.set(key, [row]);
		}
	}
	const lines = [...groups].flatMap(([key, group]): EarningsLine[] => {
		const [first] = group;
		return first
			? [
					{
						...totalsOf(group),
						day: whole ? null : first.day,
						key,
						payer: first.payer,
						place: first.place,
						source: first.source,
					},
				]
			: [];
	});
	return whole
		? lines.sort(
				(a, b) => AD_SOURCES.indexOf(a.source) - AD_SOURCES.indexOf(b.source)
			)
		: lines;
}

/** What stands in place of a number that is not there. */
export function missingText(source: AdSource, field: Field): string {
	if (field === "earned") {
		return "Not known";
	}
	const origin = AD_NUMBERS[source][field];
	if (origin === "none") {
		return "Does not apply";
	}
	return origin === "uncounted" ? "Cannot be counted" : "Not known";
}
