import { PageContainer, PageHeader } from "@/components/site/page-header";
import { InboxSkeleton } from "@/components/social/messages/inbox-skeleton";

export default function MessagesLoading() {
	return (
		<PageContainer className="max-w-3xl">
			<PageHeader
				description="Private conversations. Only you and the other player can read them."
				title="Messages"
			/>
			<InboxSkeleton />
		</PageContainer>
	);
}
