import {formatTripRoute} from "@/lib/trips/route";
import type {Trip} from "@/types/models";

export function ChatPinnedTrip({trip}:{trip:Pick<Trip,"origin_zone"|"destination"|"direction"|"departure_at"|"price_per_passenger">|null}){if(!trip)return null;return <div className="border-b border-line bg-card p-3"><div className="rounded-xl border border-line bg-subtle p-3"><p className="text-xs font-bold">{formatTripRoute(trip)}</p><p className="mt-1 text-[10px] text-muted">{new Date(trip.departure_at).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"})} · {Number(trip.price_per_passenger).toLocaleString("it-IT",{style:"currency",currency:"EUR"})}</p></div></div>}
