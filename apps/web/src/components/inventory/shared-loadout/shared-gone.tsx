// A shared link whose loadout is private or deleted (#2031).

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import type { Route } from "next";
import Link from "next/link";

export function SharedGone({ what }: { what: "loadout" | "preset" }) {
	return (
		<Empty>
			<EmptyHeader>
				<EmptyTitle>This {what} is private or deleted</EmptyTitle>
				<EmptyDescription>
					Only the player who made it can share it again.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button
					nativeButton={false}
					render={
						<Link href={"/loadout?loadouts=browse" as Route} prefetch={false} />
					}
				>
					Browse loadouts
				</Button>
			</EmptyContent>
		</Empty>
	);
}
