"use client";

// A change while somebody makes it (#1870): the weapon with its old and new
// stats stays in view, beside the boxes on a desktop and above them on a phone.
import { sameAttributes } from "@hype/contracts/balance/changes";
import {
	type BalanceAttribute,
	isLineId,
	lineText,
} from "@hype/contracts/balance/lists";
import type { ReactNode } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes";
import { WeaponStats } from "@/components/balance/weapon-stats";
import { WeaponStage } from "@/components/balance/weapon-tile";

/** The change so far, or what there is to change. */
function Preview({
	after,
	id,
	live,
}: {
	after: readonly BalanceAttribute[];
	id: string;
	live: readonly BalanceAttribute[];
}) {
	if (!sameAttributes(live, after)) {
		return <AttributeChanges after={after} before={live} />;
	}
	if (isLineId(id)) {
		return (
			<p className="whitespace-pre-wrap break-words text-sm">
				{lineText(live)}
			</p>
		);
	}
	return live.length > 0 ? (
		<WeaponStats attributes={live} label="Stats now" />
	) : (
		<p className="text-sm">Same as in normal TF2.</p>
	);
}

export function ChangeLayout({
	after,
	children,
	id,
	live,
	name,
}: {
	/** With the change in it. */
	after: readonly BalanceAttribute[];
	/** The boxes, the reason and the button. */
	children: ReactNode;
	id: string;
	/** What the servers have now. */
	live: readonly BalanceAttribute[];
	name: string;
}) {
	const isChanged = !sameAttributes(live, after);
	return (
		<div className="grid items-start gap-4 lg:grid-cols-[21rem_minmax(0,1fr)]">
			<section
				aria-label="The change"
				className="sticky top-12 z-20 min-w-0 overflow-hidden rounded-xl bg-card in-data-route-dialog:max-md:static max-lg:flex max-lg:gap-3 max-lg:p-3 max-lg:shadow-lg md:top-(--dialog-top,0px) lg:top-(--page-top)"
			>
				{isLineId(id) ? null : (
					<WeaponStage
						className="size-16 shrink-0 max-lg:rounded-lg max-lg:p-1 sm:size-28 lg:h-52 lg:w-full lg:p-4"
						id={id}
					/>
				)}
				<div className="min-w-0 flex-1 space-y-2 lg:p-4">
					<div>
						<h2 className="break-words font-semibold leading-tight lg:text-lg">
							{name}
						</h2>
						<p className="text-muted-foreground text-xs">
							{isChanged ? "Before and after your change" : "As it is now"}
						</p>
					</div>
					{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for boxes, this only scrolls. */}
					<div
						aria-label="Old and new values"
						className="max-h-32 overflow-y-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring sm:max-h-44 lg:max-h-[45dvh]"
						role="group"
						// biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll box must take focus to scroll with the keyboard.
						tabIndex={0}
					>
						<Preview after={after} id={id} live={live} />
					</div>
				</div>
			</section>
			<div className="min-w-0 space-y-4">{children}</div>
		</div>
	);
}
