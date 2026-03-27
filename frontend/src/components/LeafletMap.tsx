"use client";
import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix generic Leaflet icon URLs in Next.js
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Helper component to auto-pan map when coordinates structural hash changes
function ChangeView({ bounds, boundsHash }: { bounds: L.LatLngBoundsExpression | null, boundsHash: string }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) {
       map.fitBounds(bounds, { padding: [100, 100], maxZoom: 10 });
    }
  }, [boundsHash, map]); // Execute pan ONLY when the hash array dynamically changes!
  return null;
}

export default function LeafletMap({ routePoints, isRouting, onPointDrag }: { routePoints: {lat: number, lon: number, name: string}[], isRouting: boolean, onPointDrag?: (idx: number, lat: number, lon: number) => void }) {
  const defaultCenter: [number, number] = [39.8283, -98.5795]; // Center of USA
  
  const mapCenter = routePoints.length > 0 ? [routePoints[0].lat, routePoints[0].lon] as [number, number] : defaultCenter;
  
  // Format positions for Polyline
  const polylinePositions = routePoints.map(p => [p.lat, p.lon] as [number, number]);
  
  // Calculate bounds to automatically frame the entire route on screen
  let bounds: L.LatLngBoundsExpression | null = null;
  if (routePoints.length > 0) {
      bounds = L.latLngBounds(routePoints.map(p => [p.lat, p.lon] as [number, number]));
  }

  // Stringify the exact coordinate matrix to use as a reliable pure-primitive execution lock
  const boundsHash = JSON.stringify(routePoints.map(p => [p.lat, p.lon]));

  return (
    <div className="w-full h-full relative z-0">
      <MapContainer center={mapCenter} zoom={4} className="w-full h-full bg-slate-900" zoomControl={false}>
        {/* CARTO Positron Light Tiles for a crisp white aesthetic! */}
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        
        {bounds && <ChangeView bounds={bounds} boundsHash={boundsHash} />}
        
        {routePoints.map((point, idx) => (
          <Marker 
             key={idx} 
             position={[point.lat, point.lon]}
             draggable={idx === 0}
             eventHandlers={{
                 dragend: (e) => {
                    const m = e.target;
                    const pos = m.getLatLng();
                    if (onPointDrag) onPointDrag(idx, pos.lat, pos.lng);
                 }
             }}
          >
             <Popup>
               <span className="font-semibold text-slate-800">{point.name}</span>
               {idx === 0 && <p className="text-xs text-indigo-500 mt-1">Drag me to simulate moving!</p>}
             </Popup>
          </Marker>
        ))}

        {isRouting && routePoints.length > 1 && (
           <Polyline positions={polylinePositions} color="#6366f1" weight={4} opacity={0.8} dashArray="10, 10" />
        )}
      </MapContainer>
    </div>
  );
}
