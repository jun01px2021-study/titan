import { parentPath } from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { ArrowUpIcon } from "lucide-react";
import Link from "next/link";

import { hostPartHref } from "./host-links";

const LINK =
	"break-all rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** "Server files / cfg / sourcemod": each part opens that folder. */
export function FileCrumbs({ id, path }: { id: string; path: string }) {
	const parts = path ? path.split("/") : [];
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<nav
				aria-label="Folder"
				className="flex min-w-0 flex-wrap items-center gap-1 text-sm"
			>
				<Link
					aria-current={path ? undefined : "page"}
					className={`font-medium ${LINK}`}
					href={hostPartHref(id, "files")}
				>
					Server files
				</Link>
				{parts.map((part, index) => {
					const to = parts.slice(0, index + 1).join("/");
					return (
						<span className="flex items-center gap-1" key={to}>
							<span aria-hidden className="text-muted-foreground">
								/
							</span>
							<Link
								aria-current={to === path ? "page" : undefined}
								className={LINK}
								href={hostPartHref(id, "files", to)}
							>
								{part}
							</Link>
						</span>
					);
				})}
			</nav>
			{path ? (
				<Button
					nativeButton={false}
					render={<Link href={hostPartHref(id, "files", parentPath(path))} />}
					size="xs"
					variant="ghost"
				>
					<ArrowUpIcon data-icon="inline-start" />
					Up one folder
				</Button>
			) : null}
		</div>
	);
}
