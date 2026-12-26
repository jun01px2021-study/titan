// titan-server: the rules of mapslots.sp without a server (titantf/titan#2585), tested by tests/test-titan-server-mapslots.sp.

#define MAPSLOTS_VALUE 1024 // the longest value of a map's entity (vbsp's MAX_VALUE)
#define MAPSLOTS_ESC '\x1B' // newer maps separate the parts of an output with ESC, older ones with commas

/**
 * An output that makes the point_clientcommand `name` send a weapon key:
 *   "name,Command,slot3,0,-1" (target, input, parameter, delay, times)
 * becomes one that switches the weapon on the server. The delay and the times stay.
 * False for every other output.
 */
bool MapSlots_Rewrite(const char[] output, const char[] name, char[] updated, int maxlen)
{
	int at = strlen(name);
	if (at == 0 || strncmp(output, name, at, false) != 0)
	{
		return false;
	}
	int sep = output[at];
	if (sep != ',' && sep != MAPSLOTS_ESC)
	{
		return false;
	}
	at++;
	if (strncmp(output[at], "Command", 7, false) != 0 || output[at + 7] != sep)
	{
		return false;
	}
	at += 8;
	if (strncmp(output[at], "slot", 4, false) != 0 || output[at + 4] < '1' || output[at + 4] > '5' || output[at + 5] != sep)
	{
		return false;
	}
	int slot = output[at + 4] - '1';
	// No comma and no quote in the script: both have a meaning in the map's data.
	FormatEx(updated, maxlen, "!activator%cRunScriptCode%cif(self instanceof CTFPlayer)for(local w=self.FirstMoveChild();w;w=w.NextMovePeer())if(w instanceof CBaseCombatWeapon&&w.GetSlot()==%d)self.Weapon_Switch(w)%s",
		sep, sep, slot, output[at + 5]);
	return true;
}
