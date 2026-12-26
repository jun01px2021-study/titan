import { EmotesSkeleton } from "@/components/chat/emotes-skeleton";
import { PageContainer } from "@/components/site/page-header";

export default function EmotesLoading() {
	return (
		<PageContainer>
			<EmotesSkeleton />
		</PageContainer>
	);
}
