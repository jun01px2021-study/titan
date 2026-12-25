// The menu sweep of the player, chat, news, hop, dodgeball and theme menus: a
// button does what it says right there, and shows the next step in place.
// Source pins: there is no SourcePawn VM in CI. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../game/tf/addons/sourcemod/scripting");
const read = (path: string) => readFileSync(join(DIR, path), "utf8");

describe("the player menus (#2029)", () => {
	test("an opened gift has a key for the next one", () => {
		const gifts = read("titan-players/gifts.sp");
		expect(gifts).toContain('"Open next gift (%d left)"');
		expect(gifts).toContain("Gifts_DropRow(client);");
	});

	test("a read notification has a key for the next one", () => {
		const inbox = read("titan-players/inbox.sp");
		expect(inbox).toContain('panel.DrawItem("Next notification");');
	});

	test("the inbox marks all as read and shows the same page", () => {
		const inbox = read("titan-players/inbox.sp");
		expect(inbox).toContain('panel.DrawItem("Mark all as read");');
		expect(inbox).toContain('body.SetBool("all", true);');
	});

	test("the results of a vote have a row for the next open vote", () => {
		const menu = read("titan-players/votes_menu.sp");
		expect(menu).toContain('menu.AddItem(VOTE_INFO_NEXT, "Next vote');
		expect(menu).toContain("VotesCast_OpenNext(client);");
	});

	test("the vote line names a word that finds only that vote", () => {
		const ad = read("titan-players/votes_ad.sp");
		expect(ad).toContain("== 1 && hits.Get(0) == index;");
	});

	test("!hud opens the HUD settings", () => {
		const settings = read("titan-players/settings.sp");
		const search = read("titan-players/settings_search.sp");
		expect(settings).toContain('RegConsoleCmd("sm_hud", Command_Hud,');
		expect(search).toContain('SettingsSearch_Open(client, "hud");');
	});

	test("Get Titan+ opens at once, with no page of one row", () => {
		const settings = read("titan-players/settings.sp");
		expect(settings).toContain("Settings_BuyPlus(client);");
	});

	test("Back from a HUD position returns to its row", () => {
		const place = read("titan-players/settings_place.sp");
		expect(place).toContain('PushMenuCell(menu, "first", first);');
	});

	test("Calendar opens the calendar menu", () => {
		for (const file of ["today", "events"]) {
			const source = read(`titan-players/${file}.sp`);
			expect(source).toContain('FakeClientCommand(client, "sm_calendar");');
		}
	});

	test("!toptime opens the board, and 7 changes the period", () => {
		const board = read("titan-players/playtime_board.sp");
		expect(board).toContain("panel.CurrentKey = TOPTIME_KEY_PERIOD;");
		expect(board).not.toContain("TopTime_ShowPeriods");
	});

	test("a profile shows its statistics on the same page", () => {
		for (const file of ["profile", "board_profile"]) {
			const source = read(`titan-players/${file}.sp`);
			expect(source).toContain("Profile_AddStatistics(menu, ");
			expect(source).toContain("Titan_FitMenu(menu, ");
			expect(source).not.toContain("_ShowStatistics");
		}
	});
});

describe("the chat menus (#2029)", () => {
	test("a report asks for the text in chat", () => {
		const report = read("titan-chat/report.sp");
		expect(report).toContain("Report_Ask(client);");
		expect(report).toContain("Type what went wrong in chat.");
	});

	test("a disconnect drops the report before the capture", () => {
		const chat = read("titan-chat.sp");
		const report = chat.indexOf("Report_OnDisconnect(client);");
		expect(report).toBeGreaterThan(-1);
		expect(report).toBeLessThan(chat.indexOf("Capture_OnDisconnect(client);"));
	});

	test("Back from a conversation keeps the page of the list", () => {
		expect(read("titan-chat/dm_talk.sp")).toContain("DmMenu_ListBack(client);");
		expect(read("titan-chat/dm_menu.sp")).toContain(
			"DmMenu_LoadList(client, g_DmScreen[client].page);"
		);
	});

	test("a declined proposal shows the ones that are left", () => {
		const menus = read("titan-chat/couples_menus.sp");
		expect(menus).toContain(
			"CouplesMenus_AfterAnswer(client, g_sCouplePickId[client]);"
		);
	});

	test("!marry with a name lists the players it fits", () => {
		const menus = read("titan-chat/couples_menus.sp");
		expect(menus).toContain("CouplesMenus_ShowPicker(client, pattern);");
	});

	test("Back from the prefixes opens the chat settings", () => {
		const prefix = read("titan-chat/prefix.sp");
		expect(prefix).toContain('FakeClientCommand(client, "sm_settings chat");');
	});
});

describe("the other menus (#2029)", () => {
	test("Read it goes back to the news item", () => {
		const news = read("titan-server/news.sp");
		expect(news).toContain("News_Read(client, news, id);");
	});

	test("a server that cannot be joined goes back to the list", () => {
		expect(read("titan-hop/confirm.sp")).toContain("Menu_Return(client);");
		expect(read("titan-hop/afk_offer.sp")).toContain(
			'FakeClientCommand(client, "sm_hop");'
		);
	});

	test("!dtop opens the board, and Back picks the season", () => {
		const top = read("titan-dodgeball/top.sp");
		expect(top).toContain('RegConsoleCmd("sm_dtop", Command_DodgeballTop,');
		expect(top).toContain("Top_ShowSeasons(client);");
	});

	test("the theme list opens again on the page of the pick", () => {
		const themes = read("titan-seasonal/themes_menu.sp");
		expect(themes).toContain("s_iThemeFirst[client] = menu.Selection;");
	});
});
