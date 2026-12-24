// Where the bursts of titan-seasonal's fireworks go (newyear_skybox_pure.sp,
// titantf/titan#1768): inside the 3D skybox, around the players, and as big
// balls over them. Part of test-titan-seasonal.sp; run by Fireworks_RunTests in
// seasonal-fireworks.sp.

void FireworksSky_RunTests()
{
	Tests_Run("Fireworks in the 3D skybox", Test_FireworksRoom);
	Tests_Run("Fireworks in a small skybox", Test_FireworksRoomReach);
	Tests_Run("Fireworks around the players", Test_FireworksNear);
	Tests_Run("Fireworks as big balls", Test_FireworksBall);
}

/** A spot put in the room along a player's view is seen in that very direction, whatever the scale and their place. */
void Test_FireworksRoom()
{
	static const float scales[] = { 3.0, 8.0, 16.0, 32.0, 50000.0 };
	float cam[3] = { -2818.0, 6413.0, -1375.0 };
	for (int s = 0; s < sizeof(scales); s++)
	{
		for (int n = 0; n < 12; n++)
		{
			float eye[3], angles[3], dir[3], from[3], spot[3], seen[3];
			eye[0] = -6000.0 + float(n) * 1100.0;
			eye[1] = 4000.0 - float(n) * 700.0;
			eye[2] = 300.0;
			angles[0] = -40.0 + float(n) * 2.0;
			angles[1] = float(n) * 30.0;
			GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
			NY_RoomEye(cam, scales[s], eye, from);
			for (int axis = 0; axis < 3; axis++)
			{
				spot[axis] = from[axis] + dir[axis] * 500.0;
			}
			NY_RoomSight(cam, scales[s], eye, spot, seen);
			AssertTrue("seen where they look", GetVectorDistance(seen, dir) < 0.01);
		}
	}
	float still[3], out[3];
	NY_RoomEye(cam, 16.0, still, out);
	AssertTrue("the map's middle is the camera", GetVectorDistance(cam, out) < 0.01);
	int sky = 0;
	for (int n = 0; n < 40; n++)
	{
		sky += NY_IsSkyShell(n) ? 1 : 0;
	}
	AssertEq("three of four shells in the sky", sky, 30);
}

void Test_FireworksRoomReach()
{
	AssertTrue("a big room", NY_SkyReach(5000.0, 1.0) == NY_SKY_FAR);
	AssertTrue("nearer ones too", NY_SkyReach(5000.0, 0.0) == NY_SKY_NEAR);
	AssertTrue("off the wall", NY_SkyReach(500.0, 1.0) == 500.0 - NY_SKY_WALL);
	AssertTrue("none in a tiny room", NY_SkyReach(200.0, 1.0) == 0.0);
	AssertTrue("nor behind the wall", NY_SkyReach(50.0, 0.0) == 0.0);
}

/** On every side, 250 to 700 units off, never on the crosshair. */
void Test_FireworksNear()
{
	int inView = 0;
	int behind = 0;
	for (int n = 0; n < 220; n++)
	{
		float up, aside, away;
		NY_NearAim(n, up, aside, away);
		AssertTrue("eye level and a little over it", up >= 4.0 && up <= 25.0);
		AssertTrue("the crosshair stays free", FloatAbs(aside) >= 20.0);
		AssertTrue("near or far", away >= 0.0 && away <= 1.0);
		inView += FloatAbs(aside) <= 50.0 ? 1 : 0;
		behind += FloatAbs(aside) >= 100.0 ? 1 : 0;
	}
	AssertTrue("half of them in view", inView >= 110);
	AssertTrue("some behind", behind >= 40);
}

/** 600 to 1,200 units up, hundreds of units wide. */
void Test_FireworksBall()
{
	for (int n = 0; n < 60; n++)
	{
		float up, aside, height;
		NY_BallAim(n, up, aside, height);
		AssertTrue("high up", height >= NY_BALL_LOW && height <= NY_BALL_HIGH);
		AssertTrue("in the sky in front", up >= 35.0 && up <= 70.0 && FloatAbs(aside) <= 60.0);
		AssertTrue("near enough to be big", height / Sine(DegToRad(up)) <= 2100.0);
	}
	float middle[3] = { 100.0, -200.0, 900.0 };
	float wide = 0.0;
	float first[3];
	NY_BallPoint(0, middle, NY_BALL_RADIUS, 0.0, first);
	for (int i = 0; i < NY_BALL_POINTS; i++)
	{
		float point[3];
		NY_BallPoint(i, middle, NY_BALL_RADIUS, 0.0, point);
		float off = GetVectorDistance(middle, point);
		AssertTrue("on the ball", off > NY_BALL_RADIUS * 0.95 && off < NY_BALL_RADIUS * 1.05);
		off = GetVectorDistance(first, point);
		wide = off > wide ? off : wide;
	}
	AssertTrue("hundreds of units wide", wide >= 350.0);
}
