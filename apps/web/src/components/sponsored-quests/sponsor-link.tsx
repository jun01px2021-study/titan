// The way from the Daily contracts tab to the page that sponsors one (#174).
import type { Route } from "next";
import Link from "next/link";

export function SponsorLink() {
	return (
		<p className="text-muted-foreground text-sm">
			Have a sponsored server or a creator tag?{" "}
			<Link
				className="font-medium text-foreground underline underline-offset-2"
				href={"/contracts/sponsor" as Route}
			>
				Sponsor a daily contract
			</Link>
			.
		</p>
	);
}
