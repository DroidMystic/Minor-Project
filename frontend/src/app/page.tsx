"use client";

import React, { useState, useEffect } from 'react';
import Map from '@/components/Map';
import LocationInput, { GeoLocationData } from '@/components/LocationInput';
import SlotBookingForm from '@/components/SlotBookingForm';
import NearbyRestaurants from '@/components/NearbyRestaurants';
import LiveGPSTracker from '@/components/LiveGPSTracker';

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [source, setSource] = useState<GeoLocationData | null>(null);
  const [destination, setDestination] = useState<GeoLocationData | null>(null);
  const [stops, setStops] = useState<(GeoLocationData | null)[]>([]);
  const [isRouting, setIsRouting] = useState(false);
  const [liveETA, setLiveETA] = useState<{mins: number, dist: number} | null>(null);

  const [mealTime, setMealTime] = useState("");
  const [predictiveMealLocation, setPredictiveMealLocation] = useState<GeoLocationData | null>(null);

  // Classic Haversine distance
  const getDistanceFromLatLonInKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; 
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; 
  };

  const getBearing = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const lon1R = lon1 * Math.PI / 180; const lon2R = lon2 * Math.PI / 180;
    const lat1R = lat1 * Math.PI / 180; const lat2R = lat2 * Math.PI / 180;
    const y = Math.sin(lon2R - lon1R) * Math.cos(lat2R);
    const x = Math.cos(lat1R) * Math.sin(lat2R) - Math.sin(lat1R) * Math.cos(lat2R) * Math.cos(lon2R - lon1R);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  };

  const getDestinationPoint = (lat1: number, lon1: number, bearing: number, distanceKm: number) => {
    const dR = distanceKm / 6371;
    const brng = bearing * Math.PI / 180;
    const lat1R = lat1 * Math.PI / 180; const lon1R = lon1 * Math.PI / 180;
    const lat2 = Math.asin(Math.sin(lat1R) * Math.cos(dR) + Math.cos(lat1R) * Math.sin(dR) * Math.cos(brng));
    const lon2 = lon1R + Math.atan2(Math.sin(brng) * Math.sin(dR) * Math.cos(lat1R), Math.cos(dR) - Math.sin(lat1R) * Math.sin(lat2));
    return [(lat2 * 180 / Math.PI), (lon2 * 180 / Math.PI)];
  };

  useEffect(() => {
    if (isRouting && source && (destination || stops[0])) {
       // Target the final destination or the very first active stop!
       const firstTarget = stops.find(s => s !== null) || destination;
       if (!firstTarget) return;

       const dist = getDistanceFromLatLonInKm(source.lat, source.lon, firstTarget.lat, firstTarget.lon);
       const mins = (dist / 40) * 60; // Assumed 40km/h driving
       setLiveETA({ dist, mins });
    }
  }, [source, isRouting, destination, stops]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleAddStop = () => {
     setStops([...stops, null]);
  };

  const handleLiveGPSUpdate = (lat: number, lon: number) => {
     // Only boldly snap the Origin Pin to Hardware Geolocation if the user hasn't implicitly typed a manual address!
     if (!source || (source as any).type === "gps") {
        setSource({
           name: "Current GPS Location",
           fullAddress: "Hardware Active Geolocation Tracking",
           lat,
           lon,
           type: "gps"
        } as GeoLocationData & { type: string });
     }
  };

  const handleStopChange = (index: number, value: GeoLocationData | null) => {
     const newStops = [...stops];
     newStops[index] = value;
     setStops(newStops);
  };

  const handleRemoveStop = (index: number) => {
     const newStops = [...stops];
     newStops.splice(index, 1);
     setStops(newStops);
  };

  const calculateRoute = () => {
     setIsRouting(true);
  };

  const handlePredictMeal = () => {
     if (!mealTime || !source || !(destination || stops[0])) return;
     const todayStr = new Date().toISOString().split('T')[0];
     const mealDateObj = new Date(`${todayStr}T${mealTime}:00`);
     const now = Date.now();
     
     if (mealDateObj.getTime() <= now) {
        alert("Please set a Valid Future Meal Time! I cannot predict restaurants in the past.");
        return;
     }

     const firstTarget = stops.find(s => s !== null) || destination;
     if (!firstTarget) return;

     // Calculate Vector Travel Delta
     const deltaMins = (mealDateObj.getTime() - now) / 60000;
     const distanceKmToTravel = (deltaMins / 60) * 40; // 40 km/h avg speed assumption
     const totalDist = getDistanceFromLatLonInKm(source.lat, source.lon, firstTarget.lat, firstTarget.lon);
     
     let pLat, pLon;
     if (distanceKmToTravel >= totalDist) {
        // If the meal time requires more distance than our leg length, it means we will exceed our target! Map literally onto the target!
        pLat = firstTarget.lat;
        pLon = firstTarget.lon;
     } else {
        const bearing = getBearing(source.lat, source.lon, firstTarget.lat, firstTarget.lon);
        const [projLat, projLon] = getDestinationPoint(source.lat, source.lon, bearing, distanceKmToTravel);
        pLat = projLat; pLon = projLon;
     }
     
     setPredictiveMealLocation({
        name: `Predicted Intercept at ${mealTime}`,
        fullAddress: `Simulated Geolocation Trajectory exactly ${distanceKmToTravel.toFixed(1)} km down route`,
        lat: pLat,
        lon: pLon,
        type: 'predictive_lunch'
     });
  };

  // Compile active route points for the Map renderer
  const validStops = stops.filter(s => s !== null) as GeoLocationData[];
  const routePoints = [];
  if (source) routePoints.push(source);
  routePoints.push(...validStops);
  if (predictiveMealLocation) routePoints.push(predictiveMealLocation); // Show predictive pin on Map!
  if (destination) routePoints.push(destination);

  const handlePointDrag = (idx: number, lat: number, lon: number) => {
     if (idx === 0 && source) {
         setSource({ ...source, lat, lon });
     }
  };

  if (!mounted) return null;

  return (
    <main className="relative w-full h-full bg-slate-900 border-x border-slate-800/50 shadow-inner overflow-hidden flex flex-col items-center">
        
        {/* Real-time background distance algorithm */}
        <LiveGPSTracker onLocationUpdate={handleLiveGPSUpdate} />

        {/* Full-bleed functional GIS Engine */}
        <Map routePoints={routePoints} isRouting={isRouting} onPointDrag={handlePointDrag} />
        
        {/* Dynamic Route Planner UI */}
        <div className="absolute top-2 left-2 right-2 md:top-6 md:left-6 md:right-auto z-20 w-auto md:w-[420px] flex flex-col gap-2 md:gap-3 pointer-events-none">
          
          <div className="bg-slate-900/80 backdrop-blur-xl rounded-3xl border border-slate-700/50 shadow-2xl p-4 md:p-6 pointer-events-auto max-h-[45vh] md:max-h-[85vh] overflow-y-auto custom-scrollbar">
            <h2 className="text-white font-bold text-lg mb-6 flex items-center gap-2 sticky top-0 bg-slate-900/80 z-50 backdrop-blur-sm py-2">
              <span className="text-xl">📍</span> Route Planner
            </h2>
            
            <div className="space-y-6 relative z-40">
               {/* Source Input */}
               <LocationInput 
                 placeholder="Search starting location..." 
                 value={source} 
                 onChange={setSource} 
                 iconColor="emerald" 
               />

               {/* Dynamic Stops */}
               {stops.map((stop, index) => {
                  const isFood = stop?.type === 'restaurant' || stop?.type === 'cafe' || stop?.type === 'fast_food';
                  
                  return (
                    <div key={index} className="flex flex-col relative group animate-in slide-in-from-left-4 duration-300 z-30">
                       {/* Connector wire */}
                               <div className="w-0.5 h-8 bg-slate-700 absolute -top-6 left-1.5 z-0"></div>
                       
                       <div className="flex w-full items-center">
                         <LocationInput 
                           placeholder={`Search Stop ${index + 1}...`} 
                           value={stop} 
                           onChange={(val) => handleStopChange(index, val)} 
                           iconColor="orange" 
                           autoFocus
                         />
                         <button onClick={() => handleRemoveStop(index)} className="ml-2 text-slate-500 hover:text-red-400 opacity-60 hover:opacity-100 transition-all p-2 rounded-xl border border-slate-800 bg-slate-900/50 flex-shrink-0">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                         </button>
                       </div>
                       
                       {/* Contextual Slot Booking Expansion for structural standard stops */}
                       {isFood && stop && isRouting && (
                          <SlotBookingForm location={stop} />
                       )}
                    </div>
                  );
               })}
               
               {/* Destination Line Connector */}
               <div className="relative z-0">
                 <div className="w-0.5 h-8 bg-slate-700 absolute -top-6 left-1.5 -z-10"></div>
               </div>

               {/* Destination Input */}
               <LocationInput 
                 placeholder="Search final destination..." 
                 value={destination} 
                 onChange={setDestination} 
                 iconColor="indigo" 
               />
            </div>

            <div className="mt-8 flex flex-col gap-3 relative z-30 pt-4 border-t border-slate-700/50">
               {isRouting && liveETA && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl flex items-center justify-between mb-2">
                     <span className="text-emerald-400 font-semibold flex items-center gap-2">
                        <span className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                        </span>
                        Live Target ETA
                     </span>
                     <div className="text-right">
                        <p className="text-white font-bold">{Math.round(liveETA.mins)} mins</p>
                        <p className="text-xs text-slate-400">{liveETA.dist.toFixed(1)} km left</p>
                     </div>
                  </div>
               )}

               {/* Predictive Isochrone Math Engine */}
               {isRouting && source && (destination || stops[0]) && (
                  <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4 flex flex-col gap-3 mb-2 animate-in fade-in slide-in-from-bottom-2">
                     <div className="flex items-center gap-2">
                        <span className="text-indigo-400">🕒</span>
                        <h4 className="text-sm font-semibold text-slate-200">Predictive Meal Interceptor</h4>
                     </div>
                     <p className="text-xs text-slate-400">Input your desired eat time to geographically predict what amenities will physically surround you while driving!</p>
                     <div className="flex items-center gap-3">
                        <input 
                           type="time" 
                           value={mealTime} 
                           onChange={e => setMealTime(e.target.value)}
                           className="flex-1 bg-slate-900 border border-slate-700 py-2.5 px-3 rounded-xl text-sm font-medium focus:border-indigo-500 outline-none"
                        />
                        <button 
                           onClick={handlePredictMeal}
                           disabled={!mealTime}
                           className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm px-4 py-2.5 rounded-xl transition-all"
                        >
                           Project Target
                        </button>
                     </div>
                     
                     {predictiveMealLocation && (
                        <div className="mt-2">
                           <NearbyRestaurants location={predictiveMealLocation} isPredictive={true} />
                        </div>
                     )}
                  </div>
               )}

               <button 
                 onClick={handleAddStop}
                 className="w-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 py-3 rounded-xl text-sm font-medium border border-slate-600/50 transition-all flex items-center justify-center gap-2"
               >
                 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                 Add Stop
               </button>
               
               <button 
                 onClick={calculateRoute}
                 disabled={(!source || !destination) ? true : undefined}
                 className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white py-3.5 rounded-xl font-bold shadow-lg shadow-indigo-500/20 transition-all flex items-center justify-center h-12 relative overflow-hidden group"
               >
                  <div className="absolute inset-0 w-full h-full bg-white/20 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out z-10"></div>
                  <span className="relative z-20">{isRouting ? 'Updating Route...' : 'Generate Route'}</span>
               </button>
            </div>
          </div>
          
        </div>
    </main>
  );
}
