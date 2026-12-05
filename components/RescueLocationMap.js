'use client';

import { useMemo } from 'react';
import { divIcon } from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

// Custom marker icon
const createCustomIcon = () => {
  return divIcon({
    className: 'custom-marker',
    html: `<div class="w-10 h-10 bg-[#164020] rounded-full border-4 border-white shadow-lg flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
           </div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -40],
  });
};

export default function RescueLocationMap({ locations }) {
  const customIcon = useMemo(createCustomIcon, []);
  const center = locations[0].coordinates;

  return (
    <MapContainer
      center={center}
      zoom={9}
      scrollWheelZoom={false}
      className="w-full h-full rounded-3xl z-0"
      style={{ height: '100%' }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {locations.map((location, index) => (
        <Marker
          key={location.id || index}
          position={location.coordinates}
          icon={customIcon}
        >
          <Popup>
            <div className="p-2">
              <h3 className="font-bold text-[#401E01] mb-1">{location.name}</h3>
              <p className="text-sm text-[#401E01]/70 mb-2">{location.address}</p>
              <p className="text-sm font-medium text-[#164020]">
                {location.isBase ? 'LAHIT base' : `${location.animalsHelped}+ animals helped`}
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
