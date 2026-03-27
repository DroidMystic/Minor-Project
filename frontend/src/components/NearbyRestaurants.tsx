"use client";

import React, { useState, useEffect } from 'react';
import { GeoLocationData } from './LocationInput';
import SlotBookingForm from './SlotBookingForm';

export default function NearbyRestaurants({ location, isPredictive = false, mealTime }: { location: GeoLocationData, isPredictive?: boolean, mealTime?: string }) {
  const [restaurants, setRestaurants] = useState<GeoLocationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSeat, setSelectedSeat] = useState<GeoLocationData | null>(null);

  useEffect(() => {
    // Reset state if location completely radically shifts
    setSelectedSeat(null);
    setLoading(true);

    const fetchNearby = async () => {
      try {
        let data;
        
        if (isPredictive || location.type === 'predictive_lunch') {
            // Because Nominatim text-search strictly breaks on synthetically projected future pins, we drop back to a rigorous Overpass point-radius geographic scanner!
            const overpassQuery = `
              [out:json];
              (
                node["amenity"="restaurant"](around:3500, ${location.lat}, ${location.lon});
                node["amenity"="fast_food"](around:3500, ${location.lat}, ${location.lon});
                node["amenity"="cafe"](around:3500, ${location.lat}, ${location.lon});
              );
              out 8;
            `;
            const opRes = await fetch('https://overpass-api.de/api/interpreter', {
              method: 'POST',
              body: overpassQuery
            });
            if (!opRes.ok) throw new Error("Overpass API Geometric Bounding Failure");
            const opData = await opRes.json();
            
            data = opData.elements.filter((el:any) => el.tags?.name).map((el: any) => ({
                display_name: el.tags?.name + ", Predictively Projected Intercept Area",
                lat: el.lat,
                lon: el.lon,
                type: el.tags?.amenity || 'restaurant'
            }));
        } else {
            // Standard Nominatim Query
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=8&q=${encodeURIComponent('food in ' + location.name)}`);
            if (!response.ok) throw new Error("Nominatim API failure.");
            data = await response.json();
        }
        
        // Filter and map out the places Nominatim/Overpass provides
        const validNodes = (data || []).filter((el: any) => el.display_name);
        
        const mapped = validNodes.map((el: any) => ({
          name: el.display_name.split(',')[0],
          fullAddress: el.display_name,
          lat: parseFloat(el.lat),
          lon: parseFloat(el.lon),
          type: el.type || el.class || 'restaurant'
        }));
        setRestaurants(mapped);
      } catch (err) {
        console.error("Failed to query Overpass API:", err);
      } finally {
        setLoading(false);
      }
    };
    
    // Slight debounce out of structural courtesy to the OSM API!
    const t = setTimeout(fetchNearby, 600);
    return () => clearTimeout(t);

  }, [location.lat, location.lon, location.name]);

  if (loading) {
    return (
       <div className="mt-3 ml-7 flex items-center justify-center p-4 bg-slate-900/50 rounded-xl border border-slate-800">
          <div className="w-5 h-5 border-2 border-slate-600 border-t-indigo-500 rounded-full animate-spin"></div>
          <span className="ml-3 text-xs text-slate-400 font-medium">Scanning area via Nexus...</span>
       </div>
    );
  }

  if (restaurants.length === 0) {
     return null; // Return absolutely nothing if no local culinary options are mapped
  }

  return (
    <div className="mt-3 ml-7 animate-in fade-in slide-in-from-top-2">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm">{isPredictive ? '🎯' : '📍'}</span>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
           {isPredictive ? `Future Establishments at Target` : `Top Locations Nearby`}
        </h4>
      </div>
      
      {/* Horizontally scrollable mapping cards */}
      <div className="flex overflow-x-auto gap-3 pb-4 custom-scrollbar snap-x">
        {restaurants.map((r, i) => (
          <div 
            key={i} 
            className={`min-w-[200px] border flex-shrink-0 rounded-xl p-4 snap-start cursor-pointer transition-all ${
               selectedSeat?.name === r.name 
                 ? 'bg-indigo-600/20 border-indigo-500 shadow-xl shadow-indigo-500/10' 
                 : 'bg-slate-800/80 border-slate-700/50 hover:bg-slate-700/80 hover:border-slate-500'
            }`}
            onClick={() => setSelectedSeat(selectedSeat?.name === r.name ? null : r)}
          >
             <h5 className="text-sm font-bold text-white truncate group-hover:text-indigo-400">{r.name}</h5>
             <p className="text-xs text-slate-400 mt-1 capitalize"><span className="opacity-70">Type:</span> {r.type.replace('_', ' ')}</p>
             <div className="mt-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 border border-slate-700 px-2 py-0.5 rounded-md">2km</span>
                <button className={`text-xs font-semibold px-3 py-1 rounded transition-colors ${
                  selectedSeat?.name === r.name ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-indigo-400'
                }`}>
                  {selectedSeat?.name === r.name ? 'Booking' : 'Select'}
                </button>
             </div>
          </div>
        ))}
      </div>

      {/* Conditionally reveal the explicit slot booking node if a card is selected */}
      {selectedSeat && (
         <div className="mt-2 relative">
            <div className="absolute -top-3 left-6 w-4 h-4 bg-indigo-500/20 rotate-45 border-l border-t border-indigo-500/30"></div>
            <SlotBookingForm location={selectedSeat} prefilledTime={mealTime} />
         </div>
      )}
    </div>
  );
}
