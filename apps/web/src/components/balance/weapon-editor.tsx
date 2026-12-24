"use client";

// The attributes of one weapon of a balance list (#1706): a value box each
// with how far it may go, a way to take one out, and the search to add one.
// It loads the attribute catalogue, so pages import it when it opens.

import { sameAttributes } from "@hype/contracts/balance/changes";
import {
	attributeProblem,
	attributeSpelling,
	type BalanceLimit,
	balanceLimit,
	balanceProblems,
} from "@hype/contracts/balance/limits";
import {
	BALANCE_ATTRIBUTES_MAX,
	type BalanceAttribute,
	type BalanceListId,
	type BalanceWeapon,
} from "@hype/contracts/balance/lists";
import {
	ATTRIBUTES,
	type AttributeInfo,
	attributeInfo,
} from "@hype/contracts/mvm/catalog/attributes";
import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { PlusIcon, XIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { WeaponTile } from "@/components/balance/weapon-tile";
import { SearchPicker } from "@/components/mvm/options/search-picker";
import { StatLines } from "@/components/tf2/stat-lines";
import { statLine } from "@/lib/balance/stat-words";
import { attributeStart } from "@/lib/mvm/attribute-names";

const keyOf = (name: string) => name.trim().toLowerCase();

function rangeText({ max, min, only }: BalanceLimit): string {
	return only ? `One of ${only.join(", ")}` : `From ${min} to ${max}`;
}

/** The value a new attribute starts with, inside its range. */
function startOf(name: string, limit: BalanceLimit): string {
	const start = Number(attributeStart(name)) || 0;
	const [first] = limit.only ?? [];
	return String(first ?? Math.min(Math.max(start, limit.min), limit.max));
}

function AttributeField({
	attribute,
	current,
	list,
	onChange,
	onRemove,
}: {
	attribute: BalanceAttribute;
	current: readonly BalanceAttribute[];
	list: BalanceListId;
	onChange: (value: string) => void;
	onRemove: () => void;
}) {
	const id = useId();
	const { name, value } = attribute;
	const info = attributeInfo(name);
	const limit = balanceLimit(list, name);
	const problem = attributeProblem(list, attribute, current);
	const old = current.find((row) => keyOf(row.name) === keyOf(name));
	const isNumber = value !== "" && Number.isFinite(Number(value));
	return (
		<li className="flex min-w-0 items-start gap-2 rounded-lg bg-tint p-2.5">
			<div className="grid min-w-0 flex-1 gap-1.5">
				<label className="min-w-0 text-sm" htmlFor={id}>
					<span className="font-medium">{info?.means ?? name}</span>
					{info ? (
						<span className="block break-words text-muted-foreground text-xs">
							{name}
						</span>
					) : null}
				</label>
				<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
					<Input
						aria-describedby={`${id}-note`}
						aria-invalid={problem ? true : undefined}
						className="w-28 tabular-nums"
						id={id}
						inputMode={limit && limit.min >= 0 ? "decimal" : undefined}
						onChange={(event) => onChange(event.target.value.trim())}
						value={value}
					/>
					{info && isNumber ? (
						<StatLines
							className="px-2 py-1"
							label="What it does"
							stats={[statLine(attribute)]}
						/>
					) : null}
				</div>
				<p
					className={
						problem
							? "text-destructive text-xs"
							: "text-muted-foreground text-xs"
					}
					id={`${id}-note`}
				>
					{problem ?? (limit ? rangeText(limit) : "Can only stay as it is")}
					{old ? ` · now ${old.value}` : " · new"}
				</p>
			</div>
			<Button
				aria-label={`Remove ${name}`}
				className="pointer-coarse:size-11 max-sm:size-11"
				onClick={onRemove}
				size="icon-sm"
				variant="ghost"
			>
				<XIcon />
			</Button>
		</li>
	);
}

function AttributeSearch({
	list,
	names,
	onOpenChange,
	onPick,
	open,
}: {
	list: BalanceListId;
	names: readonly string[];
	onOpenChange: (open: boolean) => void;
	onPick: (name: string) => void;
	open: boolean;
}) {
	const index = useMemo(
		() =>
			searchIndex(
				ATTRIBUTES.filter(({ name }) => balanceLimit(list, name)),
				(info) => info
			),
		[list]
	);
	const rowOf = (info: AttributeInfo) => ({
		added: names.some((name) => keyOf(name) === keyOf(info.name)),
		badges: info.for,
		group: info.group,
		label: info.means,
		name: info.name,
	});
	return (
		<SearchPicker
			description="Search in plain words or by the game's own name."
			index={index}
			onOpenChange={onOpenChange}
			onPick={(info) => onPick(info.name)}
			open={open}
			placeholder="Faster shooting, more health…"
			rowOf={rowOf}
			title="Add an attribute"
		/>
	);
}

export interface EditorProps {
	list: BalanceListId;
	/** What the servers have for this weapon. */
	live: readonly BalanceAttribute[];
	onOpenChange: (open: boolean) => void;
	onSave: (attributes: BalanceAttribute[]) => void;
	open: boolean;
	saveLabel: string;
	/** With the attributes the boxes start with. */
	weapon: BalanceWeapon;
}

/** One weapon's attributes; `onSave` gets the whole new set. */
export function WeaponEditor({
	list,
	live,
	onOpenChange,
	onSave,
	open,
	saveLabel,
	weapon,
}: EditorProps) {
	const [rows, setRows] = useState<BalanceAttribute[]>(weapon.attributes);
	const [searching, setSearching] = useState(false);
	const isValid = balanceProblems(list, rows, live).length === 0;
	const add = (picked: string) => {
		const limit = balanceLimit(list, picked);
		if (limit) {
			const name = attributeSpelling(list, picked);
			setRows([...rows, { name, value: startOf(picked, limit) }]);
		}
	};
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-3">
						<WeaponTile id={weapon.id} />
						<span className="min-w-0 break-words">{weapon.name}</span>
					</DialogTitle>
					<DialogDescription>
						{rows.length === 0
							? "No attributes: the weapon plays as in normal TF2."
							: "Each value has the lowest and highest it may be."}
					</DialogDescription>
				</DialogHeader>
				<ul className="grid gap-1.5">
					{rows.map((row) => (
						<AttributeField
							attribute={row}
							current={live}
							key={row.name}
							list={list}
							onChange={(value) =>
								setRows(
									rows.map((other) =>
										other.name === row.name ? { ...other, value } : other
									)
								)
							}
							onRemove={() =>
								setRows(rows.filter((other) => other.name !== row.name))
							}
						/>
					))}
				</ul>
				<div className="flex flex-wrap gap-2">
					<Button
						disabled={rows.length >= BALANCE_ATTRIBUTES_MAX}
						onClick={() => setSearching(true)}
						variant="outline"
					>
						<PlusIcon data-icon="inline-start" />
						Add attribute
					</Button>
					{sameAttributes(rows, live) ? null : (
						<Button onClick={() => setRows([...live])} variant="ghost">
							Back to what is live
						</Button>
					)}
				</div>
				<DialogFooter>
					<Button
						disabled={!isValid}
						onClick={() => {
							onSave(rows);
							onOpenChange(false);
						}}
					>
						{saveLabel}
					</Button>
				</DialogFooter>
				<AttributeSearch
					list={list}
					names={rows.map(({ name }) => name)}
					onOpenChange={setSearching}
					onPick={add}
					open={searching}
				/>
			</DialogContent>
		</Dialog>
	);
}
