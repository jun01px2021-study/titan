"use client";

// The Cosmetics tab of a robot (#1961): the hats and miscs it wears, each with
// its paint, Unusual effect and style. TF2 reads all of them from the mission
// file itself, so nothing here needs Rafmod.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import {
	ItemLookFields,
	LOOK_GRID,
	LookField,
} from "@/components/tf2/item-look/item-look";
import { PaintRow } from "@/components/tf2/paint-row";
import { paintCan } from "@/components/tf2/paints";
import {
	type CosmeticLook,
	lookOf,
	samePlace,
	withLook,
	withoutCosmetic,
} from "@/lib/mvm/cosmetics";
import { itemKey } from "@/lib/mvm/item-names";
import type { Bot } from "@/lib/mvm/mission";

import type { SetBot } from "./bot-traits";
import { Hint } from "./fields";
import { RobotItemDialog } from "./item-pick";
import { FieldLabel } from "./options/field-label";
import { TOUCH_ICON, TOUCH_PICK, TOUCH_ROW } from "./touch";
import { type KnownItem, useItemLook } from "./use-item-look";

/** The last style there is to pick, or the one set in the file past it. */
const lastStyle = (known: KnownItem, style = 0) =>
	Math.max(0, style, ...Object.keys(known.entry?.st ?? {}).map(Number));

interface LookProps {
	known: KnownItem;
	look: CosmeticLook;
	onLook: (look: CosmeticLook) => void;
}

function StyleField({ known, look: { style }, onLook }: LookProps) {
	const id = useId();
	const last = lastStyle(known, style);
	if (last === 0) {
		return null;
	}
	const options = Array.from({ length: last + 1 }, (_, value) => ({
		label: `Style ${value + 1}`,
		value: String(value),
	}));
	return (
		<div className={LOOK_GRID}>
			<LookField id={id} label="Style">
				<OptionSelect
					className={TOUCH_PICK}
					id={id}
					onValueChange={(next) => onLook({ style: Number(next) })}
					options={options}
					value={String(style ?? 0)}
				/>
			</LookField>
		</div>
	);
}

function Looks({ known, look, onLook }: LookProps) {
	const { effect, paint } = look;
	const takes = !known.entry || known.entry.p === 1;
	return (
		<>
			{takes || paint !== undefined ? (
				<PaintRow
					className="max-sm:[&_button]:size-11 pointer-coarse:[&_button]:size-11"
					onPaint={(next) => onLook({ paint: next })}
					paint={paint}
					takes={takes}
					team="blu"
				/>
			) : null}
			{paint === undefined || paintCan(paint) ? null : (
				<Hint>It has a colour of its own, which no TF2 paint has.</Hint>
			)}
			<ItemLookFields
				anyEffect
				fields={["effect"]}
				item={{ defindex: known.defindex, kind: "cosmetic" }}
				mode="owned"
				onChange={(next) => onLook({ effect: next.effect })}
				value={effect === undefined ? {} : { effect }}
			/>
			<StyleField known={known} look={look} onLook={onLook} />
		</>
	);
}

function CosmeticCard({
	bot,
	cls,
	known,
	name,
	set,
}: {
	bot: Bot;
	cls: TfClass | null;
	known: KnownItem;
	name: string;
	set: SetBot;
}) {
	const shown = useItemLook(name, cls);
	return (
		<li className="grid min-w-0 gap-3 rounded-lg bg-tint p-2.5">
			<div className="flex min-w-0 items-center gap-2">
				<Tf2ItemTile className="size-9 shrink-0 p-0.5" {...shown} />
				<span className="min-w-0 flex-1 truncate font-medium text-sm">
					{shown.name}
				</span>
				<Button
					aria-label={`Take off ${shown.name}`}
					className={TOUCH_ICON}
					onClick={() => set(withoutCosmetic(bot, name))}
					size="icon-sm"
					variant="ghost"
				>
					<XIcon />
				</Button>
			</div>
			<Looks
				known={known}
				look={lookOf(bot.itemAttributes, name)}
				onLook={(look) =>
					set({ itemAttributes: withLook(bot.itemAttributes, name, look) })
				}
			/>
		</li>
	);
}

/** A cosmetic its template puts on it, which is changed on the template. */
function TemplateCosmetic({
	cls,
	name,
}: {
	cls: TfClass | null;
	name: string;
}) {
	const shown = useItemLook(name, cls);
	return (
		<li className="flex min-w-0 items-center gap-2 rounded-lg bg-tint p-1 pr-2.5">
			<Tf2ItemTile className="size-9 shrink-0 p-0.5" {...shown} />
			<span className="min-w-0 truncate text-sm">{shown.name}</span>
		</li>
	);
}

/** Each item once, however its name is written. */
function once(names: readonly string[]): string[] {
	const byKey = new Map(names.map((name) => [itemKey(name), name] as const));
	return [...byKey.values()];
}

export function CosmeticsField({
	bot,
	cls,
	full,
	knownOf,
	set,
}: {
	bot: Bot;
	cls: TfClass | null;
	/** With everything the mission's own template sets on it. */
	full: Bot;
	knownOf: (name: string) => KnownItem | undefined;
	set: SetBot;
}) {
	const [open, setOpen] = useState(false);
	const hats = (names: readonly string[]) =>
		once(names).flatMap((name) => {
			const known = knownOf(name);
			return known?.hat ? [{ known, name }] : [];
		});
	const worn = hats(bot.items);
	const own = new Set(worn.map(({ name }) => itemKey(name)));
	const all = hats(full.items);
	const given = all.filter(({ name }) => !own.has(itemKey(name)));
	const clashes = samePlace(
		all.map(({ known: { entry }, name }) => ({
			name: entry?.n ?? name,
			regions: entry?.r ?? [],
		}))
	);
	const toggle = (name: string) =>
		set(
			own.has(itemKey(name))
				? withoutCosmetic(bot, name)
				: { items: [...bot.items, name] }
		);
	return (
		<fieldset className="grid min-w-0 gap-2" data-cosmetics="">
			<legend className="mb-2">
				<FieldLabel
					group="look"
					hint="Hats and miscs. A robot shows the BLU side of a team paint."
					label="Cosmetics"
				/>
			</legend>
			{worn.length > 0 ? (
				<ul className="grid min-w-0 gap-2">
					{worn.map(({ known, name }) => (
						<CosmeticCard
							bot={bot}
							cls={cls}
							key={itemKey(name)}
							known={known}
							name={name}
							set={set}
						/>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					No cosmetics of its own yet.
				</p>
			)}
			{clashes.map(([a, b]) => (
				<Hint key={`${a}+${b}`}>
					{a} and {b} take the same place, so they can clip into each other.
				</Hint>
			))}
			<div className="flex">
				<Button
					className={TOUCH_ROW}
					onClick={() => setOpen(true)}
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Pick cosmetics
				</Button>
			</div>
			{given.length > 0 ? (
				<section className="grid min-w-0 gap-1.5">
					<Hint>From its template:</Hint>
					<ul className="flex flex-wrap gap-1.5">
						{given.map(({ name }) => (
							<TemplateCosmetic cls={cls} key={itemKey(name)} name={name} />
						))}
					</ul>
				</section>
			) : null}
			<Hint>
				A model of its own is on Advanced, under More settings. It needs Rafmod.
			</Hint>
			<RobotItemDialog
				cls={cls}
				description="Tap one to put it on the robot, tap again to take it off."
				names={worn.map(({ name }) => name)}
				only="cosmetic"
				onOpenChange={setOpen}
				onToggle={toggle}
				open={open}
				title="Cosmetics"
			/>
		</fieldset>
	);
}
