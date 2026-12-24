import { connection, NextResponse } from "next/server";
import { getClassForActor } from "@/server/access/classes";
import { requireSession } from "@/server/auth/session";
import { errorResponse } from "@/server/http/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ classId: string }> },
) {
  await connection();
  try {
    const session = await requireSession();
    const { classId } = await context.params;
    const gymClass = await getClassForActor(session, classId);
    return NextResponse.json({ class: gymClass });
  } catch (error) {
    return errorResponse(error);
  }
}
