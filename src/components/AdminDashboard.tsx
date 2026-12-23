import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { ArrowLeft, RefreshCw, ShieldCheck, Store, PackageCheck, Wallet, Clock3, CheckCircle2, XCircle, ExternalLink } from "lucide-react";

type RecordItem = Record<string, unknown> & { id: string };
type Withdrawal = { id:string; uid:string; amountMinor:number; accountName:string; accountNumber:string; bankCode:string; status:string; createdAt:string|null };
type PaymentReview = { id:string; txRef:string; totalMinor:number; paymentMethod:"bank_transfer"|"cash_on_delivery"; buyerEmail?:string; items:Array<{title:string;quantity:number}>; createdAt:string|null };
type AdminOrder = { id:string; title:string; quantity:number; totalDue:{amountMinor:number}|null; paymentMethod:string; buyerUid:string; sellerUid:string; status:string; paymentStatus:string; createdAt:string|null };
type Tab = "overview" | "orders" | "sellers" | "listings" | "payments" | "wallet";
const money = (minor:number) => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(minor/100);

export default function AdminDashboard({user,onBack}:{user:User;onBack:()=>void}) {
  const [tab,setTab]=useState<Tab>("overview");
  const [sellers,setSellers]=useState<RecordItem[]>([]);
  const [listings,setListings]=useState<RecordItem[]>([]);
  const [withdrawals,setWithdrawals]=useState<Withdrawal[]>([]);
  const [payments,setPayments]=useState<PaymentReview[]>([]);
  const [orders,setOrders]=useState<AdminOrder[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [lastUpdated,setLastUpdated]=useState("");

  const request=useCallback(async(path:string,method="GET",body?:Record<string,unknown>)=>{
    const token=await user.getIdToken();
    const response=await fetch(path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error??"Administrator request failed.");
    return data;
  },[user]);

  const load=useCallback(async()=>{
    setBusy(true);setError("");
    try {
      const results=await Promise.allSettled([request("/api/admin/queue"),request("/api/admin/withdrawals"),request("/api/admin/payment-queue"),request("/api/admin/orders")]);
      const [queue,payouts,paymentQueue,orderFeed]=results;
      if(queue.status!=="fulfilled") throw queue.reason;
      setSellers(queue.value.sellers??[]);setListings(queue.value.listings??[]);
      if(payouts.status==="fulfilled") setWithdrawals(payouts.value.withdrawals??[]); else setError("Wallet withdrawal list could not be loaded. Other admin sections remain available.");
      if(paymentQueue.status==="fulfilled") setPayments(paymentQueue.value.payments??[]); else setError("Payment review queue could not be loaded.");
      if(orderFeed.status==="fulfilled") setOrders(orderFeed.value.orders??[]); else setError("Order monitoring could not be loaded.");
      setLastUpdated(new Date().toLocaleTimeString());
    } catch(e) { setError(e instanceof Error?e.message:"Could not load the admin dashboard."); }
    finally { setBusy(false); }
  },[request]);
  useEffect(()=>{void load();},[load]);

  const moderate=async(target:"seller"|"listing",item:RecordItem,decision:"approve"|"reject")=>{
    let reason="";
    if(decision==="reject"){reason=window.prompt("Enter a reason for rejecting this submission:")?.trim()??"";if(!reason)return;}
    setBusy(true);setError("");setMessage("");
    try {
      await request("/api/admin/moderate","POST",{target,id:item.id,decision,reason});
      setMessage(decision==="approve"?"Submission approved.":"Submission rejected with a recorded reason.");
      await load();
    } catch(e){setError(e instanceof Error?e.message:"Could not update this submission.");}
    finally{setBusy(false);}
  };

  const reviewWithdrawal=async(item:Withdrawal,action:"approve"|"reject"|"paid")=>{
    let payoutReference="";
    if(action==="paid"){payoutReference=window.prompt("Enter the bank transfer/payout reference:")?.trim()??"";if(!payoutReference)return;}
    if(action==="reject"&&!window.confirm("Reject this withdrawal and return the reserved funds to the user's available wallet balance?"))return;
    setBusy(true);setError("");setMessage("");
    try{
      await request("/api/admin/withdrawals","POST",{id:item.id,action,payoutReference});
      setMessage(action==="paid"?"Withdrawal marked as paid.":action==="approve"?"Withdrawal approved for processing.":"Withdrawal rejected and funds returned.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Could not update withdrawal.");}
    finally{setBusy(false);}
  };

  const tabs:{id:Tab;label:string;icon:typeof ShieldCheck}[]=[
    {id:"overview",label:"Overview",icon:ShieldCheck},{id:"orders",label:"Orders",icon:PackageCheck},{id:"sellers",label:"Sellers",icon:Store},{id:"listings",label:"Listings",icon:PackageCheck},{id:"payments",label:"Payments",icon:CheckCircle2},{id:"wallet",label:"Wallet",icon:Wallet}
  ];
  return <section className="standalone-page admin-page">
    <div className="admin-page-top"><button className="text-link" onClick={onBack}><ArrowLeft size={15}/> Back to SUNNET</button><button className="button button-small" onClick={()=>void load()} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
    <div className="standalone-heading admin-page-heading"><div className="eyebrow"><ShieldCheck size={14}/> SECURE CONTROL CENTRE</div><h1>SUNNET <em>Admin.</em></h1><p>Manage marketplace operations, seller access, product moderation and wallet withdrawals.</p></div>
    {error&&<div className="auth-error" role="alert">{error}</div>}{message&&<div className="auth-message">{message}</div>}
    <div className="admin-tabs">{tabs.map(item=>{const Icon=item.icon;return <button key={item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}><Icon size={17}/>{item.label}</button>;})}</div>
    {tab==="overview"&&<>
      <div className="admin-stat-grid">
        <article><span>Pending sellers</span><strong>{sellers.length}</strong><small>Applications awaiting review</small></article>
        <article><span>Pending listings</span><strong>{listings.length}</strong><small>Products awaiting approval</small></article>
        <article><span>Payments to review</span><strong>{payments.length}</strong><small>Transfers and COD collections</small></article>
        <article><span>Admin session</span><strong className="admin-secure-state"><CheckCircle2 size={19}/> Secure</strong><small>Server-verified administrator</small></article>
      </div>
      <div className="admin-overview-grid">
        <button onClick={()=>setTab("orders")}><PackageCheck/><span><b>Order monitoring</b><small>Track buyer and seller transactions</small></span><strong>{orders.length}</strong></button><button onClick={()=>setTab("sellers")}><Store/><span><b>Seller verification</b><small>Review business applications</small></span><strong>{sellers.length}</strong></button>
        <button onClick={()=>setTab("listings")}><PackageCheck/><span><b>Product moderation</b><small>Approve or reject listings</small></span><strong>{listings.length}</strong></button>
        <button onClick={()=>setTab("payments")}><CheckCircle2/><span><b>Payment verification</b><small>Bank transfers and COD collections</small></span><strong>{payments.length}</strong></button><button onClick={()=>setTab("wallet")}><Wallet/><span><b>Wallet withdrawals</b><small>Review and record payouts</small></span><strong>{withdrawals.length}</strong></button>
      </div>
      <p className="admin-updated"><Clock3 size={13}/> Last refreshed {lastUpdated||"—"}</p>
    </>}
    {tab==="orders"&&<div className="admin-list-section"><div className="admin-section-title"><div><h2>Marketplace orders</h2><p>Latest orders across buyers and sellers. Payment state is shown separately from fulfilment status.</p></div><span>{orders.length} recent</span></div>{orders.length===0?<p className="admin-empty">No marketplace orders have been placed yet.</p>:orders.map(item=><article className="admin-record" key={item.id}><div><b>{item.title} × {item.quantity}</b><p>{item.totalDue?money(item.totalDue.amountMinor):"Amount unavailable"} · {item.paymentMethod.replaceAll("_"," ")}</p><small>Buyer: {item.buyerUid} · Seller: {item.sellerUid}</small><small>Order: {item.status} · Payment: {item.paymentStatus} · {item.createdAt?new Date(item.createdAt).toLocaleString():"Date unavailable"}</small></div><span className="admin-order-status">{item.status.replaceAll("_"," ")}</span></article>)}</div>}
    {tab==="sellers"&&<div className="admin-list-section"><div className="admin-section-title"><div><h2>Seller applications</h2><p>Only approved sellers can publish products and run campaigns.</p></div><span>{sellers.length} pending</span></div>{sellers.length===0?<p className="admin-empty">No seller applications are waiting for review.</p>:sellers.map(item=><article className="admin-record" key={item.id}><div><b>{String(item.businessName??"Seller application")}</b><p>{String(item.businessType??"Business type not supplied")} · {String(item.phone??"")}</p><small>Account: {item.id}</small></div><div className="admin-record-actions"><button disabled={busy} onClick={()=>void moderate("seller",item,"approve")}><CheckCircle2 size={15}/> Approve</button><button className="danger" disabled={busy} onClick={()=>void moderate("seller",item,"reject")}><XCircle size={15}/> Reject</button></div></article>)}</div>}
    {tab==="listings"&&<div className="admin-list-section"><div className="admin-section-title"><div><h2>Product moderation</h2><p>Review product submissions before they appear in the marketplace.</p></div><span>{listings.length} pending</span></div>{listings.length===0?<p className="admin-empty">No product listings are waiting for review.</p>:listings.map(item=><article className="admin-record" key={item.id}><div><b>{String(item.title??"Untitled product")}</b><p>{String(item.city??"Location not supplied")} · {String(item.categoryId??"Uncategorised")}</p><small>Seller: {String(item.sellerUid??"Unknown")}</small></div><div className="admin-record-actions"><button disabled={busy} onClick={()=>void moderate("listing",item,"approve")}><CheckCircle2 size={15}/> Approve</button><button className="danger" disabled={busy} onClick={()=>void moderate("listing",item,"reject")}><XCircle size={15}/> Reject</button></div></article>)}</div>}
    {tab==="payments"&&<div className="admin-list-section"><div className="admin-section-title"><div><h2>Payment verification</h2><p>Match bank transfers against your bank statement and confirm cash collected on delivered orders.</p></div><span>{payments.length} to review</span></div>{payments.length===0?<p className="admin-empty">No bank transfers or cash collections are awaiting review.</p>:payments.map(item=><article className="admin-record" key={item.id}><div><b>{money(item.totalMinor)} · {item.paymentMethod==="bank_transfer"?"Bank transfer":"Cash on delivery"}</b><p>{item.buyerEmail} · {item.items?.length??0} order item(s)</p><small>Reference: {item.txRef} · {item.createdAt?new Date(item.createdAt).toLocaleString():"Date unavailable"}</small><small>{(item.items??[]).map(row=>row.title+" × "+row.quantity).join(" · ")}</small></div><div className="admin-record-actions"><button disabled={busy} onClick={async()=>{if(item.paymentMethod==="cash_on_delivery"&&!window.confirm("Confirm that the cash was collected for this delivered order?"))return;setBusy(true);setError("");try{await request("/api/admin/payment-review","POST",{txRef:item.txRef,action:"confirm"});setMessage(item.paymentMethod==="cash_on_delivery"?"Cash collection confirmed.":"Bank transfer confirmed.");await load();}catch(e){setError(e instanceof Error?e.message:"Payment review failed.");}finally{setBusy(false);}}}>{item.paymentMethod==="cash_on_delivery"?"Confirm cash collected":"Confirm transfer"}</button><button className="danger" disabled={busy} onClick={async()=>{if(!window.confirm("Reject this payment and cancel the associated order(s)? Stock will be restored."))return;setBusy(true);setError("");try{await request("/api/admin/payment-review","POST",{txRef:item.txRef,action:"reject"});setMessage(item.paymentMethod==="cash_on_delivery"?"Cash collection flagged for follow-up; delivered orders were preserved.":"Transfer rejected and reserved stock restored.");await load();}catch(e){setError(e instanceof Error?e.message:"Payment review failed.");}finally{setBusy(false);}}}>Reject</button></div></article>)}</div>}
    {tab==="wallet"&&<div className="admin-list-section"><div className="admin-section-title"><div><h2>Wallet withdrawals</h2><p>Approve requests, record external payouts, or reject and return reserved funds.</p></div><span>{withdrawals.length} open</span></div>{withdrawals.length===0?<p className="admin-empty">No withdrawals are awaiting action.</p>:withdrawals.map(item=><article className="admin-record" key={item.id}><div><b>{money(item.amountMinor)}</b><p>{item.accountName} · {item.accountNumber}</p><small>Bank code: {item.bankCode} · User: {item.uid} · {item.status}</small></div><div className="admin-record-actions">{item.status==="pending"&&<button disabled={busy} onClick={()=>void reviewWithdrawal(item,"approve")}>Approve</button>}{item.status==="processing"&&<button disabled={busy} onClick={()=>void reviewWithdrawal(item,"paid")}>Mark paid</button>}<button className="danger" disabled={busy} onClick={()=>void reviewWithdrawal(item,"reject")}>Reject</button></div></article>)}</div>}
    <div className="admin-page-foot"><ShieldCheck size={15}/> Admin actions are verified by the SUNNET server. <a href="https://vercel.com" target="_blank" rel="noreferrer">Deployment settings <ExternalLink size={12}/></a></div>
  </section>;
}
