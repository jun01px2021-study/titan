"use client";

// A name that is typed or searched for (#1618): icons, spawn points,
// templates, map objects and every other list the game, the map or the
// mission brings. The list loads when the search opens.

import { Button } from "@hype/ui/components/button";
import { SearchIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { InfoTip } from "@/components/mvm/options/tip";
import type { NameEntry } from "@/lib/mvm/names/entry";
import type { NameKind } from "@/lib/mvm/names/own";
import { TextField } from "../fields";
import { RobotIcon } from "../robot-face";
import { TOUCH_ICON } from "../touch";
import type { FieldLook } from "./field-label";
import { KIND_TEXT } from "./name-kinds";
import { SearchPicker } from "./search-picker";
import { useMissing, useNames } from "./use-names";
import { useRecent } from "./use-option-prefs";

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

const iconOf = ({ face }: NameEntry) =>
	face ? <RobotIcon face={face} /> : undefined;

/** What goes first: what suits, this mission's names, the last picks. */
function lift(
	entry: NameEntry,
	suits: ((entry: NameEntry) => boolean) | undefined,
	recent: readonly string[]
): number {
	return (
		(suits?.(entry) ? 0.6 : 0) +
		(entry.own ? 0.4 : 0) +
		(recent.includes(entry.name) ? 0.25 : 0) +
		(entry.used ? 0.15 : 0)
	);
}

/** The search over one kind of name; a typed name can be used as it is. */
export function NamePicker({
	kind,
	onOpenChange,
	onPick,
	open,
	picked,
	suits,
}: {
	kind: NameKind;
	onOpenChange: (open: boolean) => void;
	onPick: (name: string) => void;
	open: boolean;
	/** The names that are there already. */
	picked: readonly string[];
	/** What fits the place at hand goes first. */
	suits?: (entry: NameEntry) => boolean;
}) {
	const { missing, placeholder, title } = KIND_TEXT[kind];
	const { failed, index, loading } = useNames(kind, open);
	const [recent, addRecent] = useRecent(`names-${kind}`);
	const boost = useCallback(
		(entry: NameEntry) => lift(entry, suits, recent),
		[recent, suits]
	);
	const rowOf = useCallback(
		(entry: NameEntry) =>
			picked.includes(entry.name) ? { ...entry, added: true } : entry,
		[picked]
	);
	const pick = (name: string) => {
		addRecent(name);
		onPick(name);
	};
	return (
		<SearchPicker
			boost={boost}
			description={
				failed
					? "The list did not load. Type the name instead."
					: "Search in plain words or by name. A name that is not here can be typed."
			}
			iconOf={iconOf}
			index={index}
			loading={loading}
			onOpenChange={onOpenChange}
			onPick={({ name }) => pick(name)}
			onType={pick}
			open={open}
			placeholder={placeholder}
			rowOf={rowOf}
			title={title}
			typeHint={loading ? undefined : missing}
		/>
	);
}

/** Beside a box with a name: a mark when it is in no list, and the search. */
export function NameTools({
	kind,
	label,
	onChange,
	suits,
	value,
}: {
	kind: NameKind;
	/** What the box is for. */
	label: string;
	onChange: (value: string) => void;
	suits?: (entry: NameEntry) => boolean;
	value: string;
}) {
	const [open, setOpen] = useState(false);
	const missing = useMissing(kind, value);
	return (
		<>
			{missing ? (
				<InfoTip
					className="mx-1 text-amber-700 dark:text-amber-300"
					label={`${label}: ${value}`}
					text={KIND_TEXT[kind].missing}
				/>
			) : null}
			<PickButton label={label} onClick={() => setOpen(true)} />
			<NamePicker
				kind={kind}
				onOpenChange={setOpen}
				onPick={onChange}
				open={open}
				picked={[value]}
				suits={suits}
			/>
		</>
	);
}

export function NameField({
	kind,
	onChange,
	suits,
	value,
	...look
}: FieldLook & {
	kind: NameKind;
	onChange: (value: string) => void;
	suits?: (entry: NameEntry) => boolean;
	value: string;
}) {
	return (
		<TextField {...look} onChange={onChange} value={value}>
			<NameTools
				kind={kind}
				label={look.label}
				onChange={onChange}
				suits={suits}
				value={value}
			/>
		</TextField>
	);
}
