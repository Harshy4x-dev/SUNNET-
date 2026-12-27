import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices,methodNotAllowed } from "../../server/admin.js";
const packages:Record<number,number>={1:500,3:1200,7:2500,14:4000,30:6500};
export default async function handler(req:VercelRequest,res:VercelResponse){
 const h=req.headers.authorization||"",token=typeof h==="string"&&h.startsWith("Bearer ")?h.slice(7):"";
 if(!token)return res.status(401).json({error:"Sign in to manage campaigns."});
 try{
  const {auth,db}=adminServices();const user=await auth.verifyIdToken(token,true);
  if(user.email_verified!==true)return res.status(403).json({error:"Verify your email first."});
  const profile=await db.collection("users").doc(user.uid).get();const p=profile.data()||{};
  if(p.sellerVerification!=="verified"||p.status!=="active")return res.status(403).json({error:"Verified active sellers only."});
  if(req.method==="GET"){const snap=await db.collection("adCampaigns").where("sellerUid","==",user.uid).limit(50).get();return res.status(200).json({campaigns:snap.docs.map(d=>({id:d.id,...d.data()}))});}
  if(req.method!=="POST")return methodNotAllowed(res,"GET, POST");
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body||{};
  const listingId=String(body.listingId||""),days=Number(body.days);
  if(!listingId||!packages[days])return res.status(400).json({error:"Choose a product and a valid campaign duration."});
  const listing=await db.collection("listings").doc(listingId).get();
  if(!listing.exists||listing.data()?.sellerUid!==user.uid||listing.data()?.status!=="approved")return res.status(400).json({error:"Choose one of your approved products."});
  const now=Date.now(),ref=db.collection("adCampaigns").doc();
  await ref.set({sellerUid:user.uid,listingId,productTitle:listing.data()?.title||"",days,priceNaira:packages[days],status:"pending_payment",createdAt:FieldValue.serverTimestamp(),startsAt:null,endsAt:null,impressions:0,clicks:0,orders:0});
  return res.status(201).json({campaign:{id:ref.id,days,priceNaira:packages[days],status:"pending_payment"},message:"Campaign request created. Payment activation will be connected next."});
 }catch(e){return res.status(400).json({error:e instanceof Error?e.message:"Campaign request failed."});}
}