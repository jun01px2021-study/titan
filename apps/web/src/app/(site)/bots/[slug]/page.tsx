import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/site/page-header";
import { BotProfilePage } from "@/components/social/news/bot-profile-page";
import type { BotProfile } from "@/components/social/news/types";
import { apiGetOrNull } from "@/lib/api";
import { BOT_SLUG_RE, botSeo } from "@/lib/og/bot-model";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ slug: string }>;
}

function load(slug: string) {
	return BOT_SLUG_RE.test(slug)
		? apiGetOrNull<BotProfile>(`/api/social/bots/${slug}`)
		: Promise.resolve(null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { slug } = await params;
	const profile = await load(slug);
	if (!profile) {
		return { title: "News bot not found" };
	}
	return pageMetadata({
		...botSeo(profile),
		image: null,
		path: `/bots/${slug}`,
	});
}

/** A news bot's profile: what it posts, from where, how much, and its latest posts. */
export default async function BotPage({ params }: Props) {
	const { slug } = await params;
	const profile = await load(slug);
	if (!profile) {
		notFound();
	}
	return (
		<PageContainer className="max-w-3xl">
			<BotProfilePage initial={profile} slug={slug} />
		</PageContainer>
	);
}
