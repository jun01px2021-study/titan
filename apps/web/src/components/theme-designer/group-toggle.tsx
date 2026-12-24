"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";

/** The groups of a long list as small buttons; one is on show at a time. */
export function GroupToggle<Id extends string>({
	groups,
	label,
	onGroup,
	value,
}: {
	groups: readonly { id: Id; name: string }[];
	label: string;
	onGroup: (group: Id) => void;
	value: Id;
}) {
	return (
		<ToggleGroup
			aria-label={label}
			className="w-full flex-wrap"
			onValueChange={([next]) => {
				const found = groups.find(({ id }) => id === next);
				if (found) {
					onGroup(found.id);
				}
			}}
			spacing={1}
			value={[value]}
		>
			{groups.map(({ id, name }) => (
				<ToggleGroupItem
					className="h-11 px-2.5 text-xs lg:h-8"
					key={id}
					value={id}
				>
					{name}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}
