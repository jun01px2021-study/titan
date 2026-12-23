// titan-mvm: the rules of the spell drops (#883): when a robot drops a spell book, which spell is
// in it and how hard the spells hit. Pure functions (tests/test-titan-mvm-spells.sp).

#define SPELLS_FIREBALL 0
#define SPELLS_BATS 1
#define SPELLS_HEAL 2
#define SPELLS_INVIS 3
#define SPELLS_METEOR 4      // the first rare one
#define SPELLS_LIGHTNING 5
#define SPELLS_COUNT 6

#define SPELLS_RARE_PERCENT 15

/** The chat name of a spell, "" for none. */
stock void Spells_Name(int spell, char[] out, int maxlen)
{
	switch (spell)
	{
		case SPELLS_FIREBALL: strcopy(out, maxlen, "Fireball");
		case SPELLS_BATS: strcopy(out, maxlen, "Swarm of Bats");
		case SPELLS_HEAL: strcopy(out, maxlen, "Healing Aura");
		case SPELLS_INVIS: strcopy(out, maxlen, "Invisibility");
		case SPELLS_METEOR: strcopy(out, maxlen, "Meteor Shower");
		case SPELLS_LIGHTNING: strcopy(out, maxlen, "Ball o' Lightning");
		default: out[0] = '\0';
	}
}

stock bool Spells_IsRare(int spell)
{
	return spell >= SPELLS_METEOR && spell < SPELLS_COUNT;
}

/** The spell of a book: `rareRoll` 0..99, `pick` any number from 0. */
stock int Spells_Roll(int rareRoll, int pick)
{
	if (rareRoll < SPELLS_RARE_PERCENT)
	{
		return SPELLS_METEOR + pick % (SPELLS_COUNT - SPELLS_METEOR);
	}
	return pick % SPELLS_METEOR;
}

/** The next destroyed robot drops a book: `next` seconds are reached and there is room for one more. */
stock bool Spells_Drops(float now, float next, int alive, int limit)
{
	return next > 0.0 && now >= next && alive < limit;
}

/**
 * The least one hit of a spell takes, in percent of the target's max health, so spells stay worth
 * casting however much health the robots have. Meteors, bats and lightning hit many times.
 */
stock float Spells_HitPercent(int spell, bool big)
{
	switch (spell)
	{
		case SPELLS_FIREBALL: return big ? 8.0 : 50.0;
		case SPELLS_BATS: return big ? 3.0 : 15.0;
		case SPELLS_METEOR: return big ? 3.0 : 35.0;
		case SPELLS_LIGHTNING: return big ? 0.5 : 5.0;
	}
	return 0.0;
}

/** The damage of one spell hit on a robot or tank with `maxHealth`. */
stock float Spells_Damage(int spell, bool big, float damage, int maxHealth, float scale)
{
	float least = float(maxHealth) * Spells_HitPercent(spell, big) / 100.0 * scale;
	return least > damage ? least : damage;
}

/** The hit comes from a spell: the class of its inflictor. */
stock bool Spells_IsSpellEntity(const char[] classname)
{
	return StrContains(classname, "spell", false) != -1 || StrContains(classname, "lightningorb", false) != -1;
}
