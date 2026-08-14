import { createRequire } from 'node:module';
import type geoAlgeriaTypes from 'geoalgeria';

const require = createRequire(import.meta.url);
const geoAlgeria = require('geoalgeria') as typeof geoAlgeriaTypes;

export type AlgeriaWilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: Array<{ code: string; nameEn: string; nameAr: string }>;
};

// geoalgeria is bundled with the API so mobile and dashboard use the same
// authoritative 69-wilaya / 1,541-commune catalog without network dependency.
export const algeriaWilayas: AlgeriaWilaya[] = geoAlgeria.wilayas
  .map((wilaya) => ({
    code: String(wilaya.code).padStart(2, '0'),
    nameEn: wilaya.name_fr,
    nameAr: wilaya.name_ar,
    cities: geoAlgeria.communes
      .filter((commune) => commune.wilaya_code === wilaya.code)
      .map((commune) => ({
        code: String(commune.code_commune ?? `${wilaya.code}-${commune.name_fr}`),
        nameEn: commune.name_fr,
        nameAr: commune.name_ar,
      }))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn, 'fr')),
  }))
  .sort((a, b) => Number(a.code) - Number(b.code));
