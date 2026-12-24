// The order the poses are listed in (#1968): the most different ones first. The
// ids were put in a row by comparing the drawn figures: each next one is the
// pose that differs most from all before it. A pose TF2 adds later stands
// behind them, in the order of the item data.
import { isPoseKind } from "@hype/contracts/poses";

import ORDER from "./pose-order.json";

const PLACES = new Map(ORDER.map((id, place) => [id, place]));

/** `items` with the poses last, in their order; everything else stays put. */
export function inPoseOrder<T extends { id: string; kind: string }>(
	items: readonly T[]
): T[] {
	const place = ({ id, kind }: T) =>
		isPoseKind(kind) ? (PLACES.get(id) ?? PLACES.size) : -1;
	return items.toSorted((a, b) => place(a) - place(b));
}
