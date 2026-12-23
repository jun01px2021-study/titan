"use client";

// Attributes of a robot or of one of its items (#1303): picked from a
// searchable list, each with the control its value needs. A switch for on and
// off, a slider for a multiplier, steps for a plain number.

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";

import {
	ATTRIBUTE_NAMES,
	attributeInput,
	attributeMeans,
	attributeStart,
} from "@/lib/mvm/attribute-names";
import { type AttributeRow, newId } from "@/lib/mvm/mission";

import { TypedName } from "./chip-field";
import { TOUCH_ICON, TOUCH_ROW } from "./fields";
import { NumberField, Stepper } from "./number-field";

const capital = (text: string) =>
	`${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const same = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

function AttributeDialog({
	onOpenChange,
	onPick,
	open,
	rows,
}: {
	onOpenChange: (open: boolean) => void;
	onPick: (name: string) => void;
	open: boolean;
	rows: readonly AttributeRow[];
}) {
	const [q, setQ] = useState("");
	const words = q.trim().toLowerCase();
	const found = ATTRIBUTE_NAMES.filter(([name, means]) =>
		`${name} ${means}`.toLowerCase().includes(words)
	);
	const pick = (name: string) => {
		onOpenChange(false);
		onPick(name);
	};
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>Add an attribute</DialogTitle>
					<DialogDescription>
						Pick one, then set how strong it is.
					</DialogDescription>
				</DialogHeader>
				<Input
					aria-label="Search attributes"
					className={TOUCH_ROW}
					onChange={(event) => setQ(event.target.value)}
					placeholder="Search"
					type="search"
					value={q}
				/>
				<ul className="grid gap-1 sm:grid-cols-2" data-attribute-list="">
					{found.map(([name, means]) => {
						const has = rows.some((row) => same(row.name, name));
						return (
							<li key={name}>
								<button
									className="flex size-full min-h-11 items-center gap-2 rounded-lg bg-tint px-2.5 py-2 text-left transition-colors hover:bg-tint-strong focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60"
									disabled={has}
									onClick={() => pick(name)}
									type="button"
								>
									<span className="grid min-w-0 flex-1 gap-0.5">
										<span className="font-medium text-sm">{capital(name)}</span>
										<span className="text-muted-foreground text-xs">
											{means}
										</span>
									</span>
									{has ? (
										<CheckIcon aria-label="Added" className="size-4 shrink-0" />
									) : null}
								</button>
							</li>
						);
					})}
				</ul>
				{found.length === 0 ? (
					<p className="text-muted-foreground text-sm">
						None of the common ones. Any attribute of the TF2 item list can be
						added by its full name.
					</p>
				) : null}
				<TypedName label="Add by full name" onAdd={pick} />
			</DialogContent>
		</Dialog>
	);
}

function ValueControl({
	onChange,
	row,
}: {
	onChange: (value: string) => void;
	row: AttributeRow;
}) {
	const input = attributeInput(row.name);
	const label = capital(row.name);
	if (input.kind === "switch") {
		return (
			<Switch
				aria-label={label}
				checked={row.value.trim() === input.on}
				onCheckedChange={(on) => onChange(on ? input.on : input.off)}
			/>
		);
	}
	const { max, min, start, step } = input;
	return (
		<div className="w-36 shrink-0">
			<Stepper
				name={label}
				onChange={onChange}
				range={{ max, min, step }}
				start={start}
				value={row.value}
			/>
		</div>
	);
}

function Row({
	onChange,
	onRemove,
	row,
}: {
	onChange: (value: string) => void;
	onRemove: () => void;
	row: AttributeRow;
}) {
	const input = attributeInput(row.name);
	const means = attributeMeans(row.name);
	const remove = (
		<Button
			aria-label={`Remove ${row.name}`}
			className={TOUCH_ICON}
			onClick={onRemove}
			size="icon-sm"
			variant="ghost"
		>
			<XIcon />
		</Button>
	);
	if (input.kind === "times") {
		const { max, min, start, step } = input;
		return (
			<li className="flex items-start gap-2 rounded-lg bg-tint p-2.5">
				<div className="min-w-0 flex-1">
					<NumberField
						hint={means ?? undefined}
						label={capital(row.name)}
						onChange={onChange}
						range={{ min, step }}
						slider={{ max, min, step }}
						start={start}
						value={row.value}
					/>
				</div>
				{remove}
			</li>
		);
	}
	return (
		<li className="flex flex-wrap items-center gap-2 rounded-lg bg-tint p-2.5">
			<div className="grid min-w-36 flex-1 gap-0.5">
				<span className="font-medium text-sm">{capital(row.name)}</span>
				{means ? (
					<span className="text-muted-foreground text-xs">{means}</span>
				) : null}
			</div>
			<ValueControl onChange={onChange} row={row} />
			{remove}
		</li>
	);
}

/** Attribute names and values, as in CharacterAttributes. */
export function AttributeRows({
	label,
	onChange,
	rows,
}: {
	label: string;
	onChange: (rows: AttributeRow[]) => void;
	rows: readonly AttributeRow[];
}) {
	const [open, setOpen] = useState(false);
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-2 font-medium text-sm leading-none">{label}</legend>
			{rows.length > 0 ? (
				<ul className="grid gap-1.5 lg:grid-cols-2">
					{rows.map((row) => (
						<Row
							key={row.id}
							onChange={(value) =>
								onChange(
									rows.map((other) =>
										other.id === row.id ? { ...other, value } : other
									)
								)
							}
							onRemove={() =>
								onChange(rows.filter((other) => other.id !== row.id))
							}
							row={row}
						/>
					))}
				</ul>
			) : null}
			<Button
				className={cn("justify-self-start", TOUCH_ROW)}
				onClick={() => setOpen(true)}
				size="sm"
				variant="outline"
			>
				<PlusIcon data-icon="inline-start" />
				Add attribute
			</Button>
			<AttributeDialog
				onOpenChange={setOpen}
				onPick={(name) =>
					onChange([
						...rows,
						{ id: newId(), name: name.trim(), value: attributeStart(name) },
					])
				}
				open={open}
				rows={rows}
			/>
		</fieldset>
	);
}
