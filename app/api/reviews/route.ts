import { AdminError, adminFailure, requireUser, serviceAdmin } from "@/lib/admin";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const productId = url.searchParams.get("productId")?.trim();
    if (!productId) throw new AdminError("productId is required.");
    const admin = serviceAdmin();
    const { data, error } = await admin.database
      .from("product_reviews")
      .select("id,user_id,rating,body,created_at")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new AdminError("Unable to load reviews.", 502);
    const rows = (data ?? []) as { id: string; user_id: string; rating: number; body: string; created_at: string }[];
    const names = new Map<string, { author: string; avatar: string | null }>();
    const ids = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];
    if (ids.length) {
      try {
        const profiles = await admin.database.from("profiles").select("id,full_name,name,avatar_url").in("id", ids);
        if (!profiles.error) {
          for (const profile of (profiles.data ?? []) as { id: string; full_name?: string; name?: string; avatar_url?: string }[]) {
            const author = [profile.full_name, profile.name].find((value) => typeof value === "string" && value.trim());
            if (typeof author === "string") {
              names.set(profile.id, { author: author.trim(), avatar: profile.avatar_url || null });
            }
          }
        }
      } catch {
        // Names are optional. Reviews still render when profiles are unavailable.
      }
    }
    return Response.json({
      reviews: rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        body: row.body,
        created_at: row.created_at,
        author: names.get(row.user_id)?.author ?? null,
        avatar: names.get(row.user_id)?.avatar ?? null,
      })),
    });
  } catch (error) {
    return adminFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, admin } = await requireUser(request);
    const body = (await request.json()) as {
      productId?: string;
      orderId?: string;
      rating?: number;
      body?: string;
    };
    const productId = typeof body.productId === "string" ? body.productId.trim() : "";
    if (!productId) throw new AdminError("productId is required.");
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AdminError("Rating must be an integer from 1 to 5.");
    }
    const text = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
    const orderId =
      typeof body.orderId === "string" &&
      /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(body.orderId)
        ? body.orderId
        : null;

    if (orderId) {
      const { data: order } = await admin.database
        .from("orders")
        .select("id,user_id,payment_status")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!order || (order as { payment_status: string }).payment_status !== "paid") {
        throw new AdminError("Order is not eligible for a review.");
      }
    }

    const { data: existing } = await admin.database
      .from("product_reviews")
      .select("id")
      .eq("user_id", user.id)
      .eq("product_id", productId)
      .maybeSingle();

    if (existing) {
      const { data, error } = await admin.database
        .from("product_reviews")
        .update({ rating, body: text, order_id: orderId })
        .eq("id", (existing as { id: string }).id)
        .select("id,product_id,rating,body,created_at")
        .single();
      if (error || !data) throw new AdminError("Unable to update review.", 502);
      return Response.json({ review: data });
    }

    const { data, error } = await admin.database
      .from("product_reviews")
      .insert([
        {
          product_id: productId,
          user_id: user.id,
          order_id: orderId,
          rating,
          body: text,
        },
      ])
      .select("id,product_id,rating,body,created_at")
      .single();
    if (error || !data) throw new AdminError("Unable to save review.", 502);
    return Response.json({ review: data }, { status: 201 });
  } catch (error) {
    return adminFailure(error);
  }
}
