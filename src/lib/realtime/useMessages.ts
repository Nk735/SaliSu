"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import type {Message} from "@/types/models";

function isMessage(value:unknown):value is Message{
 if(typeof value!=="object"||value===null)return false;
 const message=value as Record<string,unknown>;
 return typeof message.id==="string"
  &&typeof message.conversation_id==="string"
  &&typeof message.sender_id==="string"
  &&(typeof message.body==="string"||message.body===null)
  &&(typeof message.maps_url==="string"||message.maps_url===null)
  &&(typeof message.maps_label==="string"||message.maps_label===null)
  &&typeof message.created_at==="string";
}

export function useMessages(conversationId:string){
 const supabase=createClient();const [messages,setMessages]=useState<Message[]>([]);
 useEffect(()=>{
  if(!conversationId){setMessages([]);return;}
  let active=true;
  setMessages([]);
  void (async()=>{
   const {data,error}=await supabase.from("messages").select("*").eq("conversation_id",conversationId).order("created_at",{ascending:true});
   if(!active)return;
   if(error){console.error("Impossibile caricare i messaggi:",error);return;}
   setMessages(data||[]);
  })();
  const channel=supabase.channel(`messages:${conversationId}`).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`conversation_id=eq.${conversationId}`},payload=>{
   const incoming:unknown=payload.new;
   if(!isMessage(incoming)){console.error("Il messaggio realtime ricevuto non ha il formato previsto.");return;}
   setMessages(previous=>[...previous,incoming]);
  }).subscribe();
  return()=>{active=false;void supabase.removeChannel(channel);};
 },[conversationId,supabase]);
 return {messages,supabase};
}
