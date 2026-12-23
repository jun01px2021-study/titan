// Tests of each player's own upgrade list on Machine Attacks (titan-mvm/upgrade-lists-pure.sp, #1675): which list a
// sign is for, the place in the combined list, what a class sees, and the wait while the station's screen is open.
// Run by `bun run game:test:sm`. The same on a real server: game/tests/upgrade-lists.sh.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/autoupgrade-lists.sp"
#include "../titan-mvm/upgrade-lists-pure.sp"

static ArrayList s_hPool;
static ArrayList s_hLists;

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm own upgrade lists",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/upgrade-lists-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	s_hPool = new ArrayList(sizeof(UpEntry));
	s_hLists = new ArrayList(sizeof(UpList));
	Tests_Begin("titan-mvm-upgrade-lists");
	Tests_Run("the list of a file and of a sign", Test_Kinds);
	Tests_Run("the path in a map output", Test_Paths);
	Tests_Run("places in a list and in the pool", Test_Places);
	Tests_Run("an upgrade TF2 leaves out", Test_Drop);
	Tests_Run("what a class starts with and sees", Test_Views);
	Tests_Run("the screen is open", Test_Open);
	Tests_End();
}

/** A map with NORMAL, PREMIUM, Scout, Soldier and SUPPORT. "damage" is in three of them, once in the pool. */
static void Fill()
{
	UpPure_Clear(s_hPool, s_hLists);
	int normal = UpPure_AddList(s_hLists, "scripts/items/mvm_upgrades.txt");
	int premium = UpPure_AddList(s_hLists, "scripts/items/mvm_pu_new.txt");
	int scout = UpPure_AddList(s_hLists, "scripts/items/mvm_pu_scout_new.txt");
	int soldier = UpPure_AddList(s_hLists, "scripts/items/mvm_pu_soldier_new.txt");
	int support = UpPure_AddList(s_hLists, "scripts/items/mvm_pu_po_new.txt");
	Add(normal, "damage", "400");
	Add(normal, "speed", "100");
	Add(premium, "ammo", "50");
	Add(premium, "damage", "400");
	Add(scout, "jump", "200");
	Add(scout, "damage", "400");
	Add(soldier, "rocket", "300");
	Add(soldier, "jump", "250");
	Add(support, "shield", "500");
}

static void Add(int list, const char[] attr, const char[] cost)
{
	UpEntry entry;
	strcopy(entry.attr, sizeof(entry.attr), attr);
	strcopy(entry.cost, sizeof(entry.cost), cost);
	UpPure_AddEntry(s_hPool, s_hLists, list, entry);
}

static void At(int list, int place, const char[] attr, const char[] cost)
{
	UpEntry entry;
	s_hPool.GetArray(UpPure_ToPool(s_hLists, list, place), entry, sizeof(entry));
	AssertStrEq("the same upgrade", entry.attr, attr);
	AssertStrEq("at the same price", entry.cost, cost);
}

void Test_Kinds()
{
	AssertEq("TF2's own", UpPure_KindOf("scripts/items/mvm_upgrades.txt"), UPKIND_NORMAL);
	AssertEq("PREMIUM", UpPure_KindOf("scripts/ma_pu/mvm_pu.txt"), UPKIND_PREMIUM);
	AssertEq("SUPPORT", UpPure_KindOf("scripts/items/mvm_pu_po_new.txt"), UPKIND_SUPPORT);
	AssertEq("PACKAGE", UpPure_KindOf("scripts/items/mvm_pu_pa_new.txt"), UPKIND_PACKAGE);
	AssertEq("MELEE", UpPure_KindOf("scripts/ma_pu/mvm_pu_melee.txt"), UPKIND_MELEE);
	AssertEq("any other", UpPure_KindOf("scripts/items/mine.txt"), UPKIND_UNKNOWN);
	static const char ends[][] = { "n", "sc", "sn", "so", "de", "me", "he", "py", "sp", "en", "p", "po", "pa" };
	static const char files[][] = { "upgrades", "pu_scout", "pu_sniper", "pu_soldier", "pu_demoman", "pu_medic", "pu_heavy", "pu_pyro", "pu_spy", "pu_engineer", "pu", "pu_po", "pu_pa" };
	char name[64], path[64];
	for (int i = 0; i < sizeof(ends); i++)
	{
		FormatEx(name, sizeof(name), "upgrade_button_%s", ends[i]);
		FormatEx(path, sizeof(path), "scripts/items/mvm_%s.txt", files[i]);
		AssertEq(name, UpPure_KindOfSign(name), UpPure_KindOf(path));
	}
	AssertEq("not a sign", UpPure_KindOfSign("door_button"), UPKIND_UNKNOWN);
	AssertEq("a sign nobody knows", UpPure_KindOfSign("upgrade_button_x"), UPKIND_UNKNOWN);
	UpPure_KindName(3, name, sizeof(name));
	AssertStrEq("a class's name", name, "Soldier");
}

