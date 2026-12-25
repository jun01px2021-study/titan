// Added to pets_tf2/walk-look.sp on the test server only (pets-walk.sh).
/** Where a walking pet's NPC is and how it is turned, without what players see on top; false: it has no such look now. */
public bool Test_Bare(int client, float pos[3], float ang[3])
{
	int pet = PetEntity(client); // g_Look keeps the last walking pet's place when a flying one comes after it
	if (!g_Look[client].on || pet <= 0 || g_LookOf[pet] != client || !Npc_Owns(pet))
		return false;
	pos = g_Look[client].own;
	ang = g_Look[client].ownAng;
	return true;
}
