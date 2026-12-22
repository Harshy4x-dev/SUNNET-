import { useState } from "react";
import type { FormEvent } from "react";
import type { User } from "firebase/auth";
import { Bot, ChartNoAxesCombined, Megaphone, MessageCircle, Sparkles } from "lucide-react";

type Mode="analysis"|"marketing"|"enquiry";
const tools:{id:Mode;label:string;description:string;icon:typeof Bot;placeholder:string}[]=[
{id:"analysis",label:"Business analysis",description:"Understand sales, orders, stock and opportunities.",icon:ChartNoAxesCombined,placeholder:"Analyse my recent sales, identify my best-performing products and suggest 3 ways to improve revenue."},
{id:"marketing",label:"Marketing studio",description:"Create campaigns, captions and product copy.",icon:Megaphone,placeholder:"Create a 7-day Instagram and WhatsApp marketing plan for my products. Include captions and calls to action."},
{id:"enquiry",label:"Customer enquiries",description:"Draft helpful replies and save enquiries for follow-up.",icon:MessageCircle,placeholder:"Customer asks: Is this product available, can you deliver to Ikorodu, and how long will delivery take?"}
];

export default function SunnetAI({user}:{user:User}){
 const [mode,setMode]=useState<Mode>("analysis"),[prompt,setPrompt]=useState(""),[answer,setAnswer]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[enquiryId,setEnquiryId]=useState("");
 const run=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");setAnswer("");setEnquiryId("");try{const token=await user.getIdToken();const response=await fetch("/api/ai/business",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({mode,prompt})});const data=await response.json();if(!response.ok)throw new Error(data.error??"SUNNET AI could not complete that request.");setAnswer(data.answer??"");setEnquiryId(data.enquiryId??"");}catch(e){setError(e instanceof Error?e.message:"Something went wrong.");}finally{setBusy(false);}};
 const active=tools.find(t=>t.id===mode)!;
 return <section className="sunnet-ai-panel" id="sunnet-ai"><div className="sunnet-ai-head"><div><div className="eyebrow"><Sparkles size={13}/> INTELLIGENCE FOR BUSINESS</div><h3><Bot size={22}/> SUNNET AI</h3><p>Your business analyst, marketing partner and enquiry assistant.</p></div><span className="sunnet-ai-pill">AI STUDIO</span></div>
 <div className="sunnet-ai-tabs">{tools.map(tool=>{const Icon=tool.icon;return <button key={tool.id} className={mode===tool.id?"active":""} onClick={()=>{setMode(tool.id);setAnswer("");setError("");setEnquiryId("");}}><Icon size={17}/><span>{tool.label}</span></button>;})}</div>
 <div className="sunnet-ai-tool"><h4>{active.label}</h4><p>{active.description}</p><form onSubmit={run}><label htmlFor="sunnet-ai-prompt">{mode==="enquiry"?"Customer enquiry":"What would you like SUNNET AI to do?"}</label><textarea id="sunnet-ai-prompt" rows={5} maxLength={3000} required value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={active.placeholder}/><div className="sunnet-ai-submit"><small>{prompt.length}/3000 · Your seller data is used privately to provide context.</small><button className="button" disabled={busy||!prompt.trim()}>{busy?"Working…":"Generate with SUNNET AI"} <Sparkles size={16}/></button></div></form>
 {error&&<div className="auth-error" role="alert">{error}</div>}{answer&&<div className="sunnet-ai-answer"><div className="eyebrow">SUNNET AI RESPONSE</div><div className="sunnet-ai-answer-text">{answer}</div>{enquiryId&&<small className="auth-footnote">Enquiry saved for your review · Ref {enquiryId}</small>}<button type="button" className="button button-small" onClick={()=>navigator.clipboard?.writeText(answer)}>Copy response</button></div>}</div>
 <p className="sunnet-ai-disclaimer">AI suggestions can be inaccurate. Review business figures and customer replies before acting or sending them.</p></section>;
}
