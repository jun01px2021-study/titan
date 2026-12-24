import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

/** "Game servers", the way back to the list. */
export function BackToServers() {
	return (
		<Button
			nativeButton={false}
			render={<Link href="/admin/servers" />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			Game servers
		</Button>
	);
}
