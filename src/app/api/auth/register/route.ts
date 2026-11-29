import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword, setSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const phone = String(body?.phone || "").trim();

    if (!name || !email || !password) {
      return NextResponse.json({ success: false, error: "Name, email, and password are required." }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ success: false, error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ success: false, error: "An account already exists with this email. Please sign in." }, { status: 409 });
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: hashPassword(password),
        phone: phone || null,
        address: body?.address ? String(body.address).trim() : null,
        city: body?.city ? String(body.city).trim() : null,
        state: body?.state ? String(body.state).trim() : null,
        pincode: body?.pincode ? String(body.pincode).trim() : null,
        role: "CUSTOMER",
      },
    });

    await setSession({
      userId: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: "CUSTOMER",
    });

    return NextResponse.json({
      success: true,
      user: {
        userId: newUser.id,
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        role: newUser.role,
      },
    });
  } catch (err: any) {
    console.error("[API /auth/register] Error:", err);
    return NextResponse.json({ success: false, error: "Could not create account. Please try again." }, { status: 500 });
  }
}
