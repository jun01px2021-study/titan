"use client";

// What a TF2 item looks like, as the open trades are searched for it: its
// quality, its skin and wear, and its unusual effect. The skin and wear wait
// for the published skin data and stay away while there is none.

import {
	type SkinChoice,
	wearsOf,
	withSkin,
} from "@hype/contracts/tf2-items/look";
import {
	EFFECT_KINDS,
	type SkinsFile,
	WEAR_NAMES,
	WEARS,
} from "@hype/contracts/tf2-items/skin";
import { canHaveEffect } from "@hype/contracts/tf2-trading";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { useId, useMemo } from "react";

import { LookSelect } from "../item-look/look-select";
import { useSkinsFile } from "../item-look/use-item-look";
import { EffectSelect } from "./effect-select";
import type { GoTo, LookFilter } from "./outpost-address";
import { QUALITY_OPTIONS, qualityOf } from "./qualities";

/** Every skin of the data, by name. */
function allSkins(file: SkinsFile | null | undefined): SkinChoice[] {
	return Object.entries(file?.skins ?? {})
		.map(([id, { grade, name, picture, wears }]) => ({
			grade,
			id: Number(id),
			name,
			picture,
			wears,
		}))
		.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** The quality, skin, wear and unusual effect TF2 trades are searched for. */
export function LookChoice({
	address,
	goTo,
}: {
	address: LookFilter;
	goTo: GoTo;
}) {
	const { effect, quality, skin, wear } = address;
	const id = useId();
	const file = useSkinsFile();
	const skinned = Boolean(file.data) || file.isPending;
	const change = (patch: Partial<LookFilter>) => goTo(patch, "replace");
	return (
		<div
			className={cn(
				"grid min-w-0 flex-1 grid-cols-2 gap-2",
				skinned ? "basis-full sm:grid-cols-4" : "basis-72 sm:max-w-sm"
			)}
		>
			<OptionSelect
				aria-label="Quality"
				onValueChange={(next) => {
					const picked = qualityOf(next);
					// A weapon keeps its effect in more qualities than a hat does.
					change(
						canHaveEffect("weapon", picked || undefined)
							? { quality: picked }
							: { effect: null, quality: picked }
					);
				}}
				options={QUALITY_OPTIONS}
				value={quality}
			/>
			{skinned ? (
				<SkinChoices change={change} file={file.data} skin={skin} wear={wear} />
			) : null}
			<div className="min-w-0">
				<Label className="sr-only" htmlFor={id}>
					Unusual effect
				</Label>
				<EffectSelect
					id={id}
					kinds={EFFECT_KINDS}
					onPick={(picked) =>
						change(
							picked && !canHaveEffect("weapon", quality || undefined)
								? { effect: picked.id, quality: "unusual" }
								: { effect: picked?.id ?? null }
						)
					}
					value={effect}
				/>
			</div>
		</div>
	);
}

function SkinChoices({
	change,
	file,
	skin,
	wear,
}: Pick<LookFilter, "skin" | "wear"> & {
	change: (patch: Partial<LookFilter>) => void;
	/** Undefined while it loads. */
	file: SkinsFile | null | undefined;
}) {
	const id = useId();
	const skins = useMemo(() => allSkins(file), [file]);
	const loading = !file;
	const wears = loading ? WEARS : wearsOf(skins, skin ?? undefined);
	const pickSkin = (picked: number | undefined) => {
		// A wear the new skin does not come in goes with the old one.
		const next = withSkin(wear === null ? {} : { wear }, picked, skins);
		change({ skin: next.skin ?? null, wear: next.wear ?? null });
	};
	return (
		<>
			<div className="min-w-0">
				<Label className="sr-only" htmlFor={id}>
					Skin
				</Label>
				<LookSelect
					disabled={loading}
					id={id}
					label="Skin"
					none="Any skin"
					onPick={pickSkin}
					options={skins}
					placeholder="Any skin"
					search="Search skins"
					value={skin ?? undefined}
				/>
			</div>
			<OptionSelect
				aria-label="Wear"
				disabled={loading}
				onValueChange={(next) =>
					change({ wear: WEARS.find((one) => String(one) === next) ?? null })
				}
				options={[
					{ label: "Any wear", value: "" },
					...wears.map((one) => ({
						label: WEAR_NAMES[one],
						value: String(one),
					})),
				]}
				value={wear === null ? "" : String(wear)}
			/>
		</>
	);
}
