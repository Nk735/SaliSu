"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {useParams,useRouter} from "next/navigation";
import {ChevronLeft,Send,CheckCheck,MapPin} from "lucide-react";
import {useMessages} from "@/lib/realtime/useMessages";
import {CarInviteCard} from "@/components/chat/CarInviteCard";
import {MapsPinCard} from "@/components/chat/MapsPinCard";
import {ReviewForm} from "@/components/reviews/ReviewForm";
import {showToast} from "@/components/ui/ToastProvider";
import {getTripExpiryTime,isTripExpired} from "@/lib/trips/isTripExpired";
import {formatTripRoute} from "@/lib/trips/route";
import type {CarInvite,ConversationDetail,Message,Profile,TripRequest} from "@/types/models";

function initials(name:string){return name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"S";}

export default function ConversationPage() {
 const {conversationId}=useParams<{conversationId:string}>();
 const router=useRouter();
 const {messages,supabase}=useMessages(conversationId);
 const [conversation,setConversation]=useState<ConversationDetail|null>(null);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [currentUserId,setCurrentUserId]=useState("");
 const [request,setRequest]=useState<TripRequest|null>(null);
 const [invite,setInvite]=useState<CarInvite|null>(null);
 const [showReview,setShowReview]=useState(false);
 const [body,setBody]=useState("");
 const [reviewNow,setReviewNow]=useState(Date.now());
 const lastMarkedMessage=useRef<string|null>(null);

 const loadConversation=useCallback(async()=>{
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return;
  setCurrentUserId(user.id);
  const {data}=await supabase.from("conversations").select("*,trips(*,profiles(full_name,maps_label,maps_url))").eq("id",conversationId).single();
  setConversation(data);
  setRequest(null);
  setInvite(null);
  if(!data)return;
  const colleagueId=(data.participant_ids||[]).find((id:string)=>id!==user.id);
  if(colleagueId){
   const {data:colleague}=await supabase.from("profiles").select("*").eq("id",colleagueId).single();
   setProfile(colleague);
  }else{
   setProfile(null);
  }
  const trip=data.trips;
  if(data.trip_id&&colleagueId&&trip?.type!=="request"){
   const passengerId=trip?.driver_id===user.id?colleagueId:trip?.driver_id===colleagueId?user.id:null;
   if(passengerId){
    const {data:requests}=await supabase.from("trip_requests").select("*").eq("trip_id",data.trip_id).eq("passenger_id",passengerId).order("created_at",{ascending:false});
    setRequest((requests||[]).find(row=>row.status==="pending"||row.status==="accepted")||null);
   }
  }
  if(data.trip_id&&colleagueId&&trip?.type==="request"){
   const {data:invites}=await supabase.from("car_invites").select("*").eq("trip_id",data.trip_id);
   setInvite((invites||[]).find(row=>(row.inviter_id===user.id&&row.requester_id===colleagueId)||(row.requester_id===user.id&&row.inviter_id===colleagueId))||null);
  }
 },[conversationId,supabase]);

 const markConversationRead=useCallback(async()=>{
  const {data:lastReadAt,error}=await supabase.rpc("mark_conversation_read",{p_conversation_id:conversationId});
  if(error){
   console.error("Impossibile aggiornare lo stato di lettura della conversazione:",error);
   showToast("Impossibile aggiornare lo stato dei messaggi letti.","error");
   return;
  }
  if(!lastReadAt){
   console.error("La RPC non ha restituito l'ora di lettura della conversazione.");
   showToast("Impossibile aggiornare lo stato dei messaggi letti.","error");
   return;
  }
  window.dispatchEvent(new CustomEvent("salisu:conversation-read",{detail:{conversationId,lastReadAt}}));
 },[conversationId,supabase]);

 useEffect(()=>{lastMarkedMessage.current=null;if(conversationId)void loadConversation();},[conversationId,loadConversation]);
 useEffect(()=>{
  if(!currentUserId||conversation?.id!==conversationId)return;
  const latestIncoming=[...messages].reverse().find(message=>message.sender_id!==currentUserId);
  if(!latestIncoming||latestIncoming.id===lastMarkedMessage.current)return;
  lastMarkedMessage.current=latestIncoming.id;
  void markConversationRead();
 },[messages,currentUserId,conversation?.id,conversationId,markConversationRead]);

 async function send(text=body,mapsUrl?:string|null,mapsLabel?:string|null){const value=text.trim();const detected=mapsUrl||value.match(/https?:\/\/(?:www\.)?(?:google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)[^\s]*/i)?.[0];if(!value&&!detected)return false;const {data:{user},error:userError}=await supabase.auth.getUser();if(userError){showToast("Impossibile verificare l'utente: "+userError.message,"error");return false;}if(!user){showToast("Accedi di nuovo per inviare un messaggio.","error");return false;}const note=detected?value.replace(detected,"").trim():"";const pointLabel=mapsLabel||"Punto d'incontro";const {error}=await supabase.from("messages").insert({conversation_id:conversationId,sender_id:user.id,body:detected?(note||pointLabel):value,maps_url:detected||null,maps_label:detected?pointLabel:null});if(error){showToast("Impossibile inviare il messaggio: "+error.message,"error");return false;}setBody("");return true;}
 async function requestSeat(){if(!conversation?.trip_id)return;const rpc=conversation.trips?.recurrence_group_id?"request_trip_series":"request_trip_seat";const {error}=await supabase.rpc(rpc,{p_trip_id:conversation.trip_id});if(error){showToast(`Impossibile inviare la richiesta: ${error.message}`,"error");return;}await loadConversation();}
 async function acceptSeat(){if(!request)return;const rpc=trip?.recurrence_group_id?"accept_trip_request_series":"accept_trip_request";const {error}=await supabase.rpc(rpc,{request_id:request.id});if(error){showToast(`Impossibile confermare: ${error.message}`,"error");return;}showToast(trip?.recurrence_group_id?"Serie confermata":"Posto confermato");await loadConversation();}
 async function declineSeat(){if(!request)return;const rpc=trip?.recurrence_group_id?"decline_trip_request_series":"update_trip_request";const args=rpc==="update_trip_request"?{request_id:request.id,next_status:"declined"}:{request_id:request.id};const {error}=await supabase.rpc(rpc,args);if(error){showToast(`Impossibile rifiutare: ${error.message}`,"error");return;}await loadConversation();}
 async function cancelSeat(){if(!request)return;const {error}=await supabase.rpc("update_trip_request",{request_id:request.id,next_status:"cancelled"});if(error){showToast(`Impossibile annullare: ${error.message}`,"error");return;}await loadConversation();}
 async function respondInvite(status:"accepted"|"declined"){if(!invite)return;const {error}=await supabase.rpc("respond_to_car_invite",{p_invite_id:invite.id,p_status:status});if(error){showToast(`Impossibile gestire l'invito: ${error.message}`,"error");return;}showToast(status==="accepted"?"Invito confermato":"Invito rifiutato");await loadConversation();}

 const trip=conversation?.trips;
 const isArchived=Boolean(conversation?.archived_at);
 const isDriver=trip?.driver_id===currentUserId;
 const status=request?.status||null;
 const reviewParticipant=Boolean((request?.status==="accepted"&&!isDriver)||(invite?.status==="accepted"&&invite.requester_id===currentUserId));
 const tripCompleted=Boolean(trip&&isTripExpired(trip,reviewNow));
 const name=profile?.full_name||"Pendolare";
 const dateGroups=useMemo(()=>{const groups=new Map<string,Message[]>();messages.forEach(message=>{const date=new Date(message.created_at).toLocaleDateString("it-IT",{day:"2-digit",month:"long",year:"numeric"});if(!groups.has(date))groups.set(date,[]);groups.get(date)?.push(message);});return [...groups.entries()];},[messages]);
 const tripExpiryTime=trip?getTripExpiryTime(trip):null;
 useEffect(()=>{
  if(tripExpiryTime===null)return;
  const delay=tripExpiryTime-Date.now();
  if(delay<=0){setReviewNow(Date.now());return;}
  const timer=window.setTimeout(()=>setReviewNow(Date.now()),delay+1);
  return()=>window.clearTimeout(timer);
 },[tripExpiryTime]);
 const canReview=Boolean(reviewParticipant&&tripCompleted);
 const reviewDriverId=invite?.inviter_id??trip?.driver_id;
 const statusAction=isArchived||tripCompleted?<span className="rounded-full border border-line px-3 py-1.5 text-[10px] font-bold text-muted">Viaggio completato</span>:trip?.type==="request"?null:!isDriver?(status==="pending"?<div className="flex flex-col items-end gap-1"><span className="rounded-full bg-accentWarmSoft px-3 py-1.5 text-[10px] font-extrabold text-accentWarm">In attesa di conferma</span><button onClick={cancelSeat} className="text-[9px] font-bold text-muted underline">Annulla richiesta</button></div>:status==="accepted"?<div className="flex flex-col items-end gap-1"><span className="rounded-full bg-brand px-3 py-1.5 text-[10px] font-extrabold text-brandText">Posto confermato</span><button onClick={cancelSeat} className="text-[9px] font-bold text-muted underline">Annulla prenotazione</button></div>:status===null&&trip?<button onClick={requestSeat} className="rounded-full bg-brand px-3 py-2 text-[10px] font-extrabold text-brandText">Richiedi posto</button>:<span className="rounded-full border border-line px-3 py-1.5 text-[10px] font-bold text-muted">Richiesta chiusa</span>):status==="pending"?<div className="flex shrink-0 gap-1.5"><button onClick={acceptSeat} className="rounded-full bg-brand px-3 py-2 text-[10px] font-extrabold text-brandText">{trip?.recurrence_group_id?"Accetta la serie":"Conferma"}</button><button onClick={declineSeat} className="rounded-full border border-destructive/40 bg-destructive/10 px-3 py-2 text-[10px] font-extrabold text-destructive">{trip?.recurrence_group_id?"Rifiuta la serie":"Rifiuta"}</button></div>:status==="accepted"?<span className="rounded-full bg-brand px-3 py-1.5 text-[10px] font-extrabold text-brandText">Posto confermato</span>:null;

 return <div className="chat-messages-bg flex h-full flex-col">
  <header className="flex min-h-[66px] shrink-0 items-center gap-3 border-b border-line bg-card px-3 py-2"><button type="button" onClick={()=>router.push("/chat")} aria-label="Torna alle chat" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-muted transition active:scale-95 hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><ChevronLeft size={23} strokeWidth={2.5}/></button><div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-xs font-extrabold text-brandText">{initials(name)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold">{name}</p>{profile?.starting_zone&&<p className="truncate text-[10px] text-muted">Parte da {profile.starting_zone}</p>}{profile?.maps_url?<a href={profile.maps_url} target="_blank" rel="noopener noreferrer" className="block truncate text-[10px] font-semibold text-accentWarm">{profile.maps_label||"Punto d'incontro"}</a>:profile?.maps_label&&<p className="truncate text-[10px] text-muted">Punto d'incontro: {profile.maps_label}</p>}</div></header>
  {trip&&<div className="mx-3 mt-3 flex shrink-0 items-center gap-2 rounded-2xl border border-line bg-card p-3"><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand"/><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold">{formatTripRoute(trip)}</p><p className="mt-1 text-[9px] font-bold text-muted">{new Date(trip.departure_at).toLocaleDateString("it-IT",{weekday:"short",day:"2-digit",month:"short"})} · {new Date(trip.departure_at).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})} · {trip.seats_available||0} posti liberi</p>{isDriver&&status==="pending"&&<p className="mt-1 text-[9px] font-extrabold text-accentWarm">Richiede 1 posto</p>}</div>{statusAction}</div>}
    <div className="flex-1 overflow-y-auto px-3 py-4 pb-36">{invite&&<div className="mb-4"><CarInviteCard invite={invite} isRequester={invite.requester_id===currentUserId} driverName={invite.inviter_id===currentUserId?name:(profile?.full_name||"Autista")} onAccept={()=>respondInvite("accepted")} onDecline={()=>respondInvite("declined")}/></div>}{dateGroups.map(([date,items])=><section key={date} className="mb-4"><div className="mb-3 flex justify-center"><span className="rounded-full border border-line bg-card px-3 py-1 text-[9px] font-extrabold text-muted">{date===new Date().toLocaleDateString("it-IT",{day:"2-digit",month:"long",year:"numeric"})?"OGGI":date.toUpperCase()}</span></div><div className="space-y-2">{items.map(message=>{const mine=message.sender_id===currentUserId;return <div key={message.id} className={`flex ${mine?"justify-end":"justify-start"}`}><div className={`max-w-[78%] px-3 py-2 ${mine?"rounded-2xl rounded-br-md bg-brand text-brandText":"rounded-2xl rounded-bl-md border border-line bg-card text-textMain"}`}><p className="text-xs font-medium leading-5">{message.body}</p>{message.maps_url&&<MapsPinCard label={message.maps_label} url={message.maps_url}/>}<div className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${mine?"text-brandText/70":"text-muted"}`}><time>{new Date(message.created_at).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}</time>{mine&&<CheckCheck size={12}/>}</div></div></div>;})}</div></section>)}{reviewParticipant&&!canReview&&trip&&<p className="mt-4 rounded-xl border border-line bg-card p-3 text-center text-[10px] font-semibold text-muted">Potrai lasciare una recensione 24 ore dopo l'ultima partenza programmata{trip.is_recurring?" della prima corsa della serie":""}.</p>}{canReview&&reviewDriverId&&<div className="mt-4">{showReview?<ReviewForm tripRequestId={request?.id} carInviteId={invite?.id} driverId={reviewDriverId} onSaved={()=>setShowReview(false)}/>:<button onClick={()=>setShowReview(true)} className="w-full rounded-2xl border border-brand/40 bg-brandSoft p-4 text-left text-xs font-extrabold text-greenText">Lascia una recensione</button>}</div>}</div>
  <div className="chat-composer shrink-0 border-t border-line bg-card p-3">{isArchived?<p className="py-2 text-center text-xs font-semibold text-muted">Chat archiviata: puoi consultare i messaggi, ma non inviarne di nuovi.</p>:<><div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">{["Hai ancora 1 posto?","A che ora passi?","Va bene al punto Maps?"].map(reply=><button key={reply} onClick={()=>send(reply)} className="shrink-0 rounded-full border border-line bg-subtle px-3 py-2 text-[10px] font-bold text-muted">{reply}</button>)}</div><div className="flex h-12 items-center gap-2 rounded-full border border-line bg-input px-2"><a href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer" aria-label="Apri Google Maps per scegliere un luogo" title="Apri Google Maps, copia il link del luogo e incollalo qui" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-accentWarm hover:bg-accentWarmSoft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><MapPin size={17}/></a><input value={body} onChange={event=>setBody(event.target.value)} onKeyDown={event=>{if(event.key==="Enter")send();}} placeholder="Messaggio o link Maps..." className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"/><button onClick={()=>send()} disabled={!body.trim()} aria-label="Invia messaggio" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-brandText disabled:opacity-40"><Send size={16}/></button></div></>}</div>
 </div>
}
