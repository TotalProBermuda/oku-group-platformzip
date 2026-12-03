"use client";
import {useEffect,useState} from "react";
import {useTranslation} from "@/i18n/useTranslation";
import type copy from "@/i18n/translations/en/eventSales.json";
type Team={id:string;entityName:string;sessionTitle:string;startsAt:string;sessionId:string;canManage:boolean;members:{id:string;name:string;email?:string;url:string;orders:number;tickets:number;paidCents:number;active:boolean;canPause:boolean}[]};
type Data={teams:Team[];entities?:{id:string;displayName:string}[];sessions?:{id:string;title:string;startsAt:string;series:{title:string}}[]};
export default function EventSalesWorkspace({admin=false}:{admin?:boolean}){
 const {t,locale}=useTranslation();const p=(k:keyof typeof copy)=>t("eventSales",k);
 const [data,setData]=useState<Data>({teams:[]});const [message,setMessage]=useState<keyof typeof copy|null>(null);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
 const [entityId,setEntity]=useState("");const [sessionId,setSession]=useState("");const [managerEmail,setManager]=useState("");const [managerName,setManagerName]=useState("");const [createManager,setCreateManager]=useState(false);
 const [teamId,setTeam]=useState("");const [name,setName]=useState("");const [email,setEmail]=useState("");
 const path=admin?"/api/v1/admin/event-sales":"/api/v1/me/event-sales";
 async function load(){try{const r=await fetch(path,{cache:"no-store"});if(!r.ok)throw Error();setData(await r.json());}catch{setMessage("error");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[path]); // eslint-disable-line react-hooks/exhaustive-deps
 async function submit(body:unknown,success:keyof typeof copy=admin?"configured":"invited"){setBusy(true);setMessage(null);try{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok)throw Error();setMessage(success);setName("");setEmail("");await load();}catch{setMessage("error");}finally{setBusy(false);}}
 return <main style={{maxWidth:1000,margin:"32px auto",padding:20,overflowWrap:"anywhere"}}>
  <h1>{p("title")}</h1><p>{p("intro")}</p><p><strong>{p("noCommission")}</strong></p><a href={admin?"/admin/partner-support":"/my/payments"}>{p(admin?"partnerSupport":"payments")}</a>
  {message&&<p role="status">{p(message)}</p>}{loading&&<p>{p("loading")}</p>}
  {admin&&<form onSubmit={e=>{e.preventDefault();void submit({entityId,sessionId,managerEmail,managerName,createManager});}} style={{display:"grid",gap:12,margin:"24px 0"}}>
   <h2>{p("setup")}</h2><label>{p("organisation")}<select required value={entityId} onChange={e=>setEntity(e.target.value)} style={{width:"100%"}}><option value="">{p("choose")}</option>{data.entities?.map(e=><option key={e.id} value={e.id}>{e.displayName}</option>)}</select></label>
   <label>{p("event")}<select required value={sessionId} onChange={e=>setSession(e.target.value)} style={{width:"100%"}}><option value="">{p("choose")}</option>{data.sessions?.map(s=><option key={s.id} value={s.id}>{s.series.title} · {s.title} · {new Date(s.startsAt).toLocaleDateString(locale,{timeZone:"America/Panama"})}</option>)}</select></label>
   <label>{p("managerEmail")}<input type="email" required value={managerEmail} onChange={e=>setManager(e.target.value)} style={{width:"100%"}}/></label>
   <label>{p("managerName")}<input value={managerName} onChange={e=>setManagerName(e.target.value)} style={{width:"100%"}}/></label>
   <label><input type="checkbox" checked={createManager} onChange={e=>setCreateManager(e.target.checked)}/>{p("createManager")}</label><p>{p("setupHelp")}</p><button disabled={busy}>{p(busy?"working":"configure")}</button>
  </form>}
  {!loading&&!data.teams.length&&<p>{p("empty")}</p>}
  {data.teams.map(team=><section key={team.id} style={{border:"1px solid #ddd",borderRadius:12,padding:16,margin:"24px 0"}}>
   <h2>{team.entityName} · {team.sessionTitle}</h2><p>{new Date(team.startsAt).toLocaleString(locale,{timeZone:"America/Panama"})} · {p("panama")}</p><p>{p("scope")}</p>
   {team.members.map(m=><article key={m.id} style={{borderTop:"1px solid #eee",padding:"16px 0"}}><h3>{m.name}</h3>{m.email&&<p>{m.email}</p>}<p>{p(m.active?"active":"paused")}</p>{m.active&&<><a href={m.url} target="_blank" rel="noreferrer">{p("ticketLink")}</a><p style={{wordBreak:"break-all"}}>{m.url}</p><button type="button" onClick={()=>{void navigator.clipboard.writeText(m.url).then(()=>setMessage("copied")).catch(()=>setMessage("error"));}}>{p("copy")}</button></>}
    <p>{p("orders")}: {m.orders} · {p("tickets")}: {m.tickets} · {p("gross")}: {new Intl.NumberFormat(locale,{style:"currency",currency:"USD"}).format(m.paidCents/100)}</p>
    {!admin&&m.active&&m.canPause&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm(p("pauseConfirm")))void submit({action:"pause",teamId:team.id,memberId:m.id},"paused");}}>{p("pause")}</button>}
   </article>)}
   {team.canManage&&!admin&&<button type="button" onClick={()=>setTeam(team.id)}>{p("inviteTeam")}</button>}
   {teamId===team.id&&<form onSubmit={e=>{e.preventDefault();void submit({teamId,name,email,locale});}} style={{display:"grid",gap:12}}><label>{p("name")}<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} style={{width:"100%"}}/></label><label>{p("email")}<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} style={{width:"100%"}}/></label><p>{p("inviteHelp")}</p><button disabled={busy}>{p(busy?"working":"send")}</button></form>}
  </section>)}
 </main>;
}
