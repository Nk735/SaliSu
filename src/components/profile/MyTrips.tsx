"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {groupTrips} from "@/lib/groupTrips";
import {isTripExpired} from "@/lib/trips/isTripExpired";
import {formatTripRoute} from "@/lib/trips/route";
import type {DriverTrip, TripGroup, TripRequestWithProfile} from "@/types/models";

type RequestEntry = TripRequestWithProfile & {trip:DriverTrip};
type PendingRequest = RequestEntry & {key:string;isSeries:boolean;entries:RequestEntry[]};
type DriverTripGroup = TripGroup<DriverTrip> & {items:DriverTrip[]};

export function MyTrips(){
 const supabase=createClient();const [trips,setTrips]=useState<DriverTrip[]>([]);
 const [showDates,setShowDates]=useState(false);
 const [now,setNow]=useState(Date.now());
 const loadTrips=useCallback(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data}=await supabase.from("trips").select("*,trip_requests(*,profiles(full_name))").eq("driver_id",user.id).eq("status","active").order("departure_at",{ascending:false});setTrips(data||[]);},[supabase]);
 useEffect(()=>{void loadTrips();},[loadTrips]);
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60_000);return()=>window.clearInterval(timer);},[]);
 async function remove(trip:DriverTrip){if(!window.confirm("Annullare questa corsa? Le altre date della serie resteranno attive."))return;const {error}=await supabase.from("trips").update({status:"cancelled"}).eq("id",trip.id);if(error){window.alert("Impossibile annullare il tragitto: "+error.message);return;}setTrips(v=>v.filter(t=>t.id!==trip.id));}
 async function removeSeries(group:DriverTripGroup){if(!window.confirm("Annullare l'intera serie di tragitti?"))return;const ids=group.items.map(t=>t.id);const {error}=await supabase.from("trips").update({status:"cancelled"}).in("id",ids);if(error){window.alert("Impossibile annullare la serie: "+error.message);return;}setTrips(v=>v.filter(t=>!ids.includes(t.id)));}
 async function accept(request:PendingRequest){const rpc=request.isSeries?"accept_trip_request_series":"accept_trip_request";const {error}=await supabase.rpc(rpc,{request_id:request.id});if(error){window.alert("Impossibile accettare la richiesta: "+error.message);return;}await loadTrips();}
 async function decline(request:PendingRequest){const rpc=request.isSeries?"decline_trip_request_series":"update_trip_request";const args=rpc==="update_trip_request"?{request_id:request.id,next_status:"declined"}:{request_id:request.id};const {error}=await supabase.rpc(rpc,args);if(error){window.alert("Impossibile rifiutare la richiesta: "+error.message);return;}await loadTrips();}
 const visibleTrips=useMemo(()=>trips.filter(trip=>!isTripExpired(trip,now)),[trips,now]);
 const groups=useMemo(()=>groupTrips(visibleTrips).map(group=>({...group,items:group.groupedTrips})),[visibleTrips]);
 const pending=useMemo(()=>{
  const grouped=new Map<string,{key:string;isSeries:boolean;entries:RequestEntry[]}>();
  for(const trip of visibleTrips){
   for(const request of trip.trip_requests.filter(item=>item.status==="pending")){
    const isSeries=Boolean(trip.recurrence_group_id);
    const key=isSeries?`series:${trip.recurrence_group_id}:${request.passenger_id}`:`trip:${trip.id}:${request.passenger_id}`;
    const entry={...request,trip};
    const current=grouped.get(key);
    if(current)current.entries.push(entry);
    else grouped.set(key,{key,isSeries,entries:[entry]});
   }
  }
  return [...grouped.values()].flatMap(group=>{const first=group.entries[0];return first?[{...group,...first}]:[];});
 },[visibleTrips]);
 return <div className="space-y-4"><div className="card rounded-2xl p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-extrabold">I miei tragitti</h3>{groups.some(g=>g.items.length>1)&&<label className="flex items-center gap-1.5 text-[10px] font-bold text-muted"><input type="checkbox" checked={showDates} onChange={e=>setShowDates(e.target.checked)} className="accent-brand"/> Mostra date</label>}</div><div className="space-y-2">{groups.length?groups.map(group=>{
   const accepted=group.items.reduce((sum,t)=>sum+t.trip_requests.filter(r=>r.status==="accepted").reduce((count,request)=>count+Number(request.seats||1),0),0);
   const first=new Date(group.departure_at);const days=Array.from(new Set(group.items.map(t=>new Date(t.departure_at).getDay()))).sort((a,b)=>a-b);const labels=["Dom","Lun","Mar","Mer","Gio","Ven","Sab"];const direction=group.direction||(group.type==="request"?"Richiesta":"Andata");const route=formatTripRoute(group);
   return <div key={group.id} className="rounded-xl bg-subtle p-3"><div className="flex items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-bold">{route}</p><p className="mt-1 text-[10px] text-muted">{group.items.length>1?days.map(d=>labels[d]).join(" · "):first.toLocaleDateString("it-IT",{day:"2-digit",month:"short"})} · {first.toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}{group.return_departure_at&&` ↔ ${new Date(group.return_departure_at).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}`} · {direction}</p><p className="mt-1 text-[10px] font-bold text-greenText">{accepted} posti prenotati</p></div>{group.items.length>1?<button onClick={()=>removeSeries(group)} className="shrink-0 text-xs font-bold text-destructive">Annulla serie</button>:<button onClick={()=>remove(group.items[0])} className="shrink-0 text-xs font-bold text-destructive">Annulla corsa</button>}</div>{showDates&&group.items.length>1&&<div className="mt-2 space-y-2 border-t border-line pt-2">{group.items.map(item=><div key={item.id} className="flex items-center justify-between gap-2 text-[10px]"><span className="text-muted">{new Date(item.departure_at).toLocaleDateString("it-IT",{weekday:"short",day:"2-digit",month:"short"})} · {new Date(item.departure_at).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}</span><button onClick={()=>remove(item)} className="font-bold text-destructive">Annulla corsa</button></div>)}</div>}</div>;
 }):<p className="text-xs text-muted">Nessun tragitto pubblicato.</p>}</div></div>{pending.length>0&&<div className="card rounded-2xl p-4"><h3 className="mb-3 text-sm font-extrabold">Richieste di prenotazione</h3><div className="space-y-2">{pending.map(request=><div key={request.key} className="rounded-xl bg-subtle p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-extrabold">{request.profiles?.full_name||"Passeggero"}</p><p className="mt-1 text-[10px] text-muted">{formatTripRoute(request.trip)} · {request.isSeries?`${request.entries.length} corse future`:new Date(request.trip.departure_at).toLocaleDateString("it-IT",{day:"2-digit",month:"short"})}</p><p className="mt-1 text-[10px] text-muted">{request.seats} posto{request.isSeries?" per corsa":""}</p></div><div className="flex shrink-0 gap-2"><button onClick={()=>accept(request)} className="rounded-lg bg-brand px-2.5 py-2 text-[10px] font-extrabold text-brandText">{request.isSeries?"Accetta serie":"Accetta"}</button><button onClick={()=>decline(request)} className="rounded-lg border border-line px-2.5 py-2 text-[10px] font-bold text-muted">{request.isSeries?"Rifiuta serie":"Rifiuta"}</button></div></div></div>)}</div></div>}</div>;
}
