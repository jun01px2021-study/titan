"use client";

import type { ThemeLook } from "@hype/contracts/theme-look";

import { sameLook } from "./design-model";
import { PickTile } from "./pick-tile";
import { READY_DESIGNS } from "./ready-designs";
import { Backdrop } from "./tile-backdrop";
import type { Designer } from "./use-designer";

/** The page, a card and a button of a design, as small as they go. */
function MiniPage({ dark, look }: { dark: boolean; look: ThemeLook }) {
	const { button, card, page } = look[dark ? "night" : "day"];
	return (
		<span
			className="absolute inset-x-4 top-1/3 bottom-0 rounded-t-md p-1.5"
			style={{ backgroundColor: page }}
		>
			<span
				className="flex h-full items-end justify-end rounded-sm p-1"
				style={{ backgroundColor: card }}
			>
				<span
					className="h-1.5 w-5 rounded-full"
					style={{ backgroundColor: button }}
				/>
			</span>
		</span>
	);
}

/** Whole designs to start from: one press puts everything but the pieces. */
export function ReadyDesigns({
	dark,
	designer,
	look,
}: {
	dark: boolean;
	designer: Designer;
	look: ThemeLook;
}) {
	return (
		<section className="space-y-2">
			<h2 className="font-medium text-sm">Ready designs</h2>
			<ul className="-mx-1 flex snap-x gap-3 overflow-x-auto p-1">
				{READY_DESIGNS.map((ready) => {
					const mine = { ...ready.look, pieces: look.pieces };
					return (
						<li className="grid w-32 shrink-0 snap-start" key={ready.name}>
							<PickTile
								label={ready.name}
								onPick={() =>
									designer.setLook(({ pieces }) => ({ ...ready.look, pieces }))
								}
								selected={sameLook(mine, look)}
							>
								<Backdrop dark={dark} scene={ready.look.scene} />
								<MiniPage dark={dark} look={ready.look} />
							</PickTile>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
