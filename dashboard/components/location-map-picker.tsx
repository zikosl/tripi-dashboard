'use client';

import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap, Marker, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { IoLocateOutline, IoSearchOutline } from 'react-icons/io5';

const ALGIERS = { latitude: 36.7538, longitude: 3.0588 };

export function LocationMapPicker({
  ar,
  latitudeName,
  longitudeName,
  defaultLatitude,
  defaultLongitude,
}: {
  ar: boolean;
  latitudeName: string;
  longitudeName: string;
  defaultLatitude?: number;
  defaultLongitude?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const [latitude, setLatitude] = useState(defaultLatitude ?? ALGIERS.latitude);
  const [longitude, setLongitude] = useState(
    defaultLongitude ?? ALGIERS.longitude,
  );
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!container.current || map.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      center: [longitude, latitude],
      zoom: defaultLatitude ? 14 : 6,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
    });
    const pin = new maplibregl.Marker({ color: '#146ef5', draggable: true })
      .setLngLat([longitude, latitude])
      .addTo(instance);
    const update = (lng: number, lat: number) => {
      setLongitude(Number(lng.toFixed(7)));
      setLatitude(Number(lat.toFixed(7)));
      pin.setLngLat([lng, lat]);
    };
    instance.on('click', (event: MapMouseEvent) =>
      update(event.lngLat.lng, event.lngLat.lat),
    );
    pin.on('dragend', () => {
      const point = pin.getLngLat();
      update(point.lng, point.lat);
    });
    instance.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.current = instance;
    marker.current = pin;
    return () => {
      instance.remove();
      map.current = null;
    };
    // The map owns its internal camera after initialization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locate() {
    navigator.geolocation?.getCurrentPosition((position) => {
      const next = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setLatitude(next.latitude);
      setLongitude(next.longitude);
      marker.current?.setLngLat([next.longitude, next.latitude]);
      map.current?.flyTo({ center: [next.longitude, next.latitude], zoom: 15 });
    });
  }

  async function findPlace() {
    if (!search.trim() || searching) return;
    setSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=dz&limit=1&q=${encodeURIComponent(search)}`,
        { headers: { 'Accept-Language': ar ? 'ar' : 'en' } },
      );
      const [result] = (await response.json()) as Array<{
        lat: string;
        lon: string;
      }>;
      if (!result) return;
      const next = {
        latitude: Number(result.lat),
        longitude: Number(result.lon),
      };
      setLatitude(next.latitude);
      setLongitude(next.longitude);
      marker.current?.setLngLat([next.longitude, next.latitude]);
      map.current?.flyTo({ center: [next.longitude, next.latitude], zoom: 15 });
    } finally {
      setSearching(false);
    }
  }

  return (
    <fieldset className="map-picker">
      <legend>
        {ar ? 'نقطة الالتقاء على الخريطة' : 'Meeting point on map'}
      </legend>
      <p className="muted">
        {ar
          ? 'ابحث عن مكان، ثم اضغط على الخريطة أو اسحب العلامة.'
          : 'Search for a place, then click the map or drag the pin.'}
      </p>
      <div className="map-search">
        <input
          aria-label={ar ? 'البحث عن مكان' : 'Search for a place'}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void findPlace();
            }
          }}
          placeholder={ar ? 'اسم المكان أو العنوان…' : 'Place or address…'}
          value={search}
        />
        <button
          className="secondary-action"
          onClick={() => void findPlace()}
          type="button"
        >
          <IoSearchOutline /> {searching ? '…' : ar ? 'بحث' : 'Search'}
        </button>
        <button className="secondary-action" onClick={locate} type="button">
          <IoLocateOutline /> {ar ? 'موقعي' : 'My location'}
        </button>
      </div>
      <div className="map-canvas" ref={container} />
      <input name={latitudeName} type="hidden" value={latitude} />
      <input name={longitudeName} type="hidden" value={longitude} />
      <div className="coordinate-readout" dir="ltr">
        {latitude.toFixed(5)}, {longitude.toFixed(5)}
      </div>
    </fieldset>
  );
}
