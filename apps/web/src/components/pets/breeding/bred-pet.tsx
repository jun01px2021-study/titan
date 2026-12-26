"use client";

import type { OwnPet } from "@hype/contracts/pets/api";
import { Button } from "@hype/ui/components/button";
import Link from "next/link";

import { OpeningFooter } from "@/components/inventory/chest-reel/opening-footer";
import { itemHref } from "@/components/items/history/item-href";

import { HatchStage } from "../hatch-stage";
import { focusTitle, HatchedPet, HatchedTitle } from "../hatched-pet";
import { petCopyOf } from "../pet-choice";
import { useHatching } from "../use-hatching";

/**
 * The young of two pets comes out of its egg. It is in the inventory before
 * the egg on the screen moves.
 */
export function BredPet({ onDone, own }: { onDone: () => void; own: OwnPet }) {
	const { finish, phase } = useHatching({
		rarity: own.rarity,
		seen: false,
		unusual: own.unusual !== null,
	});
	const settled = phase === "done";
	const pet = petCopyOf(own);
	return (
		<section className="mx-auto max-w-2xl space-y-4 rounded-3xl bg-popover p-4 sm:p-7">
			<div className="space-y-1">
				<h2
					className="font-semibold text-xl outline-none"
					key={settled ? "done" : "hatching"}
					ref={settled ? focusTitle : undefined}
					tabIndex={-1}
				>
					{settled ? (
						<HatchedTitle pet={pet} unusual={own.unusual} />
					) : (
						"Hatching your egg"
					)}
				</h2>
				<p className="text-muted-foreground text-sm">
					It is in your inventory.
				</p>
			</div>
			{settled ? (
				<HatchedPet
					alone
					copyId={own.id}
					item={own.item}
					pet={pet}
					unusual={own.unusual}
				/>
			) : (
				<HatchStage
					eggImage={undefined}
					item={own.item}
					pet={pet}
					phase={phase}
					unusual={own.unusual}
				/>
			)}
			<OpeningFooter label="Skip the animation" settled={settled}>
				{settled ? (
					<>
						{own.serial === null ? null : (
							<Button
								nativeButton={false}
								render={<Link href={itemHref(own.serial)} />}
								variant="ghost"
							>
								See its family
							</Button>
						)}
						<Button onClick={onDone}>Done</Button>
					</>
				) : (
					<Button onClick={finish} variant="secondary">
						Skip
					</Button>
				)}
			</OpeningFooter>
		</section>
	);
}
