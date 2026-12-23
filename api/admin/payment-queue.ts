import type { VercelRequest,VercelResponse } from "@vercel/node";
import { requireSunnetAdmin,methodNotAllowed } from "../../server/admin";

export default async function handler(req:VercelRequest,res:VercelResponse){
 if(req.method!=="GET")return methodNotAllowed(res,"GET");
 const admin=await requireSunnetAdmin(req,res);if(!admin)return;
 try{
  const snapshot=await admin.db.collection("checkoutSessions").orderBy("createdAt","desc").limit(200).get();
  const payments=snapshot.docs.map(doc=>({id:doc.id,...doc.data(),createdAt:doc.data().createdAt?.toDate?.()?.toISOString?.()??null}))
   .filter((item:any)=>(item.paymentMethod==="bank_transfer"&&item.status==="transfer_pending")||(item.paymentMethod==="cash_on_delivery"&&item.status==="cash_due"));
  return res.status(200).json({payments});
 }catch(error){return res.status(500).json({error:error instanceof Error?error.message:"Could not load payment reviews."});}
}
