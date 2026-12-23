import { Skeleton } from "@hype/ui/components/skeleton";
import { ExternalLinkIcon } from "lucide-react";

import {
	KEY_PRICE_TITLE,
	refinedInKeys,
	refinedText,
	useKeyPrice,
} from "../lib/key-price";
import { useCommand } from "../lib/queries";
import { relativeTime } from "../lib/time";
import { useNow } from "../lib/use-now";

/** What a key and refined metal trade for, with the listings behind it (#844). */
export function KeyPriceCard() {
	const { data, isError, refetch } = useKeyPrice();
	const now = useNow();
	const link = useCommand("open_link");
	const price = data?.key;
	return (
		<section
			aria-label={KEY_PRICE_TITLE}
			className="rounded-3xl bg-card p-5"
			data-testid="key-price"
		>
			<h3 className="font-semibold">{KEY_PRICE_TITLE}</h3>
			{price ? (
				<dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3 tabular-nums">
					<Figure name="1 key" value={refinedText(price.scrap)} />
					<Figure name="1 refined metal" value={refinedInKeys(price.scrap)} />
				</dl>
			) : null}
			{data && !price ? (
				<p className="mt-3 text-muted-foreground text-sm">
					Too few listings right now to tell a price.
				</p>
			) : null}
			{data || isError ? null : <Skeleton className="mt-3 h-12 w-56" />}
			{isError && !data ? (
				<p className="mt-3 text-muted-foreground text-sm">
					The prices didn't load.{" "}
					<button
						className="font-semibold text-foreground underline underline-offset-4"
						onClick={() => refetch()}
						type="button"
					>
						Try again
					</button>
				</p>
			) : null}
			{data ? (
				<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
					{price ? (
						<span>
							{`Middle of ${price.listings} listings, ${relativeTime(price.updatedAt, now)}`}
						</span>
					) : null}
					<button
						className="inline-flex items-center gap-1.5 font-semibold text-foreground underline-offset-4 hover:underline"
						onClick={() => link.mutate({ url: data.source.url })}
						type="button"
					>
						{data.source.name}
						<ExternalLinkIcon aria-hidden className="size-3.5" />
					</button>
				</div>
			) : null}
		</section>
	);
}

function Figure({ name, value }: { name: string; value: string }) {
	return (
		<div>
			<dt className="text-muted-foreground text-sm">{name}</dt>
			<dd className="mt-1 font-display font-extrabold text-2xl leading-none">
				{value}
			</dd>
		</div>
	);
}
