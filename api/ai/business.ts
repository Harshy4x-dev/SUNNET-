import type { VercelRequest, VercelResponse } from "@vercel/node";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin";

const parse = (body:unknown):Record<string,unknown> => { try { return (typeof body==="string"?JSON.parse(body):body) as Record<string,unknown>; } catch { return {}; } };

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="POST") return methodNotAllowed(res,"POST");
  const token=typeof req.headers.authorization==="string"&&req.headers.authorization.startsWith("Bearer ")?req.headers.authorization.slice(7):"";
  if(!token) return res.status(401).json({error:"Sign in to use SUNNET AI."});
  const key=process.env.GEMINI_API_KEY;
  if(!key) return res.status(503).json({error:"SUNNET AI is not configured yet. Add GEMINI_API_KEY in Vercel."});
  try {
    const {auth,db}=adminServices();
    const decoded=await auth.verifyIdToken(token,true);
    if(decoded.email_verified!==true) return res.status(403).json({error:"Verify your email to use SUNNET AI."});
    const profile=await db.collection("users").doc(decoded.uid).get();
    if(!profile.exists||profile.data()?.status!=="active"||profile.data()?.role!=="seller"||profile.data()?.sellerVerification!=="verified") return res.status(403).json({error:"SUNNET AI Business Studio is available to verified sellers."});
    const body=parse(req.body);
    const mode=String(body.mode??"");
    const prompt=String(body.prompt??"").trim().slice(0,3000);
    if(!["analysis","marketing","enquiry"].includes(mode)||!prompt) return res.status(400).json({error:"Choose a tool and enter a clear request."});
    const [listings,orders]=await Promise.all([
      db.collection("listings").where("sellerUid","==",decoded.uid).limit(100).get(),
      db.collection("orders").where("sellerUid","==",decoded.uid).limit(100).get()
    ]);
    const listingData=listings.docs.map(d=>{const x=d.data();return {title:x.title,category:x.categoryId,priceNaira:Number(x.price?.amountMinor??0)/100,stock:x.inventoryCount,status:x.status,city:x.city};});
    const orderData=orders.docs.map(d=>{const x=d.data();return {title:x.title,quantity:x.quantity,status:x.status,paymentStatus:x.paymentStatus,subtotalNaira:Number(x.itemSubtotal?.amountMinor??0)/100,createdAt:x.createdAt?.toDate?.()?.toISOString?.()??null};});
    const instructions=mode==="analysis"
      ?"Act as a practical Nigerian SME business analyst. Analyse only the supplied seller data. Calculate totals only from the supplied records, state the sample size and date limitations, distinguish facts from hypotheses, and give actionable recommendations. Never invent missing sales or customer data."
      :mode==="marketing"
      ?"Act as a practical Nigerian ecommerce marketing strategist. Create usable campaigns, product copy, social captions and promotion ideas based on the seller's products and stated goal. Do not promise guaranteed sales or fabricate product claims."
      :"Act as a professional customer-enquiry assistant for a Nigerian online marketplace. Draft a friendly, accurate response to the customer's enquiry using only the supplied listing/order context. Never invent availability, delivery dates, discounts, payment confirmation or policies. If information is missing, clearly flag what the seller must confirm. Include a suggested follow-up question when useful.";
    const context={business:profile.data()?.displayName??"SUNNET seller",products:listingData,recentOrders:orderData};
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="+encodeURIComponent(key),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({systemInstruction:{parts:[{text:instructions}]},contents:[{role:"user",parts:[{text:"Seller data (private; use only for this response): "+JSON.stringify(context)+"\n\nTask: "+prompt}]}],generationConfig:{temperature:0.45,maxOutputTokens:1400}})
    });
    const result=await response.json() as {candidates?:Array<{content?:{parts?:Array<{text?:string}>}}>;error?:{message?:string}};
    if(!response.ok) throw new Error(result.error?.message??"AI service could not complete this request.");
    const answer=result.candidates?.[0]?.content?.parts?.map(p=>p.text??"").join("").trim();
    if(!answer) throw new Error("SUNNET AI returned an empty response.");
    let enquiryId:string|undefined;
    if(mode==="enquiry"){
      const ref=db.collection("sellerEnquiries").doc();
      await ref.create({sellerUid:decoded.uid,question:prompt,aiDraft:answer,status:"needs_review",createdAt:FieldValue.serverTimestamp()});
      enquiryId=ref.id;
    }
    return res.status(200).json({answer,enquiryId,contextCounts:{products:listings.size,orders:orders.size}});
  } catch(error){return res.status(400).json({error:error instanceof Error?error.message:"SUNNET AI request failed."});}
}
