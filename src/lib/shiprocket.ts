import prisma from "@/lib/prisma";

const SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";
const SHIPROCKET_EMAIL = process.env.SHIPROCKET_EMAIL || "kamathamlokesh1234@gmail.com";
const SHIPROCKET_PASSWORD = process.env.SHIPROCKET_PASSWORD || "Uk!YZy6KKQ5r4r4bPo$HWuVSB7B#egMA";
const DEFAULT_PICKUP_LOCATION = process.env.SHIPROCKET_PICKUP_LOCATION || "dapperss";
const DEFAULT_PICKUP_PINCODE = process.env.SHIPROCKET_PICKUP_PINCODE || "600002";

let cachedToken: { token: string; expiresAt: number } | null = null;
let authFailUntil = 0;

/**
 * Formats watch names into the exact Shiprocket label shortcuts:
 * - Rolex -> "erlx" (or "erlx og" if OG Rolex Box was added)
 * - Fossil -> "fossil"
 * - Diesel -> "deisel"
 * - All others -> clean product name with "Model 1", "Model 2", "#1" etc. stripped
 */
export function formatShiprocketItemName(
  brand: string,
  productName: string,
  includeOgRolexBox = false
): string {
  const b = String(brand || "").trim();
  const n = String(productName || "").trim();
  const combined = `${b} ${n}`.toLowerCase();

  if (combined.includes("rolex")) {
    return includeOgRolexBox ? "erlx og" : "erlx";
  }
  if (combined.includes("fossil")) {
    return "fossil";
  }
  if (combined.includes("diesel") || combined.includes("deisel")) {
    return "deisel";
  }

  // Strip "Model 1", "Model 02", "#3", trailing standalone numbers
  const cleaned = n
    .replace(/\bmodel\s*#?\s*\d+\b/gi, "")
    .replace(/#\s*\d+\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[-–—:]\s*$/, "")
    .trim();

  return cleaned || b || "Watch";
}

/**
 * Picks the lowest-rate courier following the exact priority tiers:
 * 1) Blue Dart Surface / Delhivery Surface
 * 2) Blue Dart Air / Delhivery Air
 * 3) India Post
 * Fallback: lowest-rate available courier
 */
export function selectPriorityCourier(couriers: any[]): any | null {
  if (!Array.isArray(couriers) || couriers.length === 0) return null;

  const byRate = (list: any[]) =>
    [...list].sort((a, b) => Number(a.rate ?? a.freight_charge ?? 99999) - Number(b.rate ?? b.freight_charge ?? 99999));

  const nameOf = (c: any) => String(c?.courier_name || "").toLowerCase();
  const isSurface = (c: any) => Number(c?.is_surface) === 1 || nameOf(c).includes("surface") || !nameOf(c).includes("air");
  const isAir = (c: any) => Number(c?.is_surface) === 0 || nameOf(c).includes("air");
  const isBluedartOrDelhivery = (c: any) => {
    const nm = nameOf(c);
    return nm.includes("blue dart") || nm.includes("bluedart") || nm.includes("delhivery");
  };
  const isIndiaPost = (c: any) => {
    const nm = nameOf(c);
    return nm.includes("india post") || nm.includes("indiapost");
  };

  // Tier 1: Blue Dart & Delhivery Surface
  const tier1 = couriers.filter((c) => isBluedartOrDelhivery(c) && isSurface(c));
  if (tier1.length > 0) return byRate(tier1)[0];

  // Tier 2: Blue Dart & Delhivery Air
  const tier2 = couriers.filter((c) => isBluedartOrDelhivery(c) && isAir(c));
  if (tier2.length > 0) return byRate(tier2)[0];

  // Tier 3: India Post
  const tier3 = couriers.filter((c) => isIndiaPost(c));
  if (tier3.length > 0) return byRate(tier3)[0];

  // Fallback: lowest rate serviceable courier
  return byRate(couriers)[0];
}

export async function getShiprocketToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.token;
  }
  if (Date.now() < authFailUntil) {
    throw new Error("Shiprocket auth temporarily cooling down after previous failure.");
  }
  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: SHIPROCKET_EMAIL, password: SHIPROCKET_PASSWORD }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    authFailUntil = Date.now() + 60_000;
    throw new Error(data?.message || `Shiprocket auth failed (${res.status})`);
  }
  // Cache for 9 days (Shiprocket tokens are valid 10 days)
  cachedToken = { token: data.token, expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000 };
  return data.token;
}

