"use client";

import { Button, buttonVariants } from "@hype/ui/components/button";
import { BookOpenIcon, PackageOpenIcon, WandIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { docsUrl } from "@/components/core/docs-link";
import { useT } from "@/i18n/provider";

import type { ActionKind } from "./item-action";
import type { InspectResult } from "./types";

type Primary = NonNullable<InspectResult["actions"]>["primary"];

/** What the item is for: opened, used, or only of use in the game. */
export function PrimaryAction({
	primary,
	pending,
	onOpenChest,
	run,
}: {
	primary: Primary;
	pending: boolean;
	/** Absent when chests cannot be opened (a player under 18). */
	onOpenChest?: () => void;
	run: (kind: ActionKind) => void;
}) {
	const t = useT();
	if (primary === "open") {
		return onOpenChest ? (
			<Button busy={pending} onClick={onOpenChest} size="sm">
				<PackageOpenIcon />
				{t("Open chest")}
			</Button>
		) : null;
	}
	if (primary === "open-fragment") {
		return (
			<Button busy={pending} onClick={() => run("open-fragment")} size="sm">
				<PackageOpenIcon />
				{t("Open fragment")}
			</Button>
		);
	}
	if (primary === "use") {
		return (
			<Button busy={pending} onClick={() => run("use")} size="sm">
				<WandIcon />
				{t("Use item")}
			</Button>
		);
	}
	if (primary === "in-game") {
		return (
			<Link
				className={buttonVariants({ size: "sm", variant: "secondary" })}
				href={docsUrl("economy/inventory#using-items") as Route}
			>
				<BookOpenIcon />
				{t("Only usable in-game")}
			</Link>
		);
	}
	return null;
}
