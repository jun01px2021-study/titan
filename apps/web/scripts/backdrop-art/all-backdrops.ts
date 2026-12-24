import { flairOfKind } from "@hype/contracts/flair-catalog";

/** Every backdrop a player can wear: the pieces of the themes are items too. */
export const allBackdrops = (): string[] =>
	flairOfKind("backdrop").map(({ id }) => id);
