import type { Blueprint, Blueprints } from "@hype/contracts/blueprints";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlueprintsPage } from "@/components/blueprints/blueprints-page";
import { lightPools } from "@/components/blueprints/pool";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

async function load({
	params,
}: Props): Promise<{ blueprint: Blueprint; blueprints: Blueprint[] }> {
	const { id } = await params;
	const { blueprints } = await apiGet<Blueprints>("/api/blueprints");
	const blueprint = blueprints.find((b) => b.id === id);
	return blueprint ? { blueprint, blueprints } : notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { blueprint } = await load(props);
	return pageMetadata({
		description: blueprint.description,
		path: `/blueprints/${blueprint.id}`,
		title:
			blueprint.output.kind === "pool"
				? blueprint.name
				: `${blueprint.name} blueprint`,
	});
}

export default async function Page(props: Props) {
	const { blueprint, blueprints } = await load(props);
	return (
		<BlueprintsPage
			blueprints={lightPools(blueprints, blueprint.id)}
			open={blueprint.id}
		/>
	);
}
