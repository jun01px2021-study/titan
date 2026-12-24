import type { TicketThread } from "@hype/contracts/support";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { load } from "@/components/support/server-api";
import { TicketReplyBox } from "@/components/support/ticket-reply-box";
import { TicketThreadView } from "@/components/support/ticket-thread";

/**
 * The conversation of an application or a sponsorship on its own staff page
 * (#1629): what was sent, the replies and the reply box. `number` is null
 * when the conversation is gone. Server component.
 */
export async function StaffConversation({ number }: { number: number | null }) {
	const thread =
		number === null
			? null
			: await load<TicketThread>(`/api/support/admin/tickets/${number}`);
	if (!thread?.ok) {
		return (
			<Panel>
				<PanelTitle hint="It is gone." title="Conversation" />
			</Panel>
		);
	}
	const { ticket } = thread.data;
	return (
		<>
			<TicketThreadView name="Conversation" thread={thread.data} />
			<TicketReplyBox
				mode="staff"
				name="conversation"
				number={ticket.number}
				status={ticket.status}
			/>
		</>
	);
}
