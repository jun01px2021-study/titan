"use client";

import { ITEM_KIND_HINT } from "@hype/contracts/staff-item-kind-hints";
import {
	ITEM_KIND_BY_ID,
	ITEM_KIND_GROUP_LABEL,
	ITEM_KIND_GROUPS,
	ITEM_KINDS,
	itemSoundPath,
} from "@hype/contracts/staff-item-kinds";
import { STAFF_ITEM_FIELD_BY_KEY } from "@hype/contracts/staff-item-registry";
import type { StaffItemsMeta } from "@hype/contracts/staff-items";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";

import { fieldId } from "./editor-inputs";
import type { ItemForm } from "./use-item-form";

/* The lists, colours and paints of every kind come after the page (#966). */
const KindInputs = dynamic(
	() => import("./kind-inputs").then((module) => module.KindInputs),
	// A boundary of its own: the page stays while this loads (#2081).
	{ loading: () => null }
);

/**
 * "What it does": the kind picker first, then only that kind's inputs. The
 * function string is shown small underneath; the owner can edit it directly
 * behind "Edit raw function", and the server still refuses anything the
 * kind registry cannot read.
 */
export function FunctionPicker({
	form,
	meta,
	locked,
	isRoot,
}: {
	form: ItemForm;
	meta: StaffItemsMeta | undefined;
	locked: boolean;
	isRoot: boolean;
}) {
	const def = ITEM_KIND_BY_ID[form.kind];
	const path = itemSoundPath(form.kind, form.values.function);
	return (
		<>
			<fieldset className="space-y-3 sm:col-span-2" disabled={locked}>
				<legend className="font-medium text-sm">Kind</legend>
				{ITEM_KIND_GROUPS.map((group) => (
					<div className="flex flex-wrap items-center gap-1.5" key={group}>
						<span className="w-full text-muted-foreground text-xs sm:w-28">
							{ITEM_KIND_GROUP_LABEL[group]}
						</span>
						{ITEM_KINDS.filter((kind) => kind.group === group).map((kind) => (
							<button
								aria-pressed={form.kind === kind.id}
								className={cn(
									"h-8 rounded-full px-3 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
									form.kind === kind.id
										? "bg-foreground text-background"
										: "bg-tint text-muted-foreground hover:bg-tint-strong hover:text-foreground"
								)}
								key={kind.id}
								onClick={() => form.setKind(kind.id)}
								type="button"
							>
								{kind.label}
							</button>
						))}
					</div>
				))}
				<p className="text-muted-foreground text-sm">
					{ITEM_KIND_HINT[def.id]}
				</p>
			</fieldset>
			{locked || form.raw ? null : (
				<KindInputs
					kind={form.kind}
					meta={meta}
					onParts={form.setParts}
					parts={form.parts}
				/>
			)}
			{form.raw ? (
				<Field className="sm:col-span-2">
					<FieldLabel htmlFor={fieldId("function")}>Raw function</FieldLabel>
					<Input
						autoComplete="off"
						id={fieldId("function")}
						maxLength={STAFF_ITEM_FIELD_BY_KEY.function.max}
						onChange={(e) => form.set("function", e.target.value.trim())}
						spellCheck={false}
						value={form.values.function}
					/>
					<FieldDescription>
						Saved only if it is a function the game or the site knows for this
						type. Anything else is refused.
					</FieldDescription>
				</Field>
			) : null}
			{path ? (
				<div className="rounded-lg bg-tint p-3 text-sm sm:col-span-2">
					<p className="font-medium">The game plays this file</p>
					<p className="mt-0.5 break-all tabular-nums">{path}</p>
					<p className="mt-1 text-muted-foreground">
						The file must be in the content pack. Nothing is uploaded from here.
					</p>
				</div>
			) : null}
			<div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground text-xs sm:col-span-2">
				<span className="min-w-0 break-all">
					Function:{" "}
					<span className="text-foreground tabular-nums">
						{form.values.function || "none"}
					</span>
				</span>
				{isRoot && !locked ? (
					<Button
						onClick={() => form.setRaw(!form.raw)}
						size="xs"
						type="button"
						variant="ghost"
					>
						{form.raw ? "Back to the kind picker" : "Edit raw function"}
					</Button>
				) : null}
			</div>
		</>
	);
}
