"use client";

// The second step of a wanted item: how many of it, and for a weapon,
// a war paint, a cosmetic or a taunt which quality, skin, wear and unusual
// effect. Opens after the item picker, and
// again from the item's slot to change it.

import type { ItemLook } from "@hype/contracts/tf2-items/skin";
import { effectKindOf, MAX_WANT_QUANTITY } from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { type FormEvent, useId, useMemo, useState } from "react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";

import { ItemLookFields } from "../item-look/item-look";
import { useItemLook, useSkinsFile } from "../item-look/use-item-look";
import { EffectSelect } from "./effect-select";
import {
	type DraftItemWant,
	wantedItem,
	withEffect,
	withQuality,
} from "./post-draft";
import { QUALITY_OPTIONS, qualityColor, qualityOf } from "./qualities";
import { KindMark } from "./trade-kind";

/** The quantity as typed; undefined when it is not one the board takes. */
function readQuantity(text: string): number | undefined {
	const quantity = Number(text);
	return Number.isInteger(quantity) &&
		quantity >= 1 &&
		quantity <= MAX_WANT_QUANTITY
		? quantity
		: undefined;
}

/** The item as the skin data knows it; null for one that has no skins. */
function skinnedItem({ item }: DraftItemWant) {
	return item.kind === "weapon" || item.kind === "warpaint"
		? { defindex: item.defindex, kind: item.kind }
		: null;
}

/** A weapon that comes in no skin has no unusual effect either. */
function useIsPlainWeapon(want: DraftItemWant): boolean {
	const weapon = want.item.kind === "weapon";
	const { data } = useSkinsFile(weapon);
	const { skins } = useItemLook(weapon ? skinnedItem(want) : null);
	return weapon && Boolean(data) && skins.length === 0;
}

/** The skin and wear of a wanted weapon or war paint. */
function SkinFields({
	onChange,
	want,
}: {
	onChange: (want: DraftItemWant) => void;
	want: DraftItemWant;
}) {
	const item = skinnedItem(want);
	const { skins } = useItemLook(item);
	const change = ({ skin: id, wear }: ItemLook) =>
		onChange({
			...want,
			skin: skins.find((choice) => choice.id === id) ?? null,
			wear: wear ?? null,
		});
	return (
		<ItemLookFields
			fields={["skin", "wear"]}
			item={item}
			mode="wanted"
			onChange={change}
			value={{
				...(want.skin ? { skin: want.skin.id } : {}),
				...(want.wear ? { wear: want.wear } : {}),
			}}
		/>
	);
}

export function WantOptions({
	onBack,
	onClose,
	onSave,
	want: first,
}: {
	/** Back to the item picker; left out when a filled slot is changed. */
	onBack?: () => void;
	onClose: () => void;
	onSave: (want: DraftItemWant) => void;
	want: DraftItemWant;
}) {
	const id = useId();
	const [want, setWant] = useState(first);
	const [quantity, setQuantity] = useState(String(first.quantity));
	const [problem, setProblem] = useState("");
	const effectKind = effectKindOf(want.item.kind);
	const kinds = useMemo(() => (effectKind ? [effectKind] : []), [effectKind]);
	const plain = useIsPlainWeapon(want);
	const shown = wantedItem(want);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const count = readQuantity(quantity);
		if (count === undefined) {
			setProblem(`Write a whole number from 1 to ${MAX_WANT_QUANTITY}.`);
			return;
		}
		onSave({ ...want, quantity: count });
	};
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<div className="flex items-center gap-3 pr-8">
						<Tf2ItemTile
							badge={<KindMark kind="tf2" />}
							className="w-14 shrink-0"
							src={shown.iconUrl}
							tone={qualityColor(shown.spec.quality)}
						/>
						<DialogTitle className="min-w-0 break-words">
							{shown.name}
						</DialogTitle>
					</div>
				</DialogHeader>
				<form className="space-y-4" onSubmit={submit}>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-quantity`}>Quantity</Label>
						<Input
							aria-describedby={problem ? `${id}-problem` : undefined}
							aria-invalid={problem ? true : undefined}
							id={`${id}-quantity`}
							inputMode="numeric"
							max={MAX_WANT_QUANTITY}
							min={1}
							onChange={(event) => {
								setQuantity(event.target.value);
								setProblem("");
							}}
							onFocus={(event) => event.target.select()}
							step={1}
							type="number"
							value={quantity}
						/>
						{problem ? (
							<p
								className="text-destructive text-sm"
								id={`${id}-problem`}
								role="alert"
							>
								{problem}
							</p>
						) : null}
					</div>
					<SkinFields onChange={setWant} want={want} />
					{effectKind ? (
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="min-w-0 space-y-1.5">
								<Label htmlFor={`${id}-quality`}>Quality</Label>
								<OptionSelect
									id={`${id}-quality`}
									onValueChange={(next) =>
										setWant(withQuality(want, qualityOf(next) || null))
									}
									options={QUALITY_OPTIONS}
									value={want.quality ?? ""}
								/>
							</div>
							{plain && !want.effect ? null : (
								<div className="min-w-0 space-y-1.5">
									<Label htmlFor={`${id}-effect`}>Unusual effect</Label>
									<EffectSelect
										id={`${id}-effect`}
										kinds={kinds}
										onPick={(effect) => setWant(withEffect(want, effect))}
										value={want.effect?.id ?? null}
									/>
								</div>
							)}
						</div>
					) : null}
					<div className="flex flex-wrap gap-2">
						<Button type="submit">{onBack ? "Add item" : "Save"}</Button>
						{onBack ? (
							<Button onClick={onBack} type="button" variant="secondary">
								Pick another item
							</Button>
						) : null}
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
