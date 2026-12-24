// Ledger reasons of the coloured gems (#184). ./ledger adds them to its list.
import {
	COLOURED_GEM_SOURCES,
	type ColouredGemSource,
	colouredGemReason,
} from "./coloured-gem-rules";

const EARNED = Object.fromEntries(
	Object.entries(COLOURED_GEM_SOURCES).map(([source, { ledger }]) => [
		colouredGemReason(source as ColouredGemSource),
		{ group: "rewards" as const, text: ledger },
	])
);

export const COLOURED_GEM_LEDGER_REASONS = {
	...EARNED,
	"coloured-gems.change": {
		group: "exchange" as const,
		text: "Changed gem colour",
	},
	"coloured-gems.spend": {
		group: "shop" as const,
		text: "Bought with coloured gems",
	},
};
