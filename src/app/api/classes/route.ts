import { connection, NextResponse } from "next/server";
import { listAvailableClassesForActor } from "@/server/access/classes";
import { requireSession } from "@/server/auth/session";
import { errorResponse } from "@/server/http/errors";

export async function GET() {
  await connection();
  try {
    const session = await requireSession();
    const classes = await listAvailableClassesForActor(session);
    return NextResponse.json({ classes });
  } catch (error) {
    return errorResponse(error);
  }
}
