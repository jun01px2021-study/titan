import { Credits } from "@/components/core/num";

/** The price of a staked item, in its preview card. */
export const priceLine = ({ price }: { price: number }) => (
	<p className="tabular-nums">
		<Credits cents={price} />
	</p>
);

/** The price of a staked item, along the bottom of its tile. */
export function PriceLabel({ cents }: { cents: number }) {
	return (
		<span className="absolute inset-x-0 bottom-0 truncate bg-background/80 px-1 text-center font-mono text-[10px] tabular-nums">
			<Credits cents={cents} />
		</span>
	);
}
