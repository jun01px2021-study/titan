// Pure input rules of the voucher form (#202, unit-tested in voucher-rules.test.ts).
import {
	VOUCHER_CODE_MAX_LENGTH,
	VOUCHER_CODE_RE,
	VOUCHER_LIMITS,
	type VoucherKind,
} from "@hype/contracts/voucher-discount";
import type { VoucherCreate } from "@hype/contracts/vouchers-admin";
import {
	type DurationChoice,
	durationSeconds,
} from "@/components/admin/pickers/duration";

import type { Preset } from "./grant-rules";
import { parseCents, parseWhole } from "./staff-fields";

/** A code players type, or an item they own. */
export const VOUCHER_SOURCES = ["code", "item"] as const;
export type VoucherSource = (typeof VOUCHER_SOURCES)[number];

export const SOURCE_LABEL: Record<VoucherSource, string> = {
	code: "A code",
	item: "An item",
};

export const KIND_LABEL: Record<VoucherKind, string> = {
	fixed: "Fixed amount",
	percent: "Percentage",
};

const preset =
	(before: string, after: string) =>
	(value: string): Preset => ({ label: `${before}${value}${after}`, value });

export const VALUE_PRESETS: Record<VoucherKind, readonly Preset[]> = {
	fixed: ["1", "5", "10", "20"].map(preset("$", "")),
	percent: ["5", "10", "20", "50"].map(preset("", "%")),
};

/** The form as typed. */
export interface VoucherInput {
	code: string;
	/** The item that becomes the voucher. */
	itemId: string | null;
	/** The items it counts for; null is every item of the shop. */
	itemIds: readonly string[] | null;
	kind: VoucherKind;
	name: string;
	source: VoucherSource;
	uses: string;
	validity: DurationChoice;
	value: string;
}

/** The typed percentage or cents, or why it does not work. */
function amountOff({
	kind,
	value,
}: VoucherInput): { invalid: string } | { value: number } {
	if (kind === "percent") {
		const percent = parseWhole(value);
		return percent && percent <= VOUCHER_LIMITS.percent
			? { value: percent }
			: { invalid: "Enter a percentage from 1 to 100." };
	}
	const cents = parseCents(value);
	return cents && cents <= VOUCHER_LIMITS.fixedCents
		? { value: cents }
		: { invalid: "Enter an amount up to $1,000." };
}

/** What makes it a voucher: the code with its uses, or the item. */
function sourceOf({
	code,
	itemId,
	source,
	uses,
}: VoucherInput):
	| { invalid: string }
	| { fields: Pick<VoucherCreate, "code" | "itemId" | "uses"> } {
	if (source === "item") {
		return itemId
			? { fields: { itemId, uses: 0 } }
			: { invalid: "Pick the item that is the voucher." };
	}
	if (!VOUCHER_CODE_RE.test(code.trim())) {
		return {
			invalid: `Use 3 to ${VOUCHER_CODE_MAX_LENGTH} letters, digits, dashes or underscores for the code.`,
		};
	}
	const most = parseWhole(uses);
	if (most === undefined || most > VOUCHER_LIMITS.uses) {
		return { invalid: "Enter how many purchases it works for." };
	}
	return { fields: { code: code.trim(), uses: most } };
}

/** The voucher to make, or the first thing that is wrong. */
export function buildVoucher(
	input: VoucherInput,
	now: Date
): { body: VoucherCreate } | { invalid: string } {
	const name = input.name.trim();
	if (!name) {
		return { invalid: "Enter a name. Players see it in their cart." };
	}
	const source = sourceOf(input);
	if ("invalid" in source) {
		return source;
	}
	const amount = amountOff(input);
	if ("invalid" in amount) {
		return amount;
	}
	if (input.itemIds?.length === 0) {
		return { invalid: "Pick the items it counts for." };
	}
	const validSeconds = durationSeconds(input.validity, now);
	if (!validSeconds) {
		return {
			invalid: "A voucher always ends. Pick a time or a date in the future.",
		};
	}
	return {
		body: {
			...source.fields,
			itemIds: [...(input.itemIds ?? [])],
			kind: input.kind,
			name,
			validSeconds,
			value: amount.value,
		},
	};
}