void Test_Paths()
{
	char path[PLATFORM_MAX_PATH];
	AssertTrue("with commas", UpPure_PathIn("tf_gamerules,SetCustomUpgradesFile,scripts/items/mvm_pu_new.txt,0,-1", path, sizeof(path)));
	AssertStrEq("its path", path, "scripts/items/mvm_pu_new.txt");
	AssertTrue("with ESC", UpPure_PathIn("tf_gamerules\x1BSetCustomUpgradesFile\x1Bscripts/ma_pu/mvm_pu.txt\x1B0\x1B-1", path, sizeof(path)));
	AssertStrEq("its path too", path, "scripts/ma_pu/mvm_pu.txt");
	AssertFalse("another output", UpPure_PathIn("door,Open,,0,-1", path, sizeof(path)));
	AssertFalse("no path", UpPure_PathIn("tf_gamerules,SetCustomUpgradesFile,,0,-1", path, sizeof(path)));
}

void Test_Places()
{
	Fill();
	AssertEq("each different upgrade once", s_hPool.Length, 7);
	AssertEq("the same file again is the same list", UpPure_AddList(s_hLists, "scripts/items/MVM_PU_new.txt"), 1);
	At(2, 0, "jump", "200");
	At(2, 1, "damage", "400");
	At(3, 1, "jump", "250"); // the other price is another upgrade
	AssertEq("PREMIUM's damage is NORMAL's", UpPure_ToPool(s_hLists, 1, 1), UpPure_ToPool(s_hLists, 0, 0));
	AssertEq("past the end", UpPure_ToPool(s_hLists, 2, 2), -1);
	AssertEq("below the start", UpPure_ToPool(s_hLists, 2, -1), -1);
	AssertEq("no list", UpPure_ToPool(s_hLists, -1, 0), -1);
}

void Test_Drop()
{
	Fill();
	UpPure_Drop(s_hPool, s_hLists, UpPure_ToPool(s_hLists, 2, 0));
	AssertEq("one less", s_hPool.Length, 6);
	At(2, 0, "damage", "400"); // moved up, as in the player's own game
	At(3, 0, "rocket", "300");
	At(3, 1, "jump", "250");
	At(4, 0, "shield", "500");
}

void Test_Views()
{
	Fill();
	AssertEq("a Scout starts with the Scout's", UpPure_AfterClass(s_hLists, 1, 0), 2);
	AssertEq("a Soldier with the Soldier's", UpPure_AfterClass(s_hLists, 3, 0), 3);
	AssertEq("a Spy has none here: the map's first", UpPure_AfterClass(s_hLists, 8, 0), 0);
	AssertEq("auto-upgrade: PREMIUM and the own list", UpPure_AutoView(s_hLists, 1, 0, 2), (1 << 1) | (1 << 2));
	AssertEq("not another class's that was opened", UpPure_AutoView(s_hLists, 1, 0, 3), (1 << 1) | (1 << 2));
	AssertEq("SUPPORT when picked", UpPure_AutoView(s_hLists, 1, 0, 4), (1 << 1) | (1 << 2) | (1 << 4));
	AssertEq("the menu has the map's first and the picked one too", UpPure_MenuView(s_hLists, 1, 0, 3), (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3));
}

void Test_Open()
{
	UpPlayer player;
	player.list = 2;
	player.next = -1;
	AssertTrue("closed: at once", UpPure_Pick(player, 1));
	AssertEq("has it", player.list, 1);
	player.open = true;
	AssertFalse("open: it waits", UpPure_Pick(player, 4));
	AssertFalse("the last one counts", UpPure_Pick(player, 3));
	AssertEq("still the old one", player.list, 1);
	AssertTrue("closed again", UpPure_Close(player));
	AssertEq("has the last one", player.list, 3);
	AssertFalse("nothing waits any more", UpPure_Close(player));
}
