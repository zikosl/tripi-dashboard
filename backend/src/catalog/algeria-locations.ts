import { gunzipSync } from 'node:zlib';
import { citiesDatasetBase64 } from './cities-data.js';

export type AlgeriaWilaya = {
  code: string;
  nameEn: string;
  nameAr: string;
  cities: { code: string; nameEn: string; nameAr: string }[];
};

type CitiesDataset = {
  total_wilayas: number;
  total_communes: number;
  wilayas: {
    wilaya_id: number;
    wilaya_name_latin: string;
    wilaya_name_arabic: string;
  }[];
  communes: {
    commune_id: number;
    wilaya_id: number;
    commune_name_latin: string;
    commune_name_arabic: string;
  }[];
};

const dataset = JSON.parse(
  gunzipSync(Buffer.from(citiesDatasetBase64, 'base64')).toString('utf8'),
) as CitiesDataset;

if (
  dataset.wilayas.length !== dataset.total_wilayas ||
  dataset.communes.length !== dataset.total_communes
) {
  throw new Error('The bundled Algeria location catalog is incomplete.');
}

// The API is the shared source for the mobile app and dashboard selectors.
export const algeriaWilayas: AlgeriaWilaya[] = dataset.wilayas
  .map((wilaya) => ({
    code: String(wilaya.wilaya_id).padStart(2, '0'),
    nameEn: wilaya.wilaya_name_latin,
    nameAr: wilaya.wilaya_name_arabic,
    cities: dataset.communes
      .filter((commune) => commune.wilaya_id === wilaya.wilaya_id)
      .map((commune) => ({
        code: String(commune.commune_id),
        nameEn: commune.commune_name_latin,
        nameAr: commune.commune_name_arabic,
      }))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn, 'en')),
  }))
  .sort((a, b) => Number(a.code) - Number(b.code));
