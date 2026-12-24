import {
	flairOfKind,
	THEME_FLAIR,
	themePieceId,
} from "@hype/contracts/flair-catalog";

/** Every backdrop a player can wear: the items and the themes' own pieces. */
export const allBackdrops = (): string[] => [
	...flairOfKind("backdrop").map(({ id }) => id),
	...THEME_FLAIR.flatMap(({ id }) => themePieceId(id, "backdrop") ?? []),
];
