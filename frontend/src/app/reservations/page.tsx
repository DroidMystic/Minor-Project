"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/utils/supabase/client';
import ManageBookingModal from '@/components/ManageBookingModal';

export default function ReservationsPage() {
  const [activeTab, setActiveTab] = useState('upcoming');
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingBooking, setEditingBooking] = useState<any>(null);

  useEffect(() => {
    const fetchBookings = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase
        .from('bookings')
        .select(`
           id, service_type, status, scheduled_time, party_size,
           hotels (name, location),
           restaurants (name, location)
        `)
        .eq('user_id', session.user.id)
        .order('scheduled_time', { ascending: true });
        
      if (!error && data) {
        setBookings(data);
      }
      setIsLoading(false);
    };

    fetchBookings();

    const channel = supabase
      .channel('schema-reservations-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, fetchBookings)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleString('en-US', {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  };

  const getStatusColor = (status: string) => {
     switch(status.toLowerCase()) {
        case 'confirmed': return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
        case 'delayed': return "bg-orange-500/10 text-orange-400 border-orange-500/20";
        case 'cancelled': return "bg-red-500/10 text-red-400 border-red-500/20";
        default: return "bg-slate-500/10 text-slate-400 border-slate-500/20";
     }
  };

  const getEntityInfo = (b: any) => {
     if (b.service_type === 'hotel') return { icon: '🏨', color: 'blue', entity: b.hotels };
     if (b.service_type === 'restaurant') return { icon: '🍽️', color: 'orange', entity: b.restaurants };
     return { icon: '📍', color: 'slate', entity: {name: 'Unknown', location: ''} };
  };

  return (
    <div className="p-10 w-full h-full flex flex-col relative">
      <div className="mb-8 border-b border-slate-800 pb-6">
        <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400 mb-2">Reservations</h1>
        <p className="text-slate-400">All your hotel and restaurant bookings synchronized via Supabase.</p>
      </div>
      
      <div className="flex gap-4 border-b border-slate-700/50 mb-6">
        <button onClick={() => setActiveTab('upcoming')} className={`pb-2 px-2 font-medium transition-colors ${activeTab === 'upcoming' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400 hover:text-white'}`}>Upcoming</button>
        <button onClick={() => setActiveTab('past')} className={`pb-2 px-2 transition-colors ${activeTab === 'past' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400 hover:text-white'}`}>Past</button>
        <button onClick={() => setActiveTab('cancelled')} className={`pb-2 px-2 transition-colors ${activeTab === 'cancelled' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400 hover:text-white'}`}>Cancelled</button>
      </div>

      <div className="space-y-4 overflow-y-auto custom-scrollbar flex-1 pb-10">
        {isLoading ? (
          <div className="flex items-center justify-center p-10"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div></div>
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center text-slate-500">No reservations found for this account.</div>
        ) : (
          bookings
          .filter(b => {
             const isCancelled = b.status.toLowerCase() === 'cancelled';
             // Enforce that any booking happening natively 'today' is considered active/upcoming, bypassing strict hourly minute comparisons!
             const isPast = new Date(b.scheduled_time).getTime() < new Date().setHours(0,0,0,0);
             if (activeTab === 'cancelled') return isCancelled;
             if (activeTab === 'past') return (!isCancelled && isPast);
             return (!isCancelled && !isPast);
          })
          .map((b) => {
            const info = getEntityInfo(b);
            return (
              <div key={b.id} className="bg-slate-800/40 rounded-2xl border border-slate-700/50 p-6 flex flex-col md:flex-row items-start md:items-center justify-between hover:bg-slate-800/80 transition-all cursor-pointer shadow-lg">
                <div className="flex items-center gap-5">
                   <div className={`w-14 h-14 rounded-2xl bg-${info.color}-500/10 flex items-center justify-center border border-${info.color}-500/20 shadow-inner text-2xl`}>
                     {info.icon}
                   </div>
                   <div>
                     <h3 className="font-semibold text-lg text-white">{info.entity?.name || 'Unknown Location'}</h3>
                     <p className="text-sm text-slate-400 flex items-center gap-2">
                       <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                       {formatTime(b.scheduled_time)}
                       {b.party_size && <span className="ml-2 px-2 py-0.5 rounded bg-slate-700/50 text-xs">Party of {b.party_size}</span>}
                     </p>
                   </div>
                </div>
                <div className="mt-4 md:mt-0 flex flex-col items-end gap-2">
                   <span className={`px-4 py-1.5 rounded-full text-xs font-medium border ${getStatusColor(b.status)} uppercase tracking-wider`}>
                      {b.status}
                   </span>
                   <button onClick={() => setEditingBooking(b)} className="text-sm text-indigo-400 hover:text-indigo-300 font-medium z-10 relative">Manage Booking &rarr;</button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {editingBooking && (
         <ManageBookingModal booking={editingBooking} onClose={() => setEditingBooking(null)} />
      )}
    </div>
  );
}
