"use client";

// "Use on all classes" (#1912), under what the picked item can have: one press
// gives the item with its whole look to every class that can wear it, in the
// open preset. A class with no room is asked about in the panel (spread-panel).

import type { TfClass } from "@hype/tf-stage";
import { Button } from "@hype/ui/components/button";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CLASSES, classTitle } from "@/components/tf2/classes";
import type { KitItem, SlotId } from "@/components/tf2/loadout-kit";
import { ClassFaces } from "@/components/tf2/loadout-slots";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";

import type { ClassWear } from "../class-wear";
import {
	type Catalogs,
	cantText,
	fitsOf,
	lookSwaps,
	type Swap,
	stepsFor,
	swapsOf,
	wearersOf,
} from "./spread-item";
import { saveOf, useClassLists, useSpreadSave, useWears } from "./use-spread";

/** Says why there is nothing left to do; undefined while there is. */
function doneText(
	catalogs: Catalogs,
	item: KitItem,
	slot: SlotId,
	wears: readonly ClassWear[]
): string | undefined {
	const fits = fitsOf(catalogs, item, slot);
	if (swapsOf(stepsFor({ catalogs, fits, wears })).length > 0) {
		return;
	}
	const can = CLASSES.filter(({ id }) => fits[id]);
	return can.length === 1
		? `Only the ${can[0]?.name} can have it`
		: "On every class that can have it";
}

export function SpreadRow({
	cls,
	item,
	name,
	onChoose,
	preset,
	slot,
}: {
	cls: TfClass;
	item: KitItem;
	/** The item as its slot names it. */
	name: string;
	/** Opens the panel with these classes ticked. */
	onChoose: (ticked: TfClass[]) => void;
	preset: number;
	slot: SlotId;
}) {
	const { lists, load } = useClassLists(slot, false);
	const { wears } = useWears([preset]);
	const save = useSpreadSave([preset]);
	const [loading, setLoading] = useState(false);
	// One press sends one request, however fast the second one comes.
	const busy = useRef(false);
	// The item and the classes as they are once the lists have loaded.
	const latest = useRef({ item, wears });
	const live = useRef(false);
	useEffect(() => {
		latest.current = { item, wears };
	});
	useEffect(() => {
		live.current = true;
		return () => {
			live.current = false;
		};
	}, []);

	const send = (swaps: readonly Swap[], about?: string) => {
		if (busy.current || swaps.length === 0) {
			return;
		}
		busy.current = true;
		save.mutate(saveOf(swaps, `${name}: saved on`, about), {
			onSettled: () => {
				busy.current = false;
			},
		});
	};

	const giveAll = (catalogs: Catalogs) => {
		const now = latest.current;
		const fits = fitsOf(catalogs, now.item, slot);
		const steps = stepsFor({ catalogs, fits, wears: now.wears ?? [] });
		if (!steps.some(({ state }) => state === "replaces")) {
			send(swapsOf(steps), cantText(fits, now.item));
		} else if (live.current) {
			onChoose(steps.map((step) => step.cls));
		} else {
			toast.info("Some classes have no free slot", {
				description: "Open the item again to choose what it replaces.",
			});
		}
	};

	const pressAll = async () => {
		if (busy.current) {
			return;
		}
		busy.current = true;
		setLoading(true);
		const catalogs = await load().catch((error: unknown) => {
			toast.error("The items of the other classes did not load", {
				description: errorMessage(error),
			});
		});
		busy.current = false;
		setLoading(false);
		if (catalogs) {
			giveAll(catalogs);
		}
	};

	const others = wears?.filter((wear) => wear.cls !== cls) ?? [];
	const wearers = wearersOf(others, item);
	const looks = lookSwaps(others, item);
	const done = lists && wears && doneText(lists, item, slot, wears);
	const busyNow = loading || save.isPending;

	return (
		<section aria-label="Other classes" className="space-y-2">
			<div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
				<h3 className="font-medium text-sm">Other classes</h3>
				{wearers.length > 0 ? (
					<>
						<ClassFaces classes={wearers} />
						<span className="sr-only">
							{wearers.map(classTitle).join(", ")}
						</span>
					</>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{done ? (
					<p className="flex items-center gap-1.5 text-muted-foreground text-sm">
						<CheckIcon aria-hidden className="size-4" />
						{done}
					</p>
				) : (
					<Button
						busy={busyNow}
						disabled={!wears}
						onClick={pressAll}
						variant="secondary"
					>
						Use on all classes
					</Button>
				)}
				<Button onClick={() => onChoose([])} variant="outline">
					Choose classes
				</Button>
				{looks.length > 0 && !done ? (
					<Button busy={busyNow} onClick={() => send(looks)} variant="outline">
						{looks.length === 1
							? "Update the other class"
							: `Update the other ${looks.length} classes`}
					</Button>
				) : null}
			</div>
		</section>
	);
}
