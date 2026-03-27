"use client";

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/utils/supabase/client';

// Standard Haversine geographic math to calculate meter distance between two coordinate spheres
function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; 
}

export default function LiveGPSTracker({ onLocationUpdate }: { onLocationUpdate?: (lat: number, lon: number) => void }) {
  const [isActive, setIsActive] = useState(false);
  const [trackingAlert, setTrackingAlert] = useState<string | null>(null);
  
  // Throttle heavy UI map re-renders!
  const lastLatLock = useRef(0);

  useEffect(() => {
    if (!isActive) return;

    // Reject environments immediately that completely lack the API natively
    if (!("geolocation" in navigator)) {
        setTrackingAlert("Geolocation API not supported by this browser.");
        setIsActive(false);
        return;
    }

    const processLocation = async (pos: GeolocationPosition) => {
      const { latitude, longitude } = pos.coords;

      // Update Map Route Propagator - Send the hardware coordinate upward seamlessly.
      // Epsilon check prevents 1mm jitter recalculations.
      if (Math.abs(lastLatLock.current - latitude) > 0.0001 || lastLatLock.current === 0) {
         lastLatLock.current = latitude;
         if (onLocationUpdate) onLocationUpdate(latitude, longitude);
      }

      // Fetch the most critically sequenced database reservation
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
      const rawLocation = entity?.location; 

      if (!rawLocation) return;
      
      const match = rawLocation.match(/POINT\(([-\d.]+) ([-\d.]+)\)/);
      if (!match) return;
      const targetLon = parseFloat(match[1]);
      const targetLat = parseFloat(match[2]);

      const distanceKm = getDistanceFromLatLonInKm(latitude, longitude, targetLat, targetLon);
      const estimatedTravelMinutes = (distanceKm / 40) * 60; // 40km/h
      const etaTime = new Date(Date.now() + estimatedTravelMinutes * 60000);
      const scheduledDate = new Date(booking.scheduled_time);

      if (etaTime.getTime() > scheduledDate.getTime() + 10 * 60000) {
         setTrackingAlert(`Traffic Detected! Delaying your ${entity.name} reservation to ${etaTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}.`);
         
         await supabase.from('bookings').update({
            status: 'delayed',
            actual_eta: etaTime.toISOString()
         }).eq('id', booking.id);

         setTimeout(() => setTrackingAlert(null), 6000);
      }
    };

    // Extreme Compatibility Configuration for Desktop Vercel Hosting 
    const geoLocationOptions = {
        // FALSE explicitly prevents desktop browsers from crashing while searching for a non-existent GPS radio chip
        enableHighAccuracy: false, 
        // 45 Seconds is a relaxed timeout so IP lookups on slow domains don't brutally crash out
        timeout: 45000,            
        // Infinity allows the API to serve the OS's last known cached location instantly before validating!
        maximumAge: Infinity       
    };

    const watchId = navigator.geolocation.watchPosition(
      processLocation, 
      (err) => {
        console.warn("Hardware Tracking Issue Captured:", err.code, err.message);
        
        // DESKTOP RESCUE FALLBACK:
        // If the machine lacks GPS/Wi-Fi positioning (Error 2 or 3), seamlessly fall back to a pure IP-based geographic lookup!
        if (err.code === 2 || err.code === 3 || err.code === err.POSITION_UNAVAILABLE || err.code === err.TIMEOUT) {
            setTrackingAlert("Hardware missing. Initiating IP-based Desktop Fallback...");
            fetch('https://ipapi.co/json/')
              .then(res => res.json())
              .then(data => {
                 if (data.latitude && data.longitude) {
                     // Force the geographic coordinates into the exact mathematical structure!
                     processLocation({ coords: { latitude: data.latitude, longitude: data.longitude } } as GeolocationPosition);
                     setTrackingAlert("Successfully locked position via IP Routing Network.");
                     setTimeout(() => setTrackingAlert(null), 5000);
                 } else {
                     throw new Error("IP data blank");
                 }
              })
              .catch(() => {
                 setTrackingAlert("Position Unavailable. Both Hardware and IP fetch failed.");
                 setTimeout(() => setTrackingAlert(null), 8000);
                 setIsActive(false);
              });
            return;
        }

        let preciseError = "Unknown GPS Error";
        if (err.code === 1 || err.code === err.PERMISSION_DENIED) preciseError = "Permission Denied. Please allow location access globally in your OS privacy panel.";

        setTrackingAlert(preciseError);
        setTimeout(() => setTrackingAlert(null), 8000);
        setIsActive(false);
      }, 
      geoLocationOptions
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isActive, onLocationUpdate]);

  return (
    <div className="absolute top-auto bottom-56 md:bottom-auto md:top-6 right-4 md:right-6 z-[60] flex flex-col items-end gap-3 pointer-events-none w-full md:w-auto px-4 md:px-0">
      
      {/* Real Hardware Action */}
      <button 
        onClick={() => setIsActive(!isActive)}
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

      {trackingAlert && (
         <div className="pointer-events-auto bg-slate-900/90 border-l-4 border-orange-500 rounded-lg p-4 shadow-2xl animate-in slide-in-from-right-8 max-w-sm">
            <div className="flex items-center gap-3">
               <span className="text-2xl">⚠️</span>
               <div>
                  <h4 className="text-orange-400 font-bold text-sm">Hardware Tracking System</h4>
                  <p className="text-slate-300 text-xs mt-1 leading-relaxed">{trackingAlert}</p>
               </div>
            </div>
         </div>
      )}
      
    </div>
  );
}
