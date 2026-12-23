import type { VercelRequest,VercelResponse } from "@vercel/node";
import { requireSunnetAdmin,methodNotAllowed } from "../../server/admin";

export default async function handler(req:VercelRequest,res:VercelResponse){
 if(req.method!=="GET")return methodNotAllowed(res,"GET");
 const admin=await requireSunnetAdmin(req,res);if(!admin)return;
 try{
  const snapshot=await admin.db.collection("orders").orderBy("createdAt","desc").limit(100).get();
  const orders=snapshot.docs.map(doc=>{
   const data=doc.data();
   return {id:doc.id,buyerUid:data.buyerUid,sellerUid:data.sellerUid,title:data.title,quantity:data.quantity,status:data.status,paymentStatus:data.paymentStatus,paymentMethod:data.paymentMethod??"unknown",totalDue:data.totalDue??null,createdAt:data.createdAt?.toDate?.()?.toISOString?.()??null};
  });
  return res.status(200).json({orders});
 }catch(error){return res.status(500).json({error:error instanceof Error?error.message:"Could not load marketplace orders."});}
}
