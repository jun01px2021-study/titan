// The in-game menus of website pages (titantf/titan#1954). A menu is one file
// here (`PlayerMenu`) that reads and acts through the website's own services,
// plus one row of `g_PlayerMenus` in titan-players/player_menus.sp.
import { isAdult } from "@hype/contracts/age";
import { UserModel } from "@hype/db";
import type {
	PlayerMenuActBody,
	PlayerMenuActResponse,
	PlayerMenuName,
	PlayerMenuScreen,
} from "@hype/game-contract";

import { ageChecksOn } from "../../../lib/age-checks";
import { adultRequired, ageBracketOf } from "../../../lib/age-gate";
import { notFound } from "../../../lib/http";
import { forbiddenError } from "../../workshop/common";
import { checkMotdAccount } from "../core/motd";
import type { ObjectId } from "../core/types";
import { stripGameMarkup } from "../players-chat/util";
import { achievementsMenu } from "./achievements";
import { adventMenu } from "./advent";
import { bankMenu } from "./bank";
import { calendarMenu } from "./calendar";
import { cardsMenu } from "./cards";
import { collectionMenu } from "./collection";
import { craftingMenu } from "./crafting";
import { dailiesMenu } from "./dailies";
import { dropsMenu } from "./drops";
import { giveawaysMenu } from "./giveaways";
import { lotteryMenu } from "./lottery";
import { mapsMenu } from "./maps";
import { marketMenu } from "./market";
import { promoMenu } from "./promo";
import { referralMenu } from "./referral";
import { rulesMenu } from "./rules";
import { santaMenu } from "./santa";
import { fitScreen } from "./screen";
import { supplyMenu } from "./supply";
import { supportMenu } from "./support";
import type { MenuPlayer, PlayerMenu } from "./types";
import { weaponvotesMenu } from "./weaponvotes";
import { winrunMenu } from "./winrun";

/** A name without a menu here answers 404, and the game opens the website. */
export const PLAYER_MENU_PROVIDERS: Partial<
	Record<PlayerMenuName, PlayerMenu>
> = {
	achievements: achievementsMenu,
	advent: adventMenu,
	bank: bankMenu,
	calendar: calendarMenu,
	cards: cardsMenu,
	collection: collectionMenu,
	crafting: craftingMenu,
	dailies: dailiesMenu,
	drops: dropsMenu,
	giveaways: giveawaysMenu,
	lottery: lotteryMenu,
	maps: mapsMenu,
	market: marketMenu,
	promo: promoMenu,
	referral: referralMenu,
	rules: rulesMenu,
	santa: santaMenu,
	supply: supplyMenu,
	support: supportMenu,
	weaponvotes: weaponvotesMenu,
	winrun: winrunMenu,
};

const FIND = "find:";

interface Present {
	steamId: string;
	userId: ObjectId;
}

const menuPlayer = ({ steamId, userId }: Present): MenuPlayer => ({
	actor: { id: String(userId), role: "user", steamId },
	steamId,
	userId,
});

async function openMenu(
	{ userId }: Present,
	name: PlayerMenuName
): Promise<PlayerMenu> {
	const menu = PLAYER_MENU_PROVIDERS[name];
	if (!menu) {
		throw notFound();
	}
	if (menu.adult && ageChecksOn()) {
		const user = await UserModel.findById(userId).select("ageBracket").lean();
		if (!isAdult(ageBracketOf(user))) {
			throw adultRequired();
		}
	}
	return menu;
}

async function screenOf(
	menu: PlayerMenu,
	player: MenuPlayer,
	page: string
): Promise<PlayerMenuScreen> {
	const asked = page.startsWith(FIND) && !menu.finds ? "" : page;
	return fitScreen(await menu.screen(player, asked), asked);
}

/** The page after an action. It was done, so a page that is gone by now shows the first one. */
async function screenAfter(
	menu: PlayerMenu,
	player: MenuPlayer,
	page: string
): Promise<PlayerMenuScreen> {
	try {
		return await screenOf(menu, player, page);
	} catch (error) {
		if (page === "") {
			throw error;
		}
		return screenOf(menu, player, "");
	}
}

/** One page of a menu, for a player on the calling server. */
export async function playerMenuScreen(
	present: Present,
	name: PlayerMenuName,
	page: string
): Promise<PlayerMenuScreen> {
	const menu = await openMenu(present, name);
	return screenOf(menu, menuPlayer(present), page);
}

/**
 * The row a player picked. An account that cannot sign in to the website
 * cannot act from the game either.
 */
export async function playerMenuAct(
	present: Present,
	input: PlayerMenuActBody
): Promise<PlayerMenuActResponse> {
	const menu = await openMenu(present, input.menu);
	if (!menu.act) {
		throw notFound();
	}
	const { refusal } = await checkMotdAccount(present.userId, present.steamId);
	if (refusal) {
		throw forbiddenError("This account can not do that");
	}
	const player = menuPlayer(present);
	const { action, page, text } = input;
	const done = await menu.act(player, { action, page, text });
	return {
		message: stripGameMarkup(done.message, 200),
		screen: await screenAfter(menu, player, done.page ?? page),
	};
}
