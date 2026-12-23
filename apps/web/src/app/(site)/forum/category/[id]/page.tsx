// Legacy forum.php?category=<id> (forum/category/<id>): the threads of a tag.
import type { Metadata } from "next";

import {
	CategoryPage,
	categoryMetadata,
} from "@/components/forum/category-page";

interface Props {
	params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	return categoryMetadata(id, "overview");
}

export default async function ForumCategoryPage({ params }: Props) {
	const { id } = await params;
	return <CategoryPage feed="overview" id={id} />;
}
