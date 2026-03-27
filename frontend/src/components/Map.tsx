"use client";
import dynamic from 'next/dynamic';

const LeafletMap = dynamic(() => import('./LeafletMap'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 font-medium">Loading Nexus Geographic Engine...</div>
});

export default function Map({ routePoints, isRouting, onPointDrag }: { routePoints: {lat: number, lon: number, name: string}[], isRouting: boolean, onPointDrag?: (idx: number, lat: number, lon: number) => void }) {
  return <LeafletMap routePoints={routePoints} isRouting={isRouting} onPointDrag={onPointDrag} />;
}
