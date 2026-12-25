"use client";

import { buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";

import { KindBadge } from "./trade-kind";

export const NEW_POST_HREF = "/market/posts/new";

/**
 * What a new trade is for: titan items open the trade post form, TF2 items
 * the Outpost's slot page. Both are big buttons, phone first.
 */
export function PostChooser({
	onTf2,
	onTitan,
}: {
	onTf2: () => void;
	/** Opens the titan form in place; without it the card goes to its page. */
	onTitan?: () => void;
}) {
	const card = buttonVariants({
		className:
			"flex h-auto flex-col items-start justify-start gap-2 whitespace-normal rounded-xl p-4 text-left sm:p-5",
		variant: "secondary",
	});
	const titan = (
		<>
			<KindBadge kind="titan" />
			<span className="font-semibold text-base">Post a Titan trade</span>
			<span className="font-normal text-muted-foreground text-sm">
				Items from your Titan inventory, credits and gems. Players send you an
				offer on titan.tf.
			</span>
		</>
	);
	return (
		<section aria-label="What are you trading?" className="space-y-3">
			<h3 className="font-display font-extrabold text-xl uppercase leading-none">
				What are you trading?
			</h3>
			<div className="grid gap-3 sm:grid-cols-2">
				{onTitan ? (
					<button className={card} onClick={onTitan} type="button">
						{titan}
					</button>
				) : (
					<Link className={card} href={NEW_POST_HREF}>
						{titan}
					</Link>
				)}
				<button className={card} onClick={onTf2} type="button">
					<KindBadge kind="tf2" />
					<span className="font-semibold text-base">Post a TF2 trade</span>
					<span className="font-normal text-muted-foreground text-sm">
						Items from your TF2 backpack for any TF2 items you want, keys and
						metal too. The trade itself happens in Steam.
					</span>
				</button>
			</div>
		</section>
	);
}
