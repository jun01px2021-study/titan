import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { CloudOffIcon, SearchXIcon } from "lucide-react";

const PANEL = "rounded-xl bg-card py-12";

/** The API failed: say so and offer a retry. */
export function CatalogError({
	message,
	onRetry,
	retrying,
}: {
	message: string;
	onRetry: () => void;
	retrying: boolean;
}) {
	return (
		<Empty className={PANEL} role="alert">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<CloudOffIcon />
				</EmptyMedia>
				<EmptyTitle>Couldn't load the item catalog</EmptyTitle>
				<EmptyDescription>{message}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button disabled={retrying} onClick={onRetry} variant="secondary">
					{retrying ? "Trying again" : "Try again"}
				</Button>
			</EmptyContent>
		</Empty>
	);
}

/** Nothing matches the search and filters, with one way out. */
export function CatalogNoResults({
	q,
	onClear,
}: {
	q: string;
	onClear: () => void;
}) {
	return (
		<Empty className={PANEL}>
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<SearchXIcon />
				</EmptyMedia>
				<EmptyTitle>No items match</EmptyTitle>
				<EmptyDescription>
					{q
						? `Nothing found for “${q}” with these filters. Check the spelling or clear the filters.`
						: "No item has every one of these filters. Clear some to see more."}
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button onClick={onClear} variant="secondary">
					Clear search and filters
				</Button>
			</EmptyContent>
		</Empty>
	);
}
