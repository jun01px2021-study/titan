// The colours a name tag's picture and "Tag colour" line show (#1534).
import { tagPaint } from "@hype/contracts/name-tags";

/**
 * The colours of a name tag written with colour codes, in reading order and
 * comma separated ("#5773f1,#6a74ee"). Undefined for every other item, and
 * for a painted copy: that one shows its paint.
 */
export const tagColours = (item: {
	colouredName?: string;
	function?: string | null;
	name: string;
	paint?: unknown;
	type?: string | null;
}): string | undefined =>
	item.paint
		? undefined
		: tagPaint({
				colouredName: item.colouredName,
				function: item.function,
				name: item.name,
				type: item.type ?? undefined,
			});