async function srFetch(path: string, init: RequestInit = {}) {
  const token = await getShiprocketToken();
  const res = await fetch(`${SHIPROCKET_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function clean10DigitPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "9363903915";
}

export async function bookOrderOnShiprocket(orderNumber: string): Promise<{
  success: boolean;
  awb?: string;
  labelUrl?: string;
  courier?: string;
  error?: string;
}> {
  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    if (!order) return { success: false, error: "Order not found in database." };

    // Idempotent guard: never double-book if AWB & label already exist
    if (order.shiprocketAwb && order.shiprocketLabelUrl) {
      return {
        success: true,
        awb: order.shiprocketAwb,
        labelUrl: order.shiprocketLabelUrl,
        courier: order.shiprocketCourier || undefined,
      };
    }

    const isCod = order.paymentMethod === "cod" || order.paymentMethod === "cod_advance";
    const srPaymentMethod = isCod ? "COD" : "Prepaid";
    const includeOgBox = /og\s*rolex\s*box/i.test(order.notes || "");

    // Resolve primary pickup location (fallback to configured dapperss / 600002)
    let pickupLocation = DEFAULT_PICKUP_LOCATION;
    let pickupPincode = DEFAULT_PICKUP_PINCODE;
    try {
      const pRes = await srFetch("/settings/company/pickup");
      const addrs = pRes.data?.data?.shipping_address || [];
      const primary = addrs.find((a: any) => a.pickup_location === DEFAULT_PICKUP_LOCATION) || addrs.find((a: any) => a.status === 2) || addrs[0];
      if (primary?.pickup_location) pickupLocation = primary.pickup_location;
      if (primary?.pin_code) pickupPincode = String(primary.pin_code);
    } catch {}

    const rawItems = order.items && order.items.length > 0
      ? order.items
      : [{ productName: "Watch", brand: "DappersFit", quantity: 1, price: order.totalAmount }];

    const totalQty = rawItems.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0);
    const weightKg = Number((0.5 * totalQty).toFixed(2));

    const orderItemsPayload = rawItems.map((it, idx) => {
      const shortName = formatShiprocketItemName(it.brand, it.productName, includeOgBox);
      return {
        name: shortName,
        sku: `${shortName.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 12) || "WATCH"}-${idx + 1}`,
        units: Math.max(1, Number(it.quantity) || 1),
        selling_price: Math.max(1, Math.round(Number(it.price) || order.totalAmount)),
        discount: 0,
        tax: 0,
      };
    });

    const itemsSum = orderItemsPayload.reduce((s, it) => s + it.selling_price * it.units, 0);
    const subTotal = Math.max(1, Math.round(order.totalAmount || itemsSum));
    const destPin = String(order.pincode || "").replace(/\D/g, "").slice(0, 6) || "500001";
    const nameParts = String(order.customerName || "Customer").trim().split(/\s+/);
    const firstName = nameParts[0] || "Customer";
    const lastName = nameParts.slice(1).join(" ") || ".";

    const now = new Date();
    const orderDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    // Step A: Create Ad-hoc Order
    const createRes = await srFetch("/orders/create/adhoc", {
      method: "POST",
      body: JSON.stringify({
        order_id: order.orderNumber,
        order_date: orderDate,
        pickup_location: pickupLocation,
        billing_customer_name: firstName,
        billing_last_name: lastName,
        billing_address: order.shippingAddress || "Address Provided",
        billing_city: order.city || "Hyderabad",
        billing_pincode: destPin,
        billing_state: order.state || "Telangana",
        billing_country: "India",
        billing_email: order.customerEmail || "dappersfit@gmail.com",
        billing_phone: clean10DigitPhone(order.customerPhone),
        shipping_is_billing: true,
        order_items: orderItemsPayload,
        payment_method: srPaymentMethod,
        sub_total: subTotal,
        length: 15,
        breadth: 12,
        height: 8,
        weight: weightKg,
      }),
    });

    const srOrderId = createRes.data?.order_id ? String(createRes.data.order_id) : null;
    const srShipmentId = createRes.data?.shipment_id ? String(createRes.data.shipment_id) : null;
    if (!createRes.ok || !srShipmentId) {
      console.error("[Shiprocket] Order creation failed:", createRes.data);
      return { success: false, error: createRes.data?.message || "Shiprocket order creation failed" };
    }

    // Step B: Serviceability & Priority Courier Selection (BlueDart/Delhivery Surface -> Air -> India Post)
    let chosenCourierId: number | undefined;
    let chosenCourierName: string | undefined;
    try {
      const qs = new URLSearchParams({
        pickup_postcode: pickupPincode,
        delivery_postcode: destPin,
        cod: isCod ? "1" : "0",
        weight: String(weightKg),
      });
      const svcRes = await srFetch(`/courier/serviceability/?${qs.toString()}`);
      const available = svcRes.data?.data?.available_courier_companies || [];
      const best = selectPriorityCourier(available);
      if (best?.courier_company_id) {
        chosenCourierId = Number(best.courier_company_id);
        chosenCourierName = String(best.courier_name || "");
      }
    } catch (svcErr) {
      console.warn("[Shiprocket] Serviceability lookup skipped, falling back to auto-assign:", svcErr);
    }

    // Step C: Assign AWB
    const awbBody: Record<string, any> = { shipment_id: Number(srShipmentId) };
    if (chosenCourierId) awbBody.courier_id = chosenCourierId;
    let awbRes = await srFetch("/courier/assign/awb", {
      method: "POST",
      body: JSON.stringify(awbBody),
    });
    // Retry auto-assign if specific courier rejected
    if ((!awbRes.ok || !awbRes.data?.response?.data?.awb_code) && chosenCourierId) {
      awbRes = await srFetch("/courier/assign/awb", {
        method: "POST",
        body: JSON.stringify({ shipment_id: Number(srShipmentId) }),
      });
    }

    const awbData = awbRes.data?.response?.data || awbRes.data?.data || {};
    const awbCode = awbData?.awb_code ? String(awbData.awb_code) : null;
    const courierName = awbData?.courier_name || chosenCourierName || "Shiprocket Courier";

    // Step D: Generate Label PDF URL
    let labelUrl: string | null = null;
    if (awbCode) {
      try {
        const lblRes = await srFetch("/courier/generate/label", {
          method: "POST",
          body: JSON.stringify({ shipment_id: [Number(srShipmentId)] }),
        });
        labelUrl = lblRes.data?.label_url || null;
      } catch {}

      // Step E: Schedule Pickup (non-blocking)
      try {
        await srFetch("/courier/generate/pickup", {
          method: "POST",
          body: JSON.stringify({ shipment_id: [Number(srShipmentId)] }),
        });
      } catch {}
    }

    const trackingUrl = awbCode ? `https://shiprocket.co/tracking/${awbCode}` : null;

    await prisma.order.update({
      where: { id: order.id },
      data: {
        shiprocketOrderId: srOrderId,
        shiprocketShipmentId: srShipmentId,
        shiprocketAwb: awbCode,
        shiprocketCourier: courierName,
        shiprocketLabelUrl: labelUrl,
        shiprocketTrackingUrl: trackingUrl,
      },
    });

    return {
      success: true,
      awb: awbCode || undefined,
      labelUrl: labelUrl || undefined,
      courier: courierName,
    };
  } catch (err: any) {
    console.error("[Shiprocket] Auto-booking error:", err);
    return { success: false, error: err?.message || "Shiprocket booking failed" };
  }
}

