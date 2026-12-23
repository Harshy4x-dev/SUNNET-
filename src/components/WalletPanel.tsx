import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import type { FormEvent } from "react";
import { Wallet, ArrowDownToLine, ArrowUpFromLine, RefreshCw } from "lucide-react";

type Tx = { id:string; type:string; amountMinor:number; status:string; createdAt:string|null };
type Withdrawal = { id:string; uid:string; amountMinor:number; bankCode:string; accountNumber:string; accountName:string; status:string };

const money = (minor:number) => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(minor/100);

export default function WalletPanel({ user, isAdmin=false }: { user:User; isAdmin?:boolean }) {
  const [balance,setBalance]=useState(0), [available,setAvailable]=useState(0), [reserved,setReserved]=useState(0);
  const [transactions,setTransactions]=useState<Tx[]>([]);
  const [withdrawals,setWithdrawals]=useState<Withdrawal[]>([]);
  const [fundAmount,setFundAmount]=useState(""), [withdrawAmount,setWithdrawAmount]=useState(""), [bankCode,setBankCode]=useState(""), [accountNumber,setAccountNumber]=useState(""), [accountName,setAccountName]=useState("");
  const [busy,setBusy]=useState(false), [message,setMessage]=useState(""), [error,setError]=useState("");
  const request=useCallback(async(path:string,method="GET",body?:Record<string,unknown>)=>{
    const token=await user.getIdToken();
    const response=await fetch(path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error??"Wallet request failed.");
    return data;
  },[user]);
  const load=useCallback(async()=>{
    const data=await request("/api/wallet");
    setBalance(data.wallet.balanceMinor);setAvailable(data.wallet.availableMinor);setReserved(data.wallet.reservedMinor);setTransactions(data.transactions??[]);
    if(isAdmin){const admin=await request("/api/admin/withdrawals");setWithdrawals(admin.withdrawals??[]);}
  },[request,isAdmin]);
  useEffect(()=>{load().catch(e=>setError(e.message));},[load]);
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const txRef=params.get("tx_ref"), transactionId=params.get("transaction_id");
    if(!txRef?.startsWith("WALLET-")||!transactionId)return;
    request("/api/wallet/verify","POST",{txRef,transactionId}).then(()=>{setMessage("Wallet deposit confirmed.");window.history.replaceState({}, "", window.location.pathname);return load();}).catch(e=>setError(e.message));
  },[request,load]);
  const fund=async()=>{setBusy(true);setError("");setMessage("");try{const data=await request("/api/wallet/deposit","POST",{amount:Number(fundAmount)});window.location.assign(data.checkoutUrl);}catch(e){setError(e instanceof Error?e.message:"Could not start funding.");setBusy(false);}};
  const withdraw=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");setMessage("");try{await request("/api/wallet/withdraw","POST",{amount:Number(withdrawAmount),bankCode,accountNumber,accountName});setMessage("Withdrawal request submitted for administrator review.");setWithdrawAmount("");await load();}catch(e){setError(e instanceof Error?e.message:"Withdrawal failed.");}finally{setBusy(false);}};
  const review=async(id:string,action:string)=>{setBusy(true);setError("");try{const payoutReference=action==="paid"?window.prompt("Enter the bank transfer/payout reference:")?.trim():"";if(action==="paid"&&!payoutReference)return;await request("/api/admin/withdrawals","POST",{id,action,payoutReference});setMessage("Withdrawal updated.");await load();}catch(e){setError(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}};
  return <section className="wallet-panel">
    <div className="wallet-heading"><div><div className="eyebrow">SUNNET MONEY</div><h3><Wallet size={21}/> Your wallet</h3></div><button className="button button-small" onClick={()=>load()} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
    <div className="wallet-balance"><small>Available balance</small><strong>{money(available)}</strong><div><span>Total balance {money(balance)}</span><span>Reserved {money(reserved)}</span></div></div>
    {message&&<div className="auth-message">{message}</div>}{error&&<div className="auth-error" role="alert">{error}</div>}
    <div className="wallet-actions">
      <div className="wallet-action-card"><h4><ArrowDownToLine size={17}/> Fund wallet</h4><p>Add money securely through Flutterwave.</p><label>Amount (₦)<input type="number" min="100" max="5000000" step="1" value={fundAmount} onChange={e=>setFundAmount(e.target.value)} placeholder="Minimum ₦100"/></label><button className="button" disabled={busy||!fundAmount} onClick={fund}>{busy?"Please wait…":"Continue to payment"}</button></div>
      <form className="wallet-action-card" onSubmit={withdraw}><h4><ArrowUpFromLine size={17}/> Withdraw funds</h4><p>Minimum ₦1,000. Requests are reviewed before payout.</p><label>Amount (₦)<input type="number" min="1000" max="5000000" step="1" value={withdrawAmount} onChange={e=>setWithdrawAmount(e.target.value)} placeholder="Withdrawal amount"/></label><label>Bank code<input required value={bankCode} onChange={e=>setBankCode(e.target.value)} placeholder="Flutterwave bank code"/></label><label>Account number<input required inputMode="numeric" maxLength={10} value={accountNumber} onChange={e=>setAccountNumber(e.target.value)} placeholder="10-digit account number"/></label><label>Account name<input required value={accountName} onChange={e=>setAccountName(e.target.value)} placeholder="Name on bank account"/></label><button className="button" disabled={busy}>Request withdrawal</button></form>
    </div>
    <h4>Recent transactions</h4>{transactions.length===0?<p className="auth-footnote">Your wallet transactions will appear here.</p>:<div className="wallet-transactions">{transactions.map(tx=><div key={tx.id}><span><b>{tx.type.replaceAll("_"," ")}</b><small>{tx.status} · {tx.createdAt?new Date(tx.createdAt).toLocaleString():"Just now"}</small></span><strong className={tx.amountMinor<0?"wallet-negative":"wallet-positive"}>{tx.amountMinor<0?"−":"+"}{money(Math.abs(tx.amountMinor))}</strong></div>)}</div>}
    {isAdmin&&<div className="wallet-admin"><h4>Withdrawal approvals · {withdrawals.length}</h4>{withdrawals.length===0?<p className="auth-footnote">No withdrawals awaiting review.</p>:withdrawals.map(item=><article key={item.id}><div><b>{money(item.amountMinor)}</b><small>{item.accountName} · {item.accountNumber} · {item.status}</small><small>User: {item.uid}</small></div><div>{item.status==="pending"&&<button disabled={busy} onClick={()=>review(item.id,"approve")}>Approve</button>}{item.status==="processing"&&<button disabled={busy} onClick={()=>review(item.id,"paid")}>Mark paid</button>}<button disabled={busy} onClick={()=>review(item.id,"reject")}>Reject</button></div></article>)}</div>}
  </section>;
}
