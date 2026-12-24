"use client";

import type { BundleLink } from "@hype/contracts/shop-bundles";
import { bundlePath } from "@hype/contracts/shop-paths";
import { ChevronRightIcon, PackageIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Credits } from "@/components/core/num";

/** The bundles an item is sold in (#1850); not the one whose page is open. */
export function PartOfBundles({ bundles }: { bundles?: BundleLink[] }) {
	const path = usePathname();
	const others = (bundles ?? []).filter(
		({ slug }) => bundlePath(slug) !== path
	);
	return others.length === 0 ? null : (
		<ul className="space-y-1.5">
			{others.map(({ name, price, slug }) => (
				<li key={slug}>
					<Link
						className="flex min-h-11 items-center gap-2 rounded-lg bg-tint px-3 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						href={bundlePath(slug) as Route}
					>
						<PackageIcon
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
						<span className="min-w-0 flex-1">
							Part of the <span className="font-medium">{name}</span>
						</span>
						<Credits cents={price} className="shrink-0 font-semibold" />
						<ChevronRightIcon
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</Link>
				</li>
			))}
		</ul>
	);
}
