// The control an attribute of a robot or item is set with (#919, #1618), from
// the attribute list in contracts/mvm/catalog. A name the list does not have
// is a plain number.

import {
	type AttributeInfo,
	attributeInfo,
} from "@hype/contracts/mvm/catalog/attributes";

/** The control a value is set with, and the value a new row starts at. */
export type AttributeInput =
	| { kind: "cond" | "text"; start: string }
	| { kind: "color"; start: string }
	| { kind: "number"; max?: number; min: number; start: number; step: number }
	| { kind: "switch"; off: string; on: string }
	| { kind: "times"; max: number; min: number; start: number; step: number };

/** Multipliers whose useful value is "none at all". */
const FROM_NONE = new Set(["crit mod disabled"]);

const PLAIN = { kind: "number", min: -10_000, start: 1, step: 1 } as const;

function inputOf(info: AttributeInfo): AttributeInput {
	const { kind, max, min } = info;
	switch (kind) {
		case "color":
			return { kind, start: "16777215" };
		case "cond":
		case "text":
			return { kind, start: "" };
		case "item":
		case "particle":
			return { ...PLAIN, min: 0 };
		case "share":
			return { kind: "number", max: 1, min: 0, start: 0.1, step: 0.05 };
		case "switch":
			return { kind, off: "0", on: "1" };
		case "times": {
			const start = FROM_NONE.has(info.name) ? 0 : 1;
			return { kind, max: max ?? 4, min: min ?? 0, start, step: 0.05 };
		}
		default:
			return min === undefined
				? PLAIN
				: { kind: "number", max, min, start: Math.max(min, 1), step: 1 };
	}
}

/** Whether an attribute is a multiplier, a switch, a colour or a number. */
export function attributeInput(name: string): AttributeInput {
	const info = attributeInfo(name);
	return info ? inputOf(info) : PLAIN;
}

/** The value a picked attribute starts with. */
export function attributeStart(name: string): string {
	const input = attributeInput(name);
	return input.kind === "switch" ? input.on : String(input.start);
}
