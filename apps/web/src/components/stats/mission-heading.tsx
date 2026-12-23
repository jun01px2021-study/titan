import type { ReactNode } from "react";

/** A heading over a part of the MvM records page. */
export function MissionHeading({
	children,
	id,
}: {
	children: ReactNode;
	id: string;
}) {
	return (
		<h2
			className="mb-3 font-display font-extrabold text-xl uppercase leading-tight"
			id={id}
		>
			{children}
		</h2>
	);
}
