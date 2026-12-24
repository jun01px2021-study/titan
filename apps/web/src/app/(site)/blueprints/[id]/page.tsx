import type { Blueprint, Blueprints } from "@hype/contracts/blueprints";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlueprintsPage } from "@/components/blueprints/blueprints-page";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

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
		title: `${blueprint.name} blueprint`,
	});
}

export default async function Page(props: Props) {
	const [me, { blueprint, blueprints }] = await Promise.all([
		getMe(),
		load(props),
	]);
	return (
		<BlueprintsPage
			blueprints={blueprints}
			open={blueprint.id}
			signedIn={me !== null}
		/>
	);
}
