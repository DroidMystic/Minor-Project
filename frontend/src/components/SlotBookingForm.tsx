"use client";

import React, { useState } from 'react';
import { supabase } from '@/utils/supabase/client';
import { GeoLocationData } from './LocationInput';

export default function SlotBookingForm({ location, prefilledTime }: { location: GeoLocationData, prefilledTime?: string }) {
  const [partySize, setPartySize] = useState(2);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [liveETA, setLiveETA] = useState<string | null>(null);

  React.useEffect(() => {
     if (!bookingId) return;
     // Autonomous Hardware ETA Sync Layer
     const channel = supabase.channel(`booking-sync-${bookingId}`)
       .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${bookingId}` }, (payload) => {
          if (payload.new.actual_eta) {
             setLiveETA(new Date(payload.new.actual_eta).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}));
          }
       }).subscribe();

     return () => { supabase.removeChannel(channel); };
  }, [bookingId]);

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeTime = prefilledTime || new Date(Date.now() + 3600000).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    
    // Strict Future-Time Verification Context
    const now = new Date();
    const [hours, minutes] = activeTime.split(':').map(Number);
    const scheduledDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
    
    if (scheduledDateObj.getTime() <= now.getTime()) {
        alert("Time must be greater than current time! We cannot book reservations in the past.");
        return;
    }

    setStatus("loading");

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
         alert("You must be logged in to book a slot.");
         setStatus("idle");
         return;
      }

      // 1. Intentionally act as owner to map the dynamic location permanently into Supabase DB
      const { data: resData, error: resError } = await supabase.from('restaurants').insert({
          name: location.name,
          address: location.fullAddress,
          owner_id: session.user.id,
          location: `POINT(${location.lon} ${location.lat})` // Explicit PostGIS WKT Point Injection!
      }).select('id').single();

      if (resError || !resData) throw resError;

      // 2. Generate the explicit booking slot mapped to the map coordinate!
      const isoDate = scheduledDateObj.toISOString();
      const { data: bData, error: bookError } = await supabase.from('bookings').insert({
         user_id: session.user.id,
         service_type: 'restaurant',
         restaurant_id: resData.id,
         scheduled_time: isoDate,
         party_size: partySize,
         status: 'confirmed'
      }).select('id').single();

      if (bookError || !bData) throw bookError;

      setBookingId(bData.id);
      setStatus("success");
    } catch (e: any) {
      console.error(e);
      setStatus("error");
    }
  };

  if (status === "success") {
     const now = new Date();
     const activeTime = prefilledTime || "12:00";
     const [hours, minutes] = activeTime.split(':').map(Number);
     const scheduledDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);

     return (
       <div className="mt-3 ml-7 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2">
         <div className="flex items-center gap-3">
           <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-lg shadow-inner">✓</div>
           <div>
             <p className="text-emerald-400 font-medium text-sm">Reservation Confirmed!</p>
             <p className="text-emerald-500/70 text-xs mt-0.5">
                Scheduled for today at {scheduledDateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
             </p>
           </div>
         </div>
         
         {/* Live Tracker Injector */}
         {liveETA && (
            <div className="mt-2 text-xs p-2.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-400 flex items-center gap-2 font-medium animate-in slide-in-from-left-2 shadow-inner">
               <span className="text-base animate-pulse">📡</span> Live ETA Auto-Adjusted: {liveETA}
            </div>
         )}
       </div>
     );
  }

  return (
    <form onSubmit={handleBooking} className="mt-3 ml-7 bg-slate-900/90 border border-indigo-500/30 rounded-xl p-4 shadow-lg animate-in fade-in slide-in-from-top-2 relative overflow-hidden">
      {/* Decorative gradient */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none"></div>

      <div className="flex items-center gap-2 mb-3">
        <span className="text-xl">🍽️</span>
        <h3 className="text-white font-semibold text-sm">Book a Table at {location.name}</h3>
      </div>
      
      <div className="mb-4 bg-slate-800/50 border border-slate-700/50 rounded-lg p-3">
         <p className="text-xs text-slate-400 mb-0.5">Automated Predictive Slot</p>
         <p className="text-base font-semibold text-indigo-300">Target Time: {prefilledTime || "1 Hour"}</p>
      </div>

      <div className="flex items-end gap-3">
         <div className="flex-1">
           <label className="text-xs text-slate-400 mb-1 block">Party Size</label>
           <div className="flex bg-slate-800 border border-slate-700 rounded-lg p-1">
             <button type="button" onClick={(e) => { e.preventDefault(); setPartySize(Math.max(1, partySize - 1)); }} className="px-3 py-1 text-slate-400 hover:text-white hover:bg-slate-700 rounded-md transition-colors">-</button>
             <input type="number" min="1" max="20" value={partySize} onChange={e => setPartySize(parseInt(e.target.value) || 1)} className="w-full bg-transparent text-center text-white text-sm font-medium outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
             <button type="button" onClick={(e) => { e.preventDefault(); setPartySize(partySize + 1); }} className="px-3 py-1 text-slate-400 hover:text-white hover:bg-slate-700 rounded-md transition-colors">+</button>
           </div>
         </div>
         <button 
           type="submit" 
           disabled={status === "loading"}
           className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white font-medium text-sm py-2 px-6 rounded-lg shadow-md transition-colors h-[38px]"
         >
           {status === "loading" ? "Reserving..." : "Confirm"}
         </button>
      </div>
    </form>
  );
}
