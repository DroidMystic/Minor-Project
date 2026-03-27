"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '@/utils/supabase/client';

export default function RoutePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [stops, setStops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    async function loadData() {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user ?? null);

      if (session?.user) {
        // Fetch real bookings from Supabase
        const todayObj = new Date();
        const yyyy = todayObj.getFullYear();
        const mm = String(todayObj.getMonth() + 1).padStart(2, '0');
        const dd = String(todayObj.getDate()).padStart(2, '0');

        const { data, error } = await supabase
          .from('bookings')
          .select(`
            *,
            hotels:hotel_id ( name, address ),
            restaurants:restaurant_id ( name, cuisine_type )
          `)
          .eq('user_id', session.user.id)
          .eq('status', 'confirmed')
          .gte('scheduled_time', `${yyyy}-${mm}-${dd}T00:00:00Z`)
          .order('scheduled_time', { ascending: true });

        if (!error && data) {
          const formattedStops = data.map(b => ({
            id: b.id,
            type: b.service_type,
            title: b.service_type === 'hotel' ? b.hotels?.name : b.restaurants?.name,
            time: new Date(b.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            eta: b.actual_eta ? new Date(b.actual_eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null,
            status: b.actual_eta ? 'delayed' : b.status,
            distance: 'TBD', // In a real scenario, this would be computed by Mapbox
          }));
          setStops(formattedStops);
        }
      }
      setLoading(false);

      // Realtime subscription setup
      const channel = supabase.channel('bookings_changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, (payload) => {
           console.log('Realtime Update Received!', payload);
           // Re-fetch data or update state directly
           if (session?.user) {
             supabase.from('bookings').select('*, hotels(name), restaurants(name)')
               .eq('user_id', session.user.id)
               .eq('status', 'confirmed') // Active Realtime Sync Constraint
               .then(({data}) => {
                if (data) {
                  setStops(data.map(b => ({
                    id: b.id,
                    type: b.service_type,
                    title: b.service_type === 'hotel' ? b.hotels?.name : b.restaurants?.name,
                    time: new Date(b.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    eta: b.actual_eta ? new Date(b.actual_eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null,
                    status: b.actual_eta ? 'delayed' : b.status
                  })));
                }
             })
           }
        }).subscribe();

      return () => {
         supabase.removeChannel(channel);
      };
    }

    loadData();
  }, []);

  const createMockBooking = async () => {
     if (!user) {
       alert("Sign in first!");
       return;
     }

     try {
       console.log("Creating mock restaurant...");
       // 1. Create a dummy restaurant
       const { data: restData, error: restError } = await supabase.from('restaurants').insert({
          owner_id: user.id, // making user the owner just for mock sake
          name: 'The Rustic Eatery (Live)',
          cuisine_type: 'Italian',
          address: '123 Route 66',
       }).select().single();

       if (restError) throw new Error("Restaurant Error: " + restError.message);

       if (restData) {
          console.log("Restaurant created:", restData.id);
          // 2. Create a booking for that restaurant
          let scheduled = new Date();
          scheduled.setHours(scheduled.getHours() + 2); // 2 hours from now

          const { data: bookData, error: bookError } = await supabase.from('bookings').insert({
            user_id: user.id,
            service_type: 'restaurant',
            restaurant_id: restData.id,
            scheduled_time: scheduled.toISOString(),
            status: 'confirmed'
          }).select().single();

          if (bookError) throw new Error("Booking Error: " + bookError.message);
          
          console.log("Booking created successfully:", bookData);
          
          // Fallback UI update in case Realtime wasn't explicitly enabled in the Supabase Dashboard
          setStops(prev => {
             const manualStop = {
                id: bookData.id,
                type: 'restaurant',
                title: 'The Rustic Eatery (Live)',
                time: scheduled.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                status: 'confirmed'
             };
             // Ensure we don't duplicate if realtime did fire
             if (prev.find(s => s.id === manualStop.id)) return prev;
             return [...prev, manualStop];
          });
       }
     } catch (err: any) {
        alert("Action failed: " + err.message);
        console.error(err);
     }
  };

  const handleCancelBooking = async (id: string) => {
      try {
         const { error } = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id);
         if (error) throw error;
         setStops(prev => prev.filter(s => s.id !== id));
      } catch (err) {
         console.error("Cancellation Failed", err);
      }
  };

  if (!isOpen) {
     return (
       <button 
         onClick={() => setIsOpen(true)}
         className="absolute bottom-40 md:bottom-24 md:top-auto right-4 md:right-6 z-[45] bg-slate-800/90 border border-slate-700/50 hover:bg-slate-700 text-white rounded-full p-3 shadow-lg backdrop-blur-md transition-all flex items-center gap-2 group"
       >
         <span className="text-lg text-indigo-400 group-hover:scale-110 transition-transform">📋</span>
         <span className="hidden md:block font-medium text-sm pr-1">Live Itinerary</span>
       </button>
     );
  }

  return (
    <div className="absolute top-0 right-0 h-full w-[calc(100vw-32px)] md:w-80 bg-slate-900/95 backdrop-blur-2xl border-l border-slate-700/50 p-6 flex flex-col z-[70] shadow-2xl overflow-y-auto custom-scrollbar animate-in slide-in-from-right-8 pt-12 md:pt-6">
      <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800/50">
        <h2 className="text-xl font-semibold text-white">Live Itinerary</h2>
        <div className="flex items-center gap-2">
            {user && (
              <button onClick={createMockBooking} className="text-[10px] bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500 hover:text-white px-2 py-1 rounded transition-colors">
                + Simulate
              </button>
            )}
            <button onClick={() => setIsOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors ml-1">
               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
        </div>
      </div>
      
      {/* Route Timeline */}
      <div className="flex-1 space-y-8 relative before:absolute before:inset-0 before:ml-[1.125rem] before:w-0.5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:bg-gradient-to-b before:from-indigo-500 before:via-slate-700 before:to-slate-800">
        
        {loading ? (
           <p className="text-sm text-slate-400 ml-12 animate-pulse mt-4">Loading schedule...</p>
        ) : stops.length === 0 ? (
           <div className="ml-12 mt-4">
             <p className="text-sm text-slate-400">No active reservations.</p>
             <p className="text-xs text-slate-500 mt-1">Click "+ Test Visit" to simulate a live sync.</p>
           </div>
        ) : (
          stops.map((stop, index) => (
            <div key={index} className="relative flex items-start gap-4 z-10">
              <div className={`mt-1 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border-4 border-slate-900 
                ${stop.status === 'cancelled' ? 'bg-red-500/20 text-red-400' : stop.status === 'completed' ? 'bg-indigo-500' : 'bg-slate-700'} shadow-md`}
              >
                {stop.status === 'cancelled' && <span className="text-xs">✕</span>}
                {stop.status !== 'cancelled' && stop.type === 'restaurant' && <span className="text-xs">🍽️</span>}
                {stop.status !== 'cancelled' && stop.type === 'hotel' && <span className="text-xs">🛏️</span>}
                {stop.status !== 'cancelled' && stop.type === 'start' && <span className="text-xs">📍</span>}
              </div>
              
              <div className="flex-1 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50 hover:bg-slate-800 transition-colors cursor-pointer group">
                <div className="flex justify-between items-start mb-1">
                  <h3 className={`font-medium transition-colors ${stop.status === 'cancelled' ? 'text-slate-500 line-through' : 'text-white group-hover:text-indigo-300'}`}>{stop.title}</h3>
                  {stop.status !== 'cancelled' && (
                     <button onClick={() => handleCancelBooking(stop.id)} className="text-[10px] text-red-500/70 hover:text-red-400 border border-slate-700 hover:border-red-400/50 rounded px-2 py-0.5 ml-2 transition-all opacity-0 group-hover:opacity-100">Cancel</button>
                  )}
                  {stop.status === 'cancelled' && (
                     <span className="text-[10px] text-red-500 font-semibold border border-red-500/20 bg-red-500/10 px-1.5 py-0.5 rounded ml-2">Cancelled</span>
                  )}
                </div>
                
                {stop.eta ? (
                    <div className="flex flex-col gap-1 mb-2">
                       <p className="text-xs text-slate-500 line-through">{stop.time}</p>
                       <p className="text-xs text-orange-400 font-bold flex items-center gap-2">
                          <span className="relative flex h-2 w-2">
                             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                             <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                          </span>
                          Delayed ETA: {stop.eta}
                       </p>
                    </div>
                ) : (
                    <p className="text-xs text-indigo-400 font-semibold mb-2">{stop.time}</p>
                )}
                
                {stop.status === 'confirmed' && !stop.eta && (
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider">Syncing via Realtime</span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {stops.length > 0 && (
        <div className="mt-8 bg-orange-500/10 border border-orange-500/20 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-orange-500/20 flex items-center justify-center flex-shrink-0">
              <svg className="w-4 h-4 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-medium text-orange-400 mb-1">Live ETA Tracking</h4>
              <p className="text-xs text-slate-300 mb-2">Supabase realtime is active.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
