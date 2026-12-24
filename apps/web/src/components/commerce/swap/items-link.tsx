"use client";

import { Button } from "@hype/ui/components/button";
import Link from "next/link";

import { BANK_PAGES } from "@/config/bank-pages";
import { useSectionOpen } from "@/hooks/use-feature-switches";

/** On to the TF2 items for gems; nothing while they take no orders (#1734). */
export function ItemsLink() {
	const { path, title } = BANK_PAGES.withdraw;
	return useSectionOpen(path) ? (
		<Button
			nativeButton={false}
			render={<Link href={path} />}
			size="sm"
			variant="secondary"
		>
			{title}
		</Button>
	) : null;
}
