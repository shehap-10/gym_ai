import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/csrf";
import { logout } from "@/server/auth/service";
import { AuthError } from "@/server/auth/session";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await logout();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    throw error;
  }
}
