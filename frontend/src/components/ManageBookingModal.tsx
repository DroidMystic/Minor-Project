"use client";

import React, { useState } from 'react';
import { supabase } from '@/utils/supabase/client';

export default function ManageBookingModal({ booking, onClose }: { booking: any, onClose: () => void }) {
  const [partySize, setPartySize] = useState(booking.party_size || 1);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  
  // Format the existing ISO datetime to the local HTML input structure YYYY-MM-DDThh:mm
  const isoDateObj = new Date(booking.scheduled_time);
  const tzOffset = isoDateObj.getTimezoneOffset() * 60000;
  const localIsostring = (new Date(isoDateObj.getTime() - tzOffset)).toISOString().slice(0, 16);
  
  const [datetime, setDatetime] = useState(localIsostring);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");
    
    try {
      const { error } = await supabase.from('bookings').update({
         scheduled_time: new Date(datetime).toISOString(),
         party_size: partySize
      }).eq('id', booking.id);
      
      if (error) throw error;
      setStatus("success");
      setTimeout(onClose, 1000);
    } catch (e) {
      console.error(e);
      setStatus("error");
    }
  };

  const handleCancel = async () => {
    if (!confirm("Are you certain you wish to cancel this booking?")) return;
    setStatus("loading");
    
    try {
      const { error } = await supabase.from('bookings').update({
         status: 'cancelled'
      }).eq('id', booking.id);
      
      if (error) throw error;
      setStatus("success");
      setTimeout(onClose, 1000);
    } catch (e) {
      console.error(e);
      setStatus("error");
    }
  };

  const entity = booking.service_type === 'hotel' ? booking.hotels : booking.restaurants;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
       <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
          
          <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
             <div>
               <h2 className="text-xl font-bold text-white mb-1">Manage Reservation</h2>
               <p className="text-sm text-slate-400">Modify your itinerary specifics instantly.</p>
             </div>
             <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 flex items-center justify-center transition-colors">
               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
             </button>
          </div>

          <form onSubmit={handleUpdate} className="p-6 space-y-5">
             {/* Target Identity */}
             <div className="flex items-center gap-3 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
               <span className="text-2xl">{booking.service_type === 'hotel' ? '🏨' : '🍽️'}</span>
               <div>
                  <h3 className="font-semibold text-white">{entity?.name || 'Unknown'}</h3>
                  <p className="text-xs text-indigo-300">Status: <span className="uppercase tracking-wider font-bold">{booking.status}</span></p>
               </div>
             </div>

             {/* Mutators */}
             <div className="space-y-4">
               <div>
                 <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 block">New Time</label>
                 <input 
                   type="datetime-local" 
                   value={datetime}
                   onChange={e => setDatetime(e.target.value)}
                   required
                   className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-medium"
                 />
               </div>
               
               <div>
                 <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 block">Party Size</label>
                 <div className="flex bg-slate-800 border border-slate-700 rounded-xl overflow-hidden p-1">
                    <button type="button" onClick={() => setPartySize(Math.max(1, partySize - 1))} className="w-12 h-10 hover:bg-slate-700 rounded-lg flex items-center justify-center text-slate-400 transition-colors">-</button>
                    <input type="number" value={partySize} readOnly className="flex-1 bg-transparent text-center text-white font-bold text-lg outline-none" />
                    <button type="button" onClick={() => setPartySize(partySize + 1)} className="w-12 h-10 hover:bg-slate-700 rounded-lg flex items-center justify-center text-slate-400 transition-colors">+</button>
                 </div>
               </div>
             </div>

             {/* Action Matrix */}
             <div className="flex items-center gap-3 pt-4 border-t border-slate-800">
               <button 
                 type="button"
                 onClick={handleCancel}
                 disabled={status === 'loading' || booking.status === 'cancelled'}
                 className="px-5 py-3 rounded-xl font-medium text-sm bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors disabled:opacity-50"
               >
                 Cancel Booking
               </button>
               <div className="flex-1"></div>
               <button 
                 type="submit"
                 disabled={status === 'loading'}
                 className="px-6 py-3 rounded-xl font-medium text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50"
               >
                 {status === 'loading' ? 'Syncing...' : 'Save Changes'}
               </button>
             </div>
          </form>

       </div>
    </div>
  );
}
