"use client";

import { STAFF_ITEM_FIELD_BY_KEY } from "@hype/contracts/staff-item-registry";
import { Input } from "@hype/ui/components/input";
import { useEffect, useState } from "react";

import { useShownZone } from "@/hooks/use-viewer-zone";
import { zonePlace } from "@/lib/zone";
import {
	inZone,
	storedDraft,
	typedDraft,
	type ZonedDraft,
} from "@/lib/zoned-input";

import { EditorField, fieldId } from "./editor-inputs";

/** The stored value of a draft: epoch ms, 0 while there is no date. */
const msOf = ({ instant }: ZonedDraft): number =>
	instant ? Math.max(0, Date.parse(instant)) : 0;

/** "On sale from" or "On sale until", typed on the viewer's clock. */
export function SaleDateField({
	field,
	locked,
	onChange,
	value,
}: {
	field: "saleEndsAt" | "saleStartsAt";
	locked: boolean;
	onChange: (ms: number) => void;
	/** Epoch ms, 0 for no date. */
	value: number;
}) {
	const zone = useShownZone();
	const [draft, setDraft] = useState(() => storedDraft(value));
	// The value changed from outside (reset, a revert): show it.
	useEffect(() => {
		setDraft((old) => (msOf(old) === value ? old : storedDraft(value)));
	}, [value]);
	return (
		<EditorField
			field={field}
			help={`On your clock (${zonePlace(zone)}). ${STAFF_ITEM_FIELD_BY_KEY[field].help}`}
			locked={locked}
		>
			<Input
				className="max-w-60 tabular-nums"
				disabled={locked}
				id={fieldId(field)}
				onChange={(e) => {
					const next = typedDraft(e.target.value, zone);
					setDraft(next);
					onChange(msOf(next));
				}}
				type="datetime-local"
				value={inZone(draft, zone).text}
			/>
		</EditorField>
	);
}
