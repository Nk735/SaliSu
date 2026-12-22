import comuniJson from "comuni-json/comuni.json";
import { GEONAMES_MUNICIPALITY_COORDINATES } from "@/lib/geonamesMunicipalityCoordinates";

type Municipality = {
  nome: string;
  codice: string;
  regione: { nome: string };
};

const municipalities = (comuniJson as Municipality[]).filter(({ regione }) =>
  ["Puglia", "Molise", "Basilicata"].includes(regione.nome),
);

export const PUGLIA_MUNICIPALITIES = municipalities
  .map(({ nome }) => nome)
  .filter((nome, index, all) => all.indexOf(nome) === index)
  .sort((a, b) => a.localeCompare(b, "it")) as readonly string[];

export function normalizeMunicipality(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

const MUNICIPALITY_CODES_BY_NAME = new Map(
  municipalities.map(({ nome, codice }) => [normalizeMunicipality(nome), codice]),
);

export function getMunicipalityCoordinates(name: string) {
  const code = MUNICIPALITY_CODES_BY_NAME.get(normalizeMunicipality(name));
  const coordinates = code ? GEONAMES_MUNICIPALITY_COORDINATES[code] : undefined;
  if (!coordinates) return null;
  return { lat: coordinates[0], lon: coordinates[1] };
}
