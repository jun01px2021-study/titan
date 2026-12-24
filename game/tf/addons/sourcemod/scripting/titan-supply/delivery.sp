// titan-supply: TitanSupply_DropReady and TitanSupply_CallDrop, the Royal
// Delivery of titan-consumables (titantf/titan#285): an ordinary supply drop at a
// spot the caller chose, with the normal loot, limits and announcement.

/** A supply drop can come now: a running round in a mode that has them, none on the map, and room for one. */
static bool Delivery_Ready()
{
	return Util_IsRoundActive() && !Util_IsFarmMode() && !Util_IsDodgeball() && SupplyDrop_Current() == -1
		&& Titan_CanSpawnEntity();
}

public any Native_DropReady(Handle plugin, int numParams)
{
	return Delivery_Ready();
}

public any Native_CallDrop(Handle plugin, int numParams)
{
	float spot[3];
	GetNativeArray(1, spot, sizeof(spot));
	return Delivery_Ready() && SupplyDrop_Launch(spot, "royal delivery");
}
