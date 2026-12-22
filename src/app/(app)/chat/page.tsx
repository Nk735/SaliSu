"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {Search} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
import {formatTripRoute} from "@/lib/trips/route";
import type {ChatProfile, ConversationPreview} from "@/types/models";

const CHAT_PAGE_SIZE=20;

function initials(name:string){return name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"S";}

export default function ChatPage(){
 const supabase=createClient();
 const [conversations,setConversations]=useState<ConversationPreview[]>([]);
 const [profiles,setProfiles]=useState<Record<string,ChatProfile>>({});
 const [unreadCounts,setUnreadCounts]=useState<Record<string,number>>({});
 const [readStateError,setReadStateError]=useState("");
 const [page,setPage]=useState(0);
 const [hasMore,setHasMore]=useState(false);
 const [loading,setLoading]=useState(true);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState<"active"|"archived"|"unread">("active");

 useEffect(()=>{
  let active=true;
  setLoading(true);
  async function loadConversations(){
   const {data:{user},error:userError}=await supabase.auth.getUser();
   if(userError){console.error("Impossibile verificare l'utente della chat:",userError);return;}
   if(!user){setConversations([]);return;}
   const {data,error}=await supabase.from("conversations").select("*,trips(origin_zone,destination,direction,departure_at,driver_id)").contains("participant_ids",[user.id]).order("created_at",{ascending:false}).range(page*CHAT_PAGE_SIZE,(page+1)*CHAT_PAGE_SIZE-1);
   if(error){console.error("Impossibile caricare le conversazioni:",error);return;}
   const rows=data||[];
   const ids=rows.map(conversation=>conversation.id);
   const [latestResult,unreadResult]=ids.length
    ? await Promise.all([
      supabase.from("conversation_latest_messages").select("conversation_id,id,body,created_at,sender_id").in("conversation_id",ids),
      supabase.from("conversation_unread_counts").select("conversation_id,unread_count").in("conversation_id",ids),
    ])
    : [{data:[],error:null},{data:[],error:null}];
   if(!active)return;
   const latestByConversation=new Map((latestResult.data||[]).map(message=>[message.conversation_id,message]));
   const conversationsWithPreview=rows.map(conversation=>({
    ...conversation,
    last:latestByConversation.get(conversation.id)||null,
    unread:0,
   }));
   setConversations(previous=>page===0?conversationsWithPreview:[...previous,...conversationsWithPreview]);
   setHasMore(rows.length===CHAT_PAGE_SIZE);
   if(latestResult.error||unreadResult.error){
    console.error("Impossibile caricare l'anteprima o lo stato di lettura delle conversazioni:",latestResult.error||unreadResult.error);
    setUnreadCounts({});
    setReadStateError("Impossibile caricare lo stato dei messaggi non letti.");
   }else{
    const pageUnreadCounts=Object.fromEntries((unreadResult.data||[]).map(row=>[row.conversation_id,Number(row.unread_count)]));
    setUnreadCounts(previous=>page===0?pageUnreadCounts:{...previous,...pageUnreadCounts});
    setReadStateError("");
   }
   const colleagueIds=Array.from(new Set(rows.flatMap(conversation=>conversation.participant_ids||[]).filter(id=>id!==user.id)));
   if(colleagueIds.length){
    const {data:profileRows,error:profileError}=await supabase.from("profiles").select("id,full_name").in("id",colleagueIds);
    if(profileError){console.error("Impossibile caricare i profili delle conversazioni:",profileError);return;}
    if(active)setProfiles(previous=>({...previous,...Object.fromEntries((profileRows||[]).map(profile=>[profile.id,profile]))}));
   }
  }
  void loadConversations().catch(error=>console.error("Impossibile caricare le conversazioni:",error)).finally(()=>{if(active)setLoading(false);});
  const handleRead=(event:Event)=>{
   const {conversationId}= (event as CustomEvent<{conversationId:string;lastReadAt:string}>).detail;
   setUnreadCounts(previous=>({...previous,[conversationId]:0}));
   setReadStateError("");
  };
  window.addEventListener("salisu:conversation-read",handleRead);
  return()=>{active=false;window.removeEventListener("salisu:conversation-read",handleRead);};
 },[supabase,page]);

 const items=useMemo(()=>conversations.map(conversation=>{
  return {...conversation,unread:unreadCounts[conversation.id]||0};
 }),[conversations,unreadCounts]);
 const filtered=useMemo(()=>items.filter(item=>{if(filter==="archived"?!item.archived_at:Boolean(item.archived_at))return false;if(filter==="unread"&&!item.unread)return false;const colleagueId=item.participant_ids.find(id=>profiles[id]);const name=profiles[colleagueId||""]?.full_name||"Collega";const route=formatTripRoute(item.trips||{origin_zone:"Conversazione",destination:""});return `${name} ${route}`.toLowerCase().includes(query.toLowerCase());}),[items,filter,profiles,query]);

 return <div className="chat-wallpaper min-h-full px-4 pb-36 pt-5">
  <div className="mb-4"><h2 className="text-2xl font-extrabold tracking-normal">Messaggi</h2><p className="mt-1 text-[11px] leading-4 text-muted">Organizza i passaggi per raggiungere la tua sede di lavoro</p></div>
  <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-line bg-card px-4 shadow-sm"><Search size={17} className="text-muted"/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cerca collega o zona..." className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"/></label>
  <div className="mt-3 flex gap-2"><button onClick={()=>setFilter("active")} className={`rounded-full px-4 py-2 text-xs font-extrabold ${filter==="active"?"bg-brand text-brandText":"border border-line bg-card text-muted"}`}>Attive</button><button onClick={()=>setFilter("archived")} className={`rounded-full px-4 py-2 text-xs font-extrabold ${filter==="archived"?"bg-brand text-brandText":"border border-line bg-card text-muted"}`}>Archiviate</button><button onClick={()=>setFilter("unread")} className={`rounded-full px-4 py-2 text-xs font-extrabold ${filter==="unread"?"bg-brand text-brandText":"border border-line bg-card text-muted"}`}>Non lette</button></div>
  {readStateError&&<p role="alert" className="mt-2 text-[10px] font-semibold text-destructive">{readStateError}</p>}
  {filter==="archived"&&<p className="mt-2 px-1 text-[10px] leading-4 text-muted">Le chat archiviate vengono eliminate automaticamente dopo 15 giorni dall'archiviazione.</p>}
  <div className="mt-4 space-y-2.5">{filtered.length?filtered.map(conversation=>{const colleagueId=conversation.participant_ids.find(id=>profiles[id]);const colleague=colleagueId?profiles[colleagueId]:null;const name=colleague?.full_name||"Pendolare";const lastDate=conversation.last?.created_at?new Date(conversation.last.created_at):new Date(conversation.created_at);const route=formatTripRoute(conversation.trips||{origin_zone:"Conversazione",destination:""});return <Link key={conversation.id} href={`/chat/${conversation.id}`} className={`card flex gap-3 rounded-2xl p-3.5 ${conversation.unread>0?"border-brand/50 bg-brandSoft/20":""}`}><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-brandText">{initials(name)}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="truncate text-sm font-extrabold">{name}</p><time className="shrink-0 text-[10px] font-bold text-muted">{lastDate.toLocaleDateString("it-IT",{day:"2-digit",month:"short"})}</time></div><span className="mt-1.5 inline-flex max-w-full truncate rounded-full bg-subtle px-2 py-1 text-[9px] font-extrabold text-muted">{route}</span><div className="mt-2 flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-[11px] text-muted">{conversation.last?.body||"Apri la conversazione"}</p>{conversation.unread>0&&<span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-extrabold text-brandText">{conversation.unread}</span>}</div></div></Link>;}) : <div className="card rounded-2xl p-8 text-center text-sm text-muted">{loading?"Caricamento conversazioni...":"Nessuna conversazione trovata."}</div>}{hasMore&&<button type="button" onClick={()=>setPage(value=>value+1)} disabled={loading} className="w-full rounded-xl border border-line bg-card py-3 text-xs font-extrabold text-muted disabled:opacity-50">{loading?"Caricamento...":"Carica altre conversazioni"}</button>}</div>
 </div>
}
