"use client";

// The boxes for an entry of a balance list on a page (#1870): the stats of a
// weapon, or the text of a subtitle.
import {
	type BalanceAttribute,
	type BalanceListId,
	isTextList,
	LINE_TEXT,
	lineText,
} from "@hype/contracts/balance/lists";

import { AttributeFields } from "./attribute-fields";
import { LineField } from "./line-field";

export function BalanceFields({
	list,
	live,
	onChange,
	rows,
}: {
	list: BalanceListId;
	/** What the servers have now. */
	live: readonly BalanceAttribute[];
	onChange: (rows: BalanceAttribute[]) => void;
	rows: readonly BalanceAttribute[];
}) {
	return isTextList(list) ? (
		<LineField
			onChange={(value) => onChange([{ name: LINE_TEXT, value }])}
			value={lineText(rows)}
		/>
	) : (
		<AttributeFields list={list} live={live} onChange={onChange} rows={rows} />
	);
}
