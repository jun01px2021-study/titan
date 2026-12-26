import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { INVENTORY_PAGES } from "@/config/inventory-pages";
import { getT, messagesFor } from "@/i18n/server";
import { translate } from "@/i18n/translate";
import { apiGet } from "@/lib/api";
import { getMe } from "@/lib/session";

import { ANY, withCategory } from "./category-url";
import { INVENTORY_FIRST_PAGE } from "./constants";
import { InventoryBrowser } from "./inventory-browser";
import type { InventoryMode, InventoryPage } from "./types";
import { UserSearch } from "./user-search";

/** The viewer's own inventory, in one of its modes; signed out, the way in. */
export async function MyInventory({
	mode,
	searchParams,
}: {
	mode: InventoryMode;
	searchParams: Promise<{ category?: string }>;
}) {
	const [{ category }, me] = await Promise.all([searchParams, getMe()]);
	if (!me) {
		const [nav, messages] = await Promise.all([
			getT(),
			messagesFor("inventory"),
		]);
		const t = (text: string) => translate(messages, text);
		return (
			<PageContainer>
				<PageHeader
					description={t("Look up any player's public inventory.")}
					title={nav("Inventory")}
				/>
				<div className="space-y-6">
					<UserSearch basePath="/inventory" />
					<SignInRequired
						callbackURL={`${INVENTORY_PAGES[mode].path}${withCategory("", category || ANY)}`}
						description={t("Sign in to manage your own inventory.")}
					/>
				</div>
			</PageContainer>
		);
	}
	// First page in the first HTML (the client query takes it as initialData).
	const initialPage = await apiGet<InventoryPage>(
		"/api/inventory/users/me/items",
		{ ...INVENTORY_FIRST_PAGE, mode }
	).catch(() => undefined);
	return <InventoryBrowser initialPage={initialPage} mode={mode} user="me" />;
}
