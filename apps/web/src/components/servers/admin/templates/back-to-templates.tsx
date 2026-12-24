import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { TEMPLATES_HREF } from "../server-links";

/** "All templates", the way back to the list. */
export function BackToTemplates() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={TEMPLATES_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All templates
		</Button>
	);
}
