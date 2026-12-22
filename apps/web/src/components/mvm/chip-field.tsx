"use client";

// A list of names picked from chips (#1303): spawn points, template files.
// A name that is not among the chips can be typed once and stays as a chip.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, PlusIcon } from "lucide-react";
import { type KeyboardEvent, useState } from "react";

import { isSubmitEnter } from "@/lib/keys";

import { Hint, TOUCH_ROW } from "./fields";

/** A button that opens a box for one name the lists do not have. */
export function TypedName({
	label,
	onAdd,
}: {
	/** What the button and the box are called: "Another spawn point". */
	label: string;
	onAdd: (name: string) => void;
}) {
	const [text, setText] = useState<string | null>(null);
	if (text === null) {
		return (
			<Button
				className={TOUCH_ROW}
				onClick={() => setText("")}
				size="sm"
				variant="ghost"
			>
				<PlusIcon data-icon="inline-start" />
				{label}
			</Button>
		);
	}
	const name = text.trim();
	const add = () => {
		if (name) {
			onAdd(name);
		}
		setText(null);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (isSubmitEnter(event)) {
			event.preventDefault();
			add();
		} else if (event.key === "Escape") {
			event.stopPropagation();
			setText(null);
		}
	};
	return (
		<div className="flex w-full max-w-sm items-center gap-1.5">
			<Input
				aria-label={label}
				autoFocus
				className={cn("min-w-0 flex-1", TOUCH_ROW)}
				onChange={(event) => setText(event.target.value)}
				onKeyDown={onKeyDown}
				spellCheck={false}
				value={text}
			/>
			<Button className={TOUCH_ROW} onClick={add}>
				{name ? "Add" : "Close"}
			</Button>
		</div>
	);
}

export function ChipField({
	addLabel,
	hint,
	label,
	onChange,
	options,
	value,
}: {
	addLabel: string;
	hint?: string;
	label: string;
	onChange: (value: string[]) => void;
	options: readonly string[];
	value: readonly string[];
}) {
	const names = [...new Set([...options, ...value])].filter((name) =>
		name.trim()
	);
	const toggle = (name: string) =>
		onChange(
			value.includes(name)
				? value.filter((other) => other !== name)
				: [...value.filter((other) => other.trim()), name]
		);
	return (
		<fieldset className="grid min-w-0 gap-1.5">
			<legend className="mb-1.5 font-medium text-sm leading-none">
				{label}
			</legend>
			<div className="flex flex-wrap items-center gap-1">
				{names.map((name) => {
					const on = value.includes(name);
					return (
						<Button
							aria-pressed={on}
							className={TOUCH_ROW}
							key={name}
							onClick={() => toggle(name)}
							size="sm"
							variant={on ? "default" : "outline"}
						>
							{on ? <CheckIcon data-icon="inline-start" /> : null}
							{name}
						</Button>
					);
				})}
				<TypedName
					label={addLabel}
					onAdd={(name) => {
						if (!value.includes(name)) {
							toggle(name);
						}
					}}
				/>
			</div>
			{hint ? <Hint>{hint}</Hint> : null}
		</fieldset>
	);
}
