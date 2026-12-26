"use client";

import { MessagesSquareIcon } from "lucide-react";

import { MiniChat } from "@/components/chat/mini-chat";
import { useMiniChatDock } from "@/components/chat/use-mini-chat-dock";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useT } from "@/i18n/provider";

import { useHomeWidgets } from "../home-widgets-provider";
import { WidgetButton, WidgetCard, WidgetThumb } from "../widget-card";
import { useWidgetRoomy } from "../widget-roomy";

/**
 * The home page's mini chat as a widget (#1334): players move or hide it
 * like the others. Signed out, a sign-in card (chat reads need an account).
 * In the Panel drawer below `xl` the 440px chat does not fit, so a short
 * card opens the full chat page or pops the chat into its corner panel
 * (CornerMiniChat), which phones show above the phone bar.
 */
export function ChatWidget() {
	const t = useT();
	const { signedIn } = useHomeWidgets();
	const roomy = useWidgetRoomy();
	const { act, dock } = useMiniChatDock();
	if (!signedIn) {
		return (
			<WidgetCard title={t("Chat")}>
				<p className="mb-3 text-muted-foreground text-sm">
					{t("Sign in to read the chat and talk to players on every server.")}
				</p>
				<SteamSignInButton className="w-full rounded-full" size="default" />
			</WidgetCard>
		);
	}
	if (roomy) {
		return (
			<WidgetCard title={t("Chat")}>
				<div className="flex items-center gap-3">
					<WidgetThumb icon={MessagesSquareIcon} />
					<p className="min-w-0 flex-1 text-muted-foreground text-sm">
						{t("Talk to players on every server.")}
					</p>
				</div>
				{/* Their own row: beside the text they squeeze it on a phone. */}
				<div className="mt-3 flex justify-end gap-2">
					<button
						className="inline-flex h-7 shrink-0 items-center rounded-full bg-muted px-3 font-semibold text-xs outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
						onClick={() => act(dock === "sidebar" ? "popOut" : "close")}
						type="button"
					>
						{dock === "sidebar" ? t("In corner") : t("Put back")}
					</button>
					<WidgetButton href="/chat">{t("Open chat")}</WidgetButton>
				</div>
			</WidgetCard>
		);
	}
	return <MiniChat />;
}
