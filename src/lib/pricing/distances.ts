import { getMunicipalityCoordinates } from "@/lib/pugliaMunicipalities";

export type BariLocation = "Poggiofranco" | "Carrassi" | "Japigia" | "San Paolo" | "Modugno" | "Bitonto" | "Triggiano" | "Molfetta" | "Noicattaro";

export const DISTANCES: Record<BariLocation, Record<"Bari Centro" | "Lungomare", number>> = {
  Poggiofranco:{ "Bari Centro":4, Lungomare:5 },
  Carrassi:{ "Bari Centro":5, Lungomare:6 },
  Japigia:{ "Bari Centro":6, Lungomare:4 },
  "San Paolo":{ "Bari Centro":8, Lungomare:10 },
  Modugno:{ "Bari Centro":9, Lungomare:11 },
  Bitonto:{ "Bari Centro":20, Lungomare:22 },
  Triggiano:{ "Bari Centro":10, Lungomare:12 },
  Molfetta:{ "Bari Centro":31, Lungomare:33 },
  Noicattaro:{ "Bari Centro":16, Lungomare:18 },
};

const DESTINATION_COORDINATES: Record<"Bari Centro" | "Lungomare", {lat:number;lon:number}> = {
  "Bari Centro": {lat:41.1171, lon:16.8719},
  Lungomare: {lat:41.1288, lon:16.8628},
};

function haversineKm(lat1:number, lon1:number, lat2:number, lon2:number) {
  const toRadians=(value:number)=>value*Math.PI/180;
  const dLat=toRadians(lat2-lat1);
  const dLon=toRadians(lon2-lon1);
  const a=Math.sin(dLat/2)**2
    +Math.cos(toRadians(lat1))*Math.cos(toRadians(lat2))*Math.sin(dLon/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

export async function getMunicipalityDistance(
  municipality:string,
  destination:"Bari Centro"|"Lungomare",
): Promise<number | null> {
  const staticDistance=DISTANCES[municipality as BariLocation]?.[destination];
  if (staticDistance !== undefined) return staticDistance;

  const origin = getMunicipalityCoordinates(municipality);
  if (!origin) return null;
  const destinationPoint = DESTINATION_COORDINATES[destination];
  const straightDistance = haversineKm(
    origin.lat,
    origin.lon,
    destinationPoint.lat,
    destinationPoint.lon,
  );
  return Math.max(1, Math.round(straightDistance * 1.25));
}
