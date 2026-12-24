"use client";

import type { AdminBundle } from "@hype/contracts/shop-bundles";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useState } from "react";

import { Credits } from "@/components/core/num";
import { QueryError } from "@/components/site/query-state";
import { itemName } from "@/components/supply/admin/rotation/item-line";

import { BundleForm } from "./bundle-form";
import { useAdminBundles } from "./use-bundles-admin";

const itemText = (item: AdminBundle["items"][number]): string =>
	item.quantity > 1 ? `${item.quantity} × ${itemName(item)}` : itemName(item);

function BundleRow({
	bundle,
	onEdit,
}: {
	bundle: AdminBundle;
	onEdit: () => void;
}) {
	return (
		<li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint p-3">
			<div className="min-w-0 flex-1 basis-60 space-y-0.5">
				<p className="flex flex-wrap items-center gap-2 font-medium text-sm">
					{bundle.name}
					{bundle.theme ? <Badge variant="outline">Theme</Badge> : null}
					{bundle.active ? null : <Badge variant="secondary">Off</Badge>}
				</p>
				<p className="text-muted-foreground text-xs">
					{bundle.items.map(itemText).join(", ")}
				</p>
				<p className="text-xs">
					<Credits cents={bundle.price} />{" "}
					<span className="text-muted-foreground">
						instead of <Credits cents={bundle.fullPrice} />
					</span>
				</p>
				{bundle.problem ? (
					<p className="text-warning text-xs">{bundle.problem}</p>
				) : null}
			</div>
			<Button
				aria-label={`Edit ${bundle.name}`}
				className="ml-auto"
				onClick={onEdit}
				size="sm"
				variant="outline"
			>
				Edit
			</Button>
		</li>
	);
}

/**
 * The shop's bundles (#314) for staff: the ones they made, and the set of
 * every profile theme (#1850), whose price they can change too.
 */
export function BundlesAdmin() {
	const { data, error, isPending, refetch } = useAdminBundles();
	// A bundle's id, or "new".
	const [editing, setEditing] = useState<string | null>(null);
	const bundles = data?.bundles ?? [];
	return (
		<section
			aria-labelledby="shop-bundles-admin"
			className="scroll-mt-20 space-y-4 rounded-xl bg-card p-4"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="font-semibold text-lg" id="shop-bundles-admin">
						Shop bundles
					</h2>
					<p className="text-muted-foreground text-sm">
						Items sold together for less than one by one. A bundle switched off
						leaves the shop at once.
					</p>
				</div>
				{data ? (
					<Button onClick={() => setEditing("new")}>New bundle</Button>
				) : null}
			</div>
			{isPending ? <Skeleton className="h-64 w-full rounded-lg" /> : null}
			{error && !data ? (
				<QueryError
					error={error}
					onRetry={() => {
						refetch();
					}}
					title="Couldn't load the bundles"
				/>
			) : null}
			{data && bundles.length === 0 ? (
				<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
					No bundle yet.
				</p>
			) : null}
			{bundles.length > 0 ? (
				<ul className="space-y-1.5">
					{bundles.map((bundle) => (
						<BundleRow
							bundle={bundle}
							key={bundle.id}
							onEdit={() => setEditing(bundle.id)}
						/>
					))}
				</ul>
			) : null}
			{editing ? (
				<BundleForm
					bundle={bundles.find(({ id }) => id === editing) ?? null}
					key={editing}
					onClose={() => setEditing(null)}
				/>
			) : null}
		</section>
	);
}
