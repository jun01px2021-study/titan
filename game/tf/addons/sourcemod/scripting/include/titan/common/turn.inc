// Turning a view: the shortest way from one angle to another (titantf/titan#1960).
#if defined _titan_common_turn_included
 #endinput
#endif
#define _titan_common_turn_included

/** `angles` turned towards `want`, at most `most` degrees each way. */
stock void Titan_TurnTo(float angles[3], const float want[3], float most)
{
	for (int k = 0; k < 2; k++)
	{
		float left = Titan_AngleDiff(want[k], angles[k]);
		left = left > most ? most : (left < -most ? -most : left);
		angles[k] = Titan_AngleDiff(angles[k] + left, 0.0);
	}
	angles[0] = angles[0] > 89.0 ? 89.0 : (angles[0] < -89.0 ? -89.0 : angles[0]);
	angles[2] = 0.0;
}

/** `a` minus `b` in degrees, -180 to 180. */
stock float Titan_AngleDiff(float a, float b)
{
	float diff = a - b;
	while (diff > 180.0)
	{
		diff -= 360.0;
	}
	while (diff < -180.0)
	{
		diff += 360.0;
	}
	return diff;
}
