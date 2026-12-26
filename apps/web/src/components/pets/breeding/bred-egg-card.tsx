"use client";

import type { OwnPet } from "@hype/contracts/pets/api";
import type { BredEgg } from "@hype/contracts/pets/breeding-api";
import { SHOP_EGG_IMAGE } from "@hype/contracts/pets/eggs";
import { Button } from "@hype/ui/components/button";
import { EggIcon } from "lucide-react";
import { useState } from "react";

import { useInvalidateInventory } from "@/components/inventory/hooks";
import { ItemPicture } from "@/components/items/item-picture";
import { TimeLeft } from "@/components/supply/time-left";
import { formatCreditsFull } from "@/lib/format";

import { FamilyPetLink } from "../family-pet-link";
import { useHatchBredEgg } from "./breeding-api";

/** The egg of two pets, with the time it needs, until it is hatched. */
export function BredEggCard({
	egg,
	now,
	onHatched,
}: {
	egg: BredEgg;
	/** `now` of the answer the egg came with. */
	now: string;
	onHatched: (pet: OwnPet) => void;
}) {
	const [ready, setReady] = useState(
		() => Date.parse(egg.readyAt) <= Date.parse(now)
	);
	const refresh = useInvalidateInventory();
	const hatch = useHatchBredEgg(onHatched);
	return (
		<section className="flex flex-col gap-5 rounded-3xl bg-card p-4 sm:flex-row sm:p-7">
			<div className="size-32 shrink-0 self-center sm:size-44 sm:self-start">
				<ItemPicture
					alt=""
					className="size-full object-contain"
					item={{ image: SHOP_EGG_IMAGE, name: "Pet egg" }}
					preview={false}
					priority
					size={192}
				/>
			</div>
			<div className="min-w-0 flex-1 space-y-4">
				<div className="space-y-1">
					<h2 className="font-semibold text-xl">
						{ready ? (
							"Your egg is ready"
						) : (
							<>
								Your egg hatches in{" "}
								<TimeLeft
									onDone={() => setReady(true)}
									serverNow={now}
									to={egg.readyAt}
								/>
							</>
						)}
					</h2>
					<p className="text-muted-foreground text-sm">
						{ready
							? "Hatch it to see who is inside. Then your pets can have another one."
							: "It grows on when you are away, and you get a message when it is ready."}
					</p>
				</div>
				<div className="space-y-1.5">
					<h3 className="font-medium text-muted-foreground text-xs">
						Its parents
					</h3>
					<ul className="grid gap-2 md:grid-cols-2">
						{egg.parents.map((pet) => (
							<li key={pet.serial}>
								<FamilyPetLink pet={pet} />
							</li>
						))}
					</ul>
				</div>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
					<Button
						busy={hatch.isPending || hatch.isSuccess}
						disabled={!ready}
						onClick={() =>
							hatch.mutate({ eggId: egg.id }, { onError: refresh })
						}
					>
						<EggIcon />
						Hatch
					</Button>
					<span className="text-muted-foreground text-xs">
						You paid {formatCreditsFull(egg.price)}
					</span>
				</div>
			</div>
		</section>
	);
}
