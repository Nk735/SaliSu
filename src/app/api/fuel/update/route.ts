import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FuelType } from "@/lib/pricing/fuel";

const sourceUrl = "https://www.mimit.gov.it/it/energie-prezzi/osservaprezzi";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const prices: Partial<Record<FuelType, number>> = {};
  try {
    const response = await fetch(sourceUrl, { headers: { "user-agent": "SaliSu-PWA/1.0" }, next: { revalidate: 3600 } });
    if (!response.ok) throw new Error(`MIMIT source returned ${response.status}`);
    const html = await response.text();
    const pumpPrice = (fuel: "benzina" | "diesel") => {
      const match = html.match(new RegExp(`${fuel}[\\s\\S]{0,500}?([0-9],[0-9]{3})`, "i"));
      if (!match) return null;
      const value = Number(match[1].replace(",", "."));
      return value >= 1 && value <= 3 ? value : null;
    };
    const benzina = pumpPrice("benzina"); const diesel = pumpPrice("diesel");
    if (benzina === null || diesel === null) {
      return NextResponse.json({ error: "Prezzi incompleti; prezzi salvati invariati." }, { status: 502 });
    }
    prices.benzina = benzina;
    prices.diesel = diesel;
  } catch (error) {
    console.error("Impossibile aggiornare i prezzi carburanti:", error);
    return NextResponse.json({ error: "Fonte carburanti non disponibile; prezzi salvati invariati." }, { status: 502 });
  }

  const updatedAt = new Date().toISOString();
  const rows = Object.entries(prices).map(([fuel_type, price]) => ({
    fuel_type: fuel_type as FuelType,
    price,
    region: "Non regionale",
    updated_at: updatedAt,
  }));
  const supabase = createAdminClient();
  const { error } = await supabase.from("fuel_prices").upsert(rows, { onConflict: "fuel_type" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ source: sourceUrl, prices, updated_at: updatedAt });
}
