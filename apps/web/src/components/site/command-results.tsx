"use client";

import { opensNewTab } from "@hype/contracts/own-site";
import { CommandGroup, CommandItem } from "@hype/ui/components/command";
import { ExternalLinkIcon } from "lucide-react";

import { SearchResultBody } from "@/components/core/search-result";
import type { FoundGroup, FoundItem } from "@/lib/site-results";

/** What cmdk knows a result by: one thing can be in two groups. */
export const resultValue = (group: FoundGroup, item: FoundItem) =>
	`result ${group.key} ${item.id}`;

/**
 * The site search's results inside the menu, the same as /search shows for
 * the same words: a group per kind, the best match first. cmdk does not
 * filter them again: they already matched, often on words their names do not
 * show.
 */
export function CommandResults({
	groups,
	onPick,
}: {
	groups: FoundGroup[];
	onPick: (item: FoundItem) => void;
}) {
	return groups.map((group) => (
		<CommandGroup forceMount heading={group.title} key={group.key}>
			{group.items.map((item) => (
				<CommandItem
					forceMount
					key={item.id}
					onSelect={() => onPick(item)}
					value={resultValue(group, item)}
				>
					<SearchResultBody
						group={group.key}
						item={item}
						pictureClassName="size-6"
					/>
					{item.external && opensNewTab(item.href) ? (
						<ExternalLinkIcon className="opacity-60" />
					) : null}
				</CommandItem>
			))}
		</CommandGroup>
	));
}
