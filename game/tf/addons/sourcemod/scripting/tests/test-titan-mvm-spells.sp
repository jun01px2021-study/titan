// Tests of the pure rules of titan-mvm's spell drops (titan-mvm/spells-pure.sp, #883): when a
// robot drops a book, which spell is in it and how hard it hits. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/spells-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm spell drops",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/spells-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-spells");
	Tests_Run("Spells_Roll", Test_Roll);
	Tests_Run("Spells_Name", Test_Name);
	Tests_Run("Spells_Drops", Test_Drops);
	Tests_Run("Spells_Damage", Test_Damage);
	Tests_Run("Spells_IsSpellEntity", Test_Entity);
	Tests_End();
}

void Test_Roll()
{
	AssertEq("a common book", Spells_Roll(15, 0), SPELLS_FIREBALL);
	AssertEq("the last common spell", Spells_Roll(99, 3), SPELLS_INVIS);
	AssertEq("common spells go round", Spells_Roll(99, 4), SPELLS_FIREBALL);
	AssertEq("a rare book", Spells_Roll(14, 0), SPELLS_METEOR);
	AssertEq("the other rare spell", Spells_Roll(0, 1), SPELLS_LIGHTNING);
	AssertEq("rare spells go round", Spells_Roll(0, 2), SPELLS_METEOR);
	AssertFalse("invisibility is common", Spells_IsRare(SPELLS_INVIS));
	AssertTrue("lightning is rare", Spells_IsRare(SPELLS_LIGHTNING));
	AssertFalse("no spell is not rare", Spells_IsRare(-1));
}

void Test_Name()
{
	char name[32];
	for (int spell = 0; spell < SPELLS_COUNT; spell++)
	{
		Spells_Name(spell, name, sizeof(name));
		AssertTrue("every spell has a name", name[0] != '\0');
	}
	Spells_Name(-1, name, sizeof(name));
	AssertStrEq("no spell", name, "");
}

void Test_Drops()
{
	AssertTrue("time is up", Spells_Drops(80.0, 75.0, 0, 3));
	AssertFalse("too early", Spells_Drops(70.0, 75.0, 0, 3));
	AssertFalse("enough books around", Spells_Drops(80.0, 75.0, 3, 3));
	AssertFalse("no wave", Spells_Drops(80.0, 0.0, 0, 3));
}

void Test_Damage()
{
	AssertTrue("half of a robot", Spells_Damage(SPELLS_FIREBALL, false, 100.0, 1000, 1.0) == 500.0);
	AssertTrue("TF2's own damage when it is more", Spells_Damage(SPELLS_FIREBALL, false, 100.0, 125, 1.0) == 100.0);
	AssertTrue("a giant loses less", Spells_Damage(SPELLS_FIREBALL, true, 100.0, 5000, 1.0) == 400.0);
	AssertTrue("scaled", Spells_Damage(SPELLS_FIREBALL, false, 100.0, 1000, 0.5) == 250.0);
	AssertTrue("scale 0 keeps TF2's damage", Spells_Damage(SPELLS_METEOR, false, 100.0, 100000, 0.0) == 100.0);
	AssertTrue("healing does not hurt", Spells_Damage(SPELLS_HEAL, false, 0.0, 1000, 1.0) == 0.0);
}

void Test_Entity()
{
	AssertTrue("fireball", Spells_IsSpellEntity("tf_projectile_spellfireball"));
	AssertTrue("lightning", Spells_IsSpellEntity("tf_projectile_lightningorb"));
	AssertFalse("rocket", Spells_IsSpellEntity("tf_projectile_rocket"));
}
