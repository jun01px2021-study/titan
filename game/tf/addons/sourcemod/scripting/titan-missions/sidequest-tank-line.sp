// titan-missions: the rogue Tank's health in chat when it comes (#1694), as titan-mvm/tank-line.sp
// says it for wave Tanks. The words: SideQuestTank_SpawnLine (sidequest-tank-rules.sp).

/**
 * For everyone, on the Tank's first step: after the contract's own start line, and never for a Tank
 * that could not be made. Its health is the plugin's, not the prop's m_iHealth, so the log has the
 * number the boss bar shows.
 */
void SideQuestTank_Say(int tank, int health, int most)
{
	char line[96];
	SideQuestTank_SpawnLine(most, QL_COLOR_MYTHIC, "\x01", line, sizeof(line));
	Titan_PrintPlainAll("%s", line);
	SideQuestTank_SpawnLine(most, "", "", line, sizeof(line));
	LogMessage("Team contract tank line \"%s\": tank %d said %d, health %d of %d", line, tank, most, health, most);
}
