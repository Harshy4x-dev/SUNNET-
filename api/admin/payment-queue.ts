import type { VercelRequest,VercelResponse } from "@vercel/node";
import { requireSunnetAdmin,methodNotAllowed } from "../../server/admin";

export default async function handler(req:VercelRequest,res:VercelResponse){
 if(req.method!=="GET")return methodNotAllowed(res,"GET");
 const admin=await requireSunnetAdmin(req,res);if(!admin)return;
 try{
  const snapshot=await admin.db.collection("checkoutSessions").orderBy("createdAt","desc").limit(200).get();
  const pending=snapshot.docs.filter(doc=>{
   const data=doc.data();
   return (data.paymentMethod==="bank_transfer"&&data.status==="transfer_pending")||(data.paymentMethod==="cash_on_delivery"&&data.status==="cash_due");
  });
  const payments=await Promise.all(pending.map(async doc=>{
   const data=doc.data();
   const orderSnapshot=await admin.db.collection("orders").where("checkoutRef","==",doc.id).get();
   const orders=orderSnapshot.docs.map(order=>order.data());
   const ready=data.paymentMethod==="bank_transfer"||orders.length>0&&orders.every(order=>order.status==="delivered");
   return ready?{id:doc.id,...data,items:(data.items??[]).map((item:any)=>({title:item.title,quantity:item.quantity})),createdAt:data.createdAt?.toDate?.()?.toISOString?.()??null}:null;
  }));
  return res.status(200).json({payments:payments.filter(Boolean)});
 }catch(error){return res.status(500).json({error:error instanceof Error?error.message:"Could not load payment reviews."});}
}
