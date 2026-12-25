// titan-consumables: the Mini Monoculus (titantf/titan#935). Until the map ends a
// small Monoculus follows the user.
//
// It is the Monoculus of !pets (number MINIEYE_PET of configs/pets.cfg), lent by
// pets_tf2 (include/titan/pets.inc). So it follows, hides with a cloak or a
// disguise and makes room when the server is full like every pet, and nothing here
// moves it. Pets have no collision and no health: nobody can hit it, sentries do
// not see it and it hurts nobody. The user's own pet waits until the map ends.
//
// Off in MvM, Attack on Teufort, Dodgeball and the special modes (Field_ModeAllows).
// It ends with the map or when the user leaves. A server whose pets_tf2 has no loans
// refuses the item, and so it is not spent.

#define MINIEYE_PET 90 // "Monoculus" in configs/pets.cfg

static bool s_bMiniEye[MAXPLAYERS + 1]; // has one for this map

static bool MiniEye_Ready()
{
	return GetFeatureStatus(FeatureType_Native, "TitanPets_Lend") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanPets_CanLend") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanPets_Lent") == FeatureStatus_Available
		&& TitanPets_CanLend(MINIEYE_PET);
}

/** Refusals before the consume: the Mini Monoculus is not spent. */
bool MiniEye_CheckUsable(int client)
{
	if (s_bMiniEye[client])
	{
		Titan_PrintPlain(client, "\x07FF4040Your Mini Monoculus is with you until the map ends. The item was not consumed.");
		return false;
	}
	if (!MiniEye_Ready())
	{
		Titan_PrintPlain(client, "\x07FF4040A Mini Monoculus cannot come to this server right now. The item was not consumed.");
		LogMessage("Mini Monoculus: refused for %L, pets_tf2 is missing, has no loans or has no pet %d", client, MINIEYE_PET);
		return false;
	}
	return true;
}

/** Applied consume. False = refund. */
bool MiniEye_Apply(int client)
{
	if (s_bMiniEye[client] || !MiniEye_Ready() || !TitanPets_Lend(client, MINIEYE_PET))
	{
		LogMessage("Mini Monoculus: %L did not get one, the item goes back", client);
		return false;
	}
	s_bMiniEye[client] = true;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s has a \x07008EC1Mini Monoculus\x01: it follows them until the map ends!", name);
	LogMessage("Mini Monoculus: one follows %L until the map ends", client);
	return true;
}

/** Also a new class. pets_tf2 brings the pet back at every spawn; after a reload of it the loan is gone. */
void MiniEye_OnSpawn(int client)
{
	if (s_bMiniEye[client] && MiniEye_Ready() && TitanPets_Lent(client) == 0)
	{
		bool lent = TitanPets_Lend(client, MINIEYE_PET);
		LogMessage("Mini Monoculus: the one of %L was gone and is %s", client, lent ? "back" : "not back");
	}
}

/** The user left, or the map ended. pets_tf2 ends the loan by itself. */
void MiniEye_ResetClient(int client)
{
	if (s_bMiniEye[client])
	{
		s_bMiniEye[client] = false;
		LogMessage("Mini Monoculus: over for slot %d, the user left or the map ended", client);
	}
}

void MiniEye_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		MiniEye_ResetClient(client);
	}
}
