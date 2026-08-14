'use client';

import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap, Marker, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { IoLocateOutline, IoLocationOutline, IoSearchOutline } from 'react-icons/io5';

const ALGIERS = { latitude: 36.7538, longitude: 3.0588 };
type PlaceSuggestion = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  address?: { city?: string; town?: string; village?: string; state?: string };
};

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
  const committedSearch = useRef('');
  const [latitude, setLatitude] = useState(defaultLatitude ?? ALGIERS.latitude);
  const [longitude, setLongitude] = useState(
    defaultLongitude ?? ALGIERS.longitude,
  );
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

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

  useEffect(() => {
    const query = search.trim();
    if (query === committedSearch.current) return;
    if (query.length < 2) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=dz&addressdetails=1&dedupe=1&limit=6&q=${encodeURIComponent(query)}`,
          {
            headers: { 'Accept-Language': ar ? 'ar' : 'en' },
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error('Place search failed.');
        const results = (await response.json()) as PlaceSuggestion[];
        setSuggestions(results);
        setSuggestionsOpen(true);
        setActiveSuggestion(results.length ? 0 : -1);
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) {
          setSuggestions([]);
          setSuggestionsOpen(true);
          setActiveSuggestion(-1);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [ar, search]);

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

  function selectPlace(result: PlaceSuggestion) {
    const next = { latitude: Number(result.lat), longitude: Number(result.lon) };
    setLatitude(next.latitude);
    setLongitude(next.longitude);
    committedSearch.current = result.display_name;
    setSearch(result.display_name);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
    marker.current?.setLngLat([next.longitude, next.latitude]);
    map.current?.flyTo({ center: [next.longitude, next.latitude], zoom: 15 });
  }

  function findPlace() {
    const result = suggestions[Math.max(0, activeSuggestion)];
    if (result) selectPlace(result);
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
        <div className="map-autocomplete">
          <IoSearchOutline aria-hidden="true" className="map-search-icon" />
          <input
          aria-autocomplete="list"
          aria-controls="map-suggestions"
          aria-expanded={suggestionsOpen}
          aria-label={ar ? 'البحث عن مكان' : 'Search for a place'}
          autoComplete="off"
          onChange={(event) => { committedSearch.current = ''; setSearch(event.target.value); setSuggestionsOpen(true); }}
          onFocus={() => suggestions.length > 0 && setSuggestionsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSuggestionsOpen(true);
              setActiveSuggestion((value) => Math.min(suggestions.length - 1, value + 1));
              return;
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveSuggestion((value) => Math.max(0, value - 1));
              return;
            }
            if (event.key === 'Escape') {
              setSuggestionsOpen(false);
              return;
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              findPlace();
            }
          }}
          placeholder={ar ? 'اسم المكان أو العنوان…' : 'Place or address…'}
          role="combobox"
          value={search}
        />
          {searching && <span aria-label={ar ? 'جارٍ البحث' : 'Searching'} className="map-search-spinner spinner" />}
          {suggestionsOpen && search.trim().length >= 2 && (
            <div className="map-suggestions" id="map-suggestions" role="listbox">
              {suggestions.length ? suggestions.map((result, index) => {
                const locality = result.address?.city ?? result.address?.town ?? result.address?.village ?? result.address?.state;
                return <button aria-selected={activeSuggestion === index} className={activeSuggestion === index ? 'active' : ''} key={result.place_id} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveSuggestion(index)} onClick={() => selectPlace(result)} role="option" type="button"><IoLocationOutline aria-hidden="true" /><span><strong>{locality ?? result.display_name.split(',')[0]}</strong><small>{result.display_name}</small></span></button>;
              }) : !searching && <div className="map-suggestions-empty">{ar ? 'لا توجد أماكن مطابقة في الجزائر.' : 'No matching places found in Algeria.'}</div>}
            </div>
          )}
        </div>
        <button
          className="secondary-action"
          disabled={!suggestions.length}
          onClick={findPlace}
          type="button"
        >
          <IoSearchOutline /> {ar ? 'اختيار' : 'Select'}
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
