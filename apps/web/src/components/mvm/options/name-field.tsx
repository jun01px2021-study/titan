"use client";

// A name that is typed or searched for (#1618): spawn points, templates and
// every other list the mission or the map brings.

import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { Button } from "@hype/ui/components/button";
import { SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { TextField } from "../fields";
import { TOUCH_ICON } from "../touch";
import type { FieldLook } from "./field-label";
import { SearchPicker } from "./search-picker";

/** The magnifier beside a box with a name. */
export function PickButton({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) {
	return (
		<Button
			aria-label={`Search: ${label}`}
			className={TOUCH_ICON}
			onClick={onClick}
			size="icon"
			variant="outline"
		>
			<SearchIcon />
		</Button>
	);
}

export function NameField({
	names,
	onChange,
	value,
	...look
}: FieldLook & {
	names: readonly string[];
	onChange: (value: string) => void;
	value: string;
}) {
	const [open, setOpen] = useState(false);
	const index = useMemo(
		() =>
			searchIndex(
				[...new Set(names)].map((name) => ({ name })),
				(entry) => entry
			),
		[names]
	);
	return (
		<TextField {...look} onChange={onChange} value={value}>
			{names.length > 0 ? (
				<PickButton label={look.label} onClick={() => setOpen(true)} />
			) : null}
			<SearchPicker
				description="Search by name."
				index={index}
				onOpenChange={setOpen}
				onPick={({ name }) => onChange(name)}
				open={open}
				rowOf={({ name }) => ({
					added: name === value,
					group: look.group ?? "other",
					label: name,
					name,
				})}
				title={look.label}
			/>
		</TextField>
	);
}
