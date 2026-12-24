import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { type PetFact, petFacts } from "@hype/contracts/pets/words";
import { cn } from "@hype/ui/lib/utils";

function Fact({ label, swatch, text }: PetFact) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="flex items-center gap-1.5 font-semibold text-sm">
				{swatch ? (
					<span
						aria-hidden
						className="size-3 shrink-0 rounded-full border"
						style={{ backgroundColor: swatch }}
					/>
				) : null}
				<span className="min-w-0 break-words">{text}</span>
			</dd>
		</div>
	);
}

/** Everything the site says of one pet (#1608), for its owner and others. */
export function PetFacts({
	className,
	pet,
}: {
	className?: string;
	pet: PetCopyView;
}) {
	return (
		<dl className={cn("grid grid-cols-2 gap-x-4 gap-y-2", className)}>
			{petFacts(pet).map((fact) => (
				<Fact key={fact.label} {...fact} />
			))}
		</dl>
	);
}
