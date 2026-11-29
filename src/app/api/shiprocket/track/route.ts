import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { trackShiprocketAwb, bookOrderOnShiprocket } from "@/lib/shiprocket";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orderNumber = req.nextUrl.searchParams.get("orderNumber")?.trim();
    if (!orderNumber) {
      return NextResponse.json({ error: "orderNumber is required" }, { status: 400 });
    }

    const order = await prisma.order.findUnique({ where: { orderNumber } });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Ownership check: only the order's customer or ADMIN can view tracking
    const isOwner =
      session.role === "ADMIN" ||
      order.userId === session.userId ||
      (order.customerEmail && order.customerEmail.toLowerCase() === session.email.toLowerCase());
    if (!isOwner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!order.shiprocketAwb) {
      return NextResponse.json({
        booked: false,
        orderNumber: order.orderNumber,
        orderStatus: order.orderStatus,
        labelUrl: order.shiprocketLabelUrl || null,
        tracking: null,
      });
    }

    const tracking = await trackShiprocketAwb(order.shiprocketAwb);
    return NextResponse.json({
      booked: true,
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      awb: order.shiprocketAwb,
      courier: order.shiprocketCourier,
      labelUrl: order.shiprocketLabelUrl || null,
      trackingUrl: order.shiprocketTrackingUrl || `https://shiprocket.co/tracking/${order.shiprocketAwb}`,
      tracking,
    });
  } catch (err: any) {
    console.error("[API /shiprocket/track] Error:", err);
    return NextResponse.json({ error: err?.message || "Tracking lookup failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const orderNumber = String(body?.orderNumber || "").trim();
    if (!orderNumber) {
      return NextResponse.json({ error: "orderNumber is required" }, { status: 400 });
    }

    const order = await prisma.order.findUnique({ where: { orderNumber } });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const isOwner =
      session.role === "ADMIN" ||
      order.userId === session.userId ||
      (order.customerEmail && order.customerEmail.toLowerCase() === session.email.toLowerCase());
    if (!isOwner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await bookOrderOnShiprocket(orderNumber);
    return NextResponse.json(result, { status: result.success ? 200 : 500 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Booking failed" }, { status: 500 });
  }
}
