import type { Blueprint, Blueprints } from "@hype/contracts/blueprints";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlueprintsPage } from "@/components/blueprints/blueprints-page";
import { lightPools } from "@/components/blueprints/pool";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGet } from "@/lib/api";
import { blueprintDescription } from "@/lib/og/blueprint-model";
import { describe, pageMetadata } from "@/lib/seo";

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
		description: describe(blueprintDescription(blueprint)),
		// opengraph-image.tsx draws it.
		image: null,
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
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Blueprints", path: "/blueprints" },
					{ name: blueprint.name, path: `/blueprints/${blueprint.id}` },
				])}
			/>
			<BlueprintsPage
				blueprints={lightPools(blueprints, blueprint.id)}
				open={blueprint.id}
			/>
		</>
	);
}
