import { Input } from "@hype/ui/components/input";
import { SearchIcon } from "lucide-react";

/** The site search (/search?q=), which finds the docs' answers too. */
export function HelpSearch() {
	return (
		<form action="/search" className="relative" method="get">
			<SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				aria-label="Search for help"
				className="h-11 pl-9 text-base"
				maxLength={100}
				name="q"
				placeholder="You have questions? We have the answers!"
				type="search"
			/>
		</form>
	);
}
