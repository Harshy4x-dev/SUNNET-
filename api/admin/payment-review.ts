import type { VercelRequest,VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { requireSunnetAdmin,methodNotAllowed } from "../../server/admin";

export default async function handler(req:VercelRequest,res:VercelResponse){
 if(req.method!=="POST")return methodNotAllowed(res,"POST");
 const admin=await requireSunnetAdmin(req,res);if(!admin)return;
 try{
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  const txRef=String(body?.txRef??"");
  const action=String(body?.action??"");
  if(!txRef||!["confirm","reject"].includes(action))return res.status(400).json({error:"A valid payment reference and action are required."});
  const sessionRef=admin.db.collection("checkoutSessions").doc(txRef);
  await admin.db.runTransaction(async transaction=>{
   const session=await transaction.get(sessionRef);
   if(!session.exists)throw new Error("Checkout record not found.");
   const data=session.data()!;
   const expectedStatus=data.paymentMethod==="bank_transfer"?"transfer_pending":data.paymentMethod==="cash_on_delivery"?"cash_due":"";
   if(!expectedStatus||data.status!==expectedStatus)throw new Error("This payment is no longer awaiting confirmation.");
   const items=data.items as Array<{orderId:string;listingId:string;sellerUid:string;quantity:number;subtotalMinor:number;sellerCommissionMinor:number}>;
   if(!Array.isArray(items)||!items.length)throw new Error("Checkout items are missing.");
   const orderRefs=items.map(item=>admin.db.collection("orders").doc(item.orderId));
   const listingRefs=items.map(item=>admin.db.collection("listings").doc(item.listingId));
   const sellerUids=[...new Set(items.map(item=>String(item.sellerUid)))];
   const walletRefs=sellerUids.map(uid=>admin.db.collection("wallets").doc(uid));
   const [orders,listings,wallets]=await Promise.all([
    Promise.all(orderRefs.map(ref=>transaction.get(ref))),
    Promise.all(listingRefs.map(ref=>transaction.get(ref))),
    Promise.all(walletRefs.map(ref=>transaction.get(ref)))
   ]);
   if(orders.some(snapshot=>!snapshot.exists)||listings.some(snapshot=>!snapshot.exists))throw new Error("An order or product record is missing.");
   if(action==="confirm"&&data.paymentMethod==="cash_on_delivery"&&orders.some(snapshot=>snapshot.data()?.status!=="delivered"))throw new Error("Cash on delivery can only be confirmed after every item in the order is marked delivered.");
   const now=FieldValue.serverTimestamp();
   if(action==="reject"){
    if(data.paymentMethod==="cash_on_delivery"){
     for(let i=0;i<items.length;i++) transaction.update(orderRefs[i],{paymentStatus:"collection_disputed",paymentReview:"cash_not_confirmed",paymentReviewedBy:admin.uid,paymentReviewedAt:now,updatedAt:now});
     transaction.update(sessionRef,{status:"collection_disputed",paymentReviewedBy:admin.uid,paymentReviewedAt:now,updatedAt:now});
     return;
    }
    for(let i=0;i<items.length;i++){
     const listingData=listings[i].data()!;
     const restored=Number(listingData.inventoryCount??0)+items[i].quantity;
     transaction.update(listingRefs[i],{inventoryCount:restored,status:"active",updatedAt:now});
     transaction.update(orderRefs[i],{status:"cancelled",paymentStatus:"failed",paymentReview:"rejected",paymentReviewedBy:admin.uid,updatedAt:now});
    }
    transaction.update(sessionRef,{status:"rejected",paymentReviewedBy:admin.uid,paymentReviewedAt:now,updatedAt:now});
    return;
   }
   for(let i=0;i<items.length;i++){
    const orderData=orders[i].data()!;
    transaction.update(orderRefs[i],{
     status:data.paymentMethod==="bank_transfer"?"processing":String(orderData.status),
     paymentStatus:"successful",paymentReview:"confirmed",paymentConfirmedBy:admin.uid,paymentConfirmedAt:now,updatedAt:now,
     ...(data.paymentMethod==="cash_on_delivery"?{cashCollectedAt:now}:{paidAt:now})
    });
   }
   for(let i=0;i<sellerUids.length;i++){
    const uid=sellerUids[i],wallet=wallets[i];
    const earnings=items.filter(item=>item.sellerUid===uid).reduce((sum,item)=>sum+Number(item.subtotalMinor)-Number(item.sellerCommissionMinor),0);
    const balance=Number(wallet.data()?.balanceMinor??0),available=Number(wallet.data()?.availableMinor??balance);
    transaction.set(walletRefs[i],{uid,currency:"NGN",balanceMinor:balance+earnings,availableMinor:available+earnings,reservedMinor:Number(wallet.data()?.reservedMinor??0),updatedAt:now},{merge:true});
    transaction.create(admin.db.collection("walletTransactions").doc(`SALE-${txRef}-${uid}`),{uid,type:"sale_earning",amountMinor:earnings,currency:"NGN",status:"successful",reference:txRef,createdAt:now});
   }
   transaction.update(sessionRef,{status:"paid",paymentReviewedBy:admin.uid,paymentReviewedAt:now,updatedAt:now});
  });
  return res.status(200).json({success:true,txRef,action});
 }catch(error){return res.status(409).json({error:error instanceof Error?error.message:"Payment review failed."});}
}
