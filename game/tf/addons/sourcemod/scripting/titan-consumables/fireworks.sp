// titan-consumables: the Fireworks Show (titantf/titan#1979), one minute of
// fireworks over the whole map for everyone. titan-seasonal plays it
// (fireworks_item.sp there) and decides whether it can start: the item is refused
// and not spent while another show or the New Year's is on, during the server's
// wait after the last one, without open sky and with too many entities in use.
// Any mode, dead or alive, in and out of a running round. It starts once the
// server has taken the item (Results_WaitsForResult); a show that cannot start
// then gives the item back.

/** titan-seasonal is loaded and has the natives. */
static bool FireworksShow_On()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_CanStartFireworks") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartFireworks") == FeatureStatus_Available;
}

/** Tells the player what is in the way; `after` follows it. */
static void FireworksShow_Refuse(int client, TitanFireworks reason, int wait, const char[] after)
{
	char why[128];
	switch (reason)
	{
		case TitanFireworks_NewYear:
		{
			strcopy(why, sizeof(why), "The New Year fireworks are on or about to start.");
		}
		case TitanFireworks_Running:
		{
			strcopy(why, sizeof(why), "A fireworks show is already on.");
		}
		case TitanFireworks_Wait:
		{
			int minutes = (wait + 59) / 60;
			Format(why, sizeof(why), "This server had a Fireworks Show recently. The next one is ready in %d minute%s.", minutes, minutes == 1 ? "" : "s");
		}
		case TitanFireworks_NoSky:
		{
			strcopy(why, sizeof(why), "This map has no open sky for fireworks.");
		}
		case TitanFireworks_Full:
		{
			strcopy(why, sizeof(why), "This server is too full for fireworks right now. Try again later.");
		}
		default:
		{
			strcopy(why, sizeof(why), "Fireworks are turned off on this server.");
		}
	}
	Titan_PrintPlain(client, "\x07FF4040%s%s", why, after);
}

/** Refusals before the consume: the item is not spent. */
bool FireworksShow_CheckUsable(int client)
{
	int wait;
	TitanFireworks answer = FireworksShow_On() ? TitanSeasonal_CanStartFireworks(wait) : TitanFireworks_Off;
	if (answer != TitanFireworks_Ready)
	{
		FireworksShow_Refuse(client, answer, wait, " The item was not consumed.");
		return false;
	}
	return true;
}

/** Applied consume: the show starts and everyone hears who launched it. False = refund. */
bool FireworksShow_Apply(int client)
{
	int wait;
	TitanFireworks answer = FireworksShow_On() ? TitanSeasonal_StartFireworks(client, wait) : TitanFireworks_Off;
	if (answer != TitanFireworks_Ready)
	{
		FireworksShow_Refuse(client, answer, wait, "");
		return false;
	}
	char name[TITAN_CHAT_NAME_BYTES], color[8];
	TitanChat_StyledName(client, name, sizeof(name));
	Cons_RarityColor("Corrupted", color, sizeof(color));
	Titan_PrintPlainAll("%s launched a \x07%sFireworks Show\x01: one minute of fireworks over the whole map!", name, color);
	LogMessage("Fireworks Show: %L launched it", client);
	return true;
}
