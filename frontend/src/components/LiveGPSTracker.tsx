"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '@/utils/supabase/client';

// Standard Haversine geographic math to calculate meter distance between two coordinate spheres
function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
}

export default function LiveGPSTracker({ onLocationUpdate }: { onLocationUpdate?: (lat: number, lon: number) => void }) {
  const [isActive, setIsActive] = useState(false);
  const [trackingAlert, setTrackingAlert] = useState<string | null>(null);
  
  // React Reference to throttle heavy UI map re-renders!
  const lastLatLock = React.useRef(0);

  // Core Mathematical Processing function extracted for reuse
  const checkETA = async (pos: GeolocationPosition) => {
    const { latitude, longitude } = pos.coords;

    // Immediately propagate to React Parent if threshold exceeded (prevents 1ms jitter crashing the map)
    if (Math.abs(lastLatLock.current - latitude) > 0.0001 || lastLatLock.current === 0) {
       lastLatLock.current = latitude;
       if (onLocationUpdate) onLocationUpdate(latitude, longitude);
    }

    // 1. Fetch current session & nearest confirmed booking
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const { data: booking } = await supabase
      .from('bookings')
      .select(`id, scheduled_time, status, service_type, hotels(name, location), restaurants(name, location)`)
      .eq('user_id', session.user.id)
      .eq('status', 'confirmed')
      .gt('scheduled_time', new Date().toISOString())
      .order('scheduled_time', { ascending: true })
      .limit(1)
      .single();

    if (!booking) return;

    const entity = booking.service_type === 'hotel' ? (booking.hotels as any) : (booking.restaurants as any);
    const rawLocation = entity?.location; // Expects "POINT(-74.006 40.7128)"

    if (!rawLocation) return;
    
    // Extract target coordinates from PostGIS WKT string
    const match = rawLocation.match(/POINT\(([-\d.]+) ([-\d.]+)\)/);
    if (!match) return;
    const targetLon = parseFloat(match[1]);
    const targetLat = parseFloat(match[2]);

    // Calculate the physical distance
    const distanceKm = getDistanceFromLatLonInKm(latitude, longitude, targetLat, targetLon);
    
    // Time calculations: Assume 40 km/h average driving speed
    const estimatedTravelMinutes = (distanceKm / 40) * 60;
    const etaTime = new Date(Date.now() + estimatedTravelMinutes * 60000);
    const scheduledDate = new Date(booking.scheduled_time);

    // If simulated ETA drastically surpasses the strict scheduled time (+10 min leeway)
    if (etaTime.getTime() > scheduledDate.getTime() + 10 * 60000) {
       setTrackingAlert(`Traffic Detected! Delaying your ${entity.name} reservation to ${etaTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}.`);
       
       // Autonomously perform the backend mutation!
       await supabase.from('bookings').update({
          status: 'delayed',
          actual_eta: etaTime.toISOString()
       }).eq('id', booking.id);

       // Display notification for 5 seconds
       setTimeout(() => setTrackingAlert(null), 6000);
    }
  };

  // --- Real Hardware GPS Watcher ---
  useEffect(() => {
    if (!isActive) return;

    const watchId = navigator.geolocation.watchPosition(
      checkETA, 
      (err) => {
        console.warn("Hardware Tracking Issue:", err.message || err);
        setTrackingAlert(err.code === 1 ? "Permission denied for GPS." : "GPS Signal Lost/Timeout.");
        setTimeout(() => setTrackingAlert(null), 5000);
        setIsActive(false); // Cleanly disable if hardware fails
      }, 
      {
        enableHighAccuracy: false,
        maximumAge: 60000,
        timeout: 30000
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isActive]);

  return (
    <div className="absolute top-6 right-6 z-50 flex flex-col items-end gap-3 pointer-events-none">
      
      {/* Real Hardware Action */}
      <button 
        onClick={() => { setIsActive(!isActive); }}
        className={`pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-full font-medium text-sm border shadow-lg backdrop-blur-md transition-all ${
          isActive 
            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 shadow-emerald-500/10' 
            : 'bg-slate-900/80 border-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-800'
        }`}
      >
        <span className="relative flex h-3 w-3">
          {isActive && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
          <span className={`relative inline-flex rounded-full h-3 w-3 ${isActive ? 'bg-emerald-500' : 'bg-slate-600'}`}></span>
        </span>
        {isActive ? 'GPS Target Lock Active' : 'Enable Live GPS'}
      </button>

      {/* Visual ETA Alert Overlay */}
      {trackingAlert && (
         <div className="pointer-events-auto bg-slate-900/90 border-l-4 border-orange-500 rounded-lg p-4 shadow-2xl animate-in slide-in-from-right-8 max-w-sm mt-2">
            <div className="flex items-center gap-3">
               <span className="text-2xl">⚠️</span>
               <div>
                  <h4 className="text-orange-400 font-bold text-sm">Autonomous Delay Sync Target</h4>
                  <p className="text-slate-300 text-xs mt-1 leading-relaxed">{trackingAlert}</p>
               </div>
            </div>
         </div>
      )}
      
    </div>
  );
}