export interface LiveTrackingScan {
  date: string;
  activity: string;
  location: string;
}

export interface LiveTrackingResponse {
  awb: string;
  courierName: string;
  currentStatus: string;
  stepIndex: number; // 0: Confirmed, 1: Packed/Pickup, 2: In Transit, 3: Out for Delivery, 4: Delivered
  etd: string | null;
  trackUrl: string;
  scans: LiveTrackingScan[];
}

function mapStatusToStepIndex(status: string): number {
  const s = String(status || "").toLowerCase();
  if (s.includes("delivered") && !s.includes("undelivered")) return 4;
  if (s.includes("out for delivery")) return 3;
  if (s.includes("transit") || s.includes("shipped") || s.includes("dispatched") || s.includes("picked")) return 2;
  if (s.includes("pickup") || s.includes("manifest") || s.includes("ready") || s.includes("booked")) return 1;
  return 0;
}

export async function trackShiprocketAwb(awb: string): Promise<LiveTrackingResponse | null> {
  try {
    const cleanAwb = String(awb || "").trim();
    if (!cleanAwb) return null;
    const res = await srFetch(`/courier/track/awb/${encodeURIComponent(cleanAwb)}`);
    const td = res.data?.tracking_data;
    if (!td) return null;

    const shipmentTrack = Array.isArray(td.shipment_track) ? td.shipment_track[0] : null;
    const currentStatus =
      shipmentTrack?.current_status ||
      td.shipment_status_name ||
      (td.track_status === 1 ? "In Transit" : "Shipment Booked • Awaiting Pickup");
    const courierName = shipmentTrack?.courier_name || "Shiprocket Express";
    const etd = td.etd || shipmentTrack?.edd || null;
    const activities = Array.isArray(td.shipment_track_activities) ? td.shipment_track_activities : [];

    const scans: LiveTrackingScan[] = activities.map((a: any) => ({
      date: String(a.date || ""),
      activity: String(a.activity || a["sr-status-label"] || "Status update"),
      location: String(a.location || ""),
    }));

    return {
      awb: cleanAwb,
      courierName,
      currentStatus,
      stepIndex: mapStatusToStepIndex(currentStatus),
      etd,
      trackUrl: td.track_url || `https://shiprocket.co/tracking/${cleanAwb}`,
      scans,
    };
  } catch (err) {
    console.error("[Shiprocket] Live tracking error:", err);
    return null;
  }
}
