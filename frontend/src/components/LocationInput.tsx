import React, { useState, useEffect, useRef } from 'react';

export type GeoLocationData = { name: string, fullAddress: string, lat: number, lon: number, type: string };

type LocationInputProps = {
  placeholder: string;
  value: GeoLocationData | null;
  onChange: (loc: GeoLocationData | null) => void;
  iconColor: "emerald" | "orange" | "indigo";
  autoFocus?: boolean;
};

export default function LocationInput({ placeholder, value, onChange, iconColor, autoFocus }: LocationInputProps) {
  const [query, setQuery] = useState(value?.name || '');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Sync external value changes
    if (value) {
       setQuery(value.name);
    }
  }, [value]);

  useEffect(() => {
    // handleClickOutside
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [wrapperRef]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (query.trim().length > 2 && query !== value?.name) {
        setIsSearching(true);
        try {
          // OpenStreetMap Nominatim Geocoding API
          const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`);
          if (!response.ok) throw new Error("API Error");
          const data = await response.json();
          setSuggestions(data);
          setIsOpen(true);
        } catch (e) {
          console.error("Geocoding error", e);
        }
        setIsSearching(false);
      } else {
        setSuggestions([]);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [query, value]);

  const handleSelect = (suggestion: any) => {
     setQuery(suggestion.display_name);
     onChange({
       name: suggestion.display_name.split(',')[0], // Short name
       fullAddress: suggestion.display_name,
       lat: parseFloat(suggestion.lat),
       lon: parseFloat(suggestion.lon),
       type: suggestion.type || suggestion.class || 'unknown'
     });
     setIsOpen(false);
  };

  const ringClass = iconColor === 'emerald' ? 'focus:ring-emerald-500 focus:border-emerald-500' :
                    iconColor === 'orange' ? 'focus:ring-orange-400 focus:border-orange-400' :
                    'focus:ring-indigo-500 focus:border-indigo-500';

  const dotClass = iconColor === 'emerald' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' :
                   iconColor === 'orange' ? 'bg-orange-400' :
                   'bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)]';

  return (
    <div className="relative w-full" ref={wrapperRef}>
       <div className="flex items-center gap-3 relative z-20">
         <div className={`w-3 h-3 rounded-full border-2 border-slate-900 flex-shrink-0 ${dotClass}`}></div>
         <input 
            type="text" 
            value={query} 
            onChange={e => { setQuery(e.target.value); if (value && e.target.value !== value.name) onChange(null); }}
            onFocus={() => { if (suggestions.length > 0) setIsOpen(true); }}
            autoFocus={autoFocus}
            placeholder={placeholder}
            className={`flex-1 bg-slate-800/80 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none text-sm transition-all shadow-inner ${ringClass}`} 
         />
       </div>

       {isOpen && suggestions.length > 0 && (
         <div className="absolute top-12 left-6 right-0 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden divide-y divide-slate-700/50">
           {suggestions.map((s, idx) => (
             <div 
               key={idx} 
               onClick={() => handleSelect(s)}
               className="px-4 py-3 hover:bg-slate-700 cursor-pointer transition-colors"
             >
               <p className="text-white text-sm font-medium">{s.display_name.split(',')[0]}</p>
               <p className="text-slate-400 text-xs truncate mt-0.5">{s.display_name}</p>
             </div>
           ))}
         </div>
       )}
    </div>
  );
}
