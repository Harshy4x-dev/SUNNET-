import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices, methodNotAllowed } from "../../server/admin.js";

type PaymentMethod = "wallet" | "cash_on_delivery" | "bank_transfer";
const parseBody = (value:unknown):Record<string,unknown>|null => {
  try { return (typeof value==="string"?JSON.parse(value):value) as Record<string,unknown>; }
  catch { return null; }
};

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="POST") return methodNotAllowed(res,"POST");
  const header=req.headers.authorization;
  const token=typeof header==="string"&&header.startsWith("Bearer ")?header.slice(7):"";
  if(!token) return res.status(401).json({error:"Sign in to continue to checkout."});
  const body=parseBody(req.body);
  const paymentMethod=String(body?.paymentMethod??"") as PaymentMethod;
  if(!["wallet","cash_on_delivery","bank_transfer"].includes(paymentMethod)) return res.status(400).json({error:"Choose SUNNET Wallet, Cash on Delivery or Bank Transfer."});
  const bankDetails={
    bankName:process.env.SUNNET_BANK_NAME??"",
    accountName:process.env.SUNNET_BANK_ACCOUNT_NAME??"",
    accountNumber:process.env.SUNNET_BANK_ACCOUNT_NUMBER??"",
    instructions:process.env.SUNNET_BANK_INSTRUCTIONS??"Use the SUNNET payment reference as your transfer narration."
  };
  if(paymentMethod==="bank_transfer"&&(!bankDetails.bankName||!bankDetails.accountName||!/^\d{10}$/.test(bankDetails.accountNumber))) {
    return res.status(503).json({error:"SUNNET bank transfer details have not been configured yet. Choose another payment method for now."});
  }
  try {
    const {auth,db}=adminServices();
    const buyer=await auth.verifyIdToken(token,true);
    if(buyer.email_verified!==true||!buyer.email) return res.status(403).json({error:"Verify your email before checkout."});
    const buyerRef=db.collection("users").doc(buyer.uid);
    const buyerProfile=await buyerRef.get();
    if(!buyerProfile.exists||buyerProfile.data()?.status!=="active") return res.status(403).json({error:"Your SUNNET account is not active."});
    const buyerCountry=String(buyerProfile.data()?.countryCode??"NG");
    const cartRef=db.collection("carts").doc(buyer.uid);
    const cartSnapshot=await cartRef.collection("items").get();
    if(cartSnapshot.empty||cartSnapshot.size>20) return res.status(400).json({error:"Your cart must contain between 1 and 20 products."});

    const items:Array<{listingId:string;sellerUid:string;title:string;quantity:number;unitPriceMinor:number;subtotalMinor:number;sellerCommissionMinor:number;orderId:string}>=[];
    let currency="NGN";
    for(const cartItem of cartSnapshot.docs) {
      const quantity=Number(cartItem.data().quantity);
      const listing=await db.collection("listings").doc(cartItem.id).get();
      const data=listing.data();
      if(!listing.exists||data?.status!=="active"||!Number.isSafeInteger(quantity)||quantity<1||quantity>Number(data.inventoryCount??0)) return res.status(409).json({error:"A product in your cart is unavailable or has insufficient stock. Refresh your cart and try again."});
      if(String(data.sellerUid??"")===buyer.uid) return res.status(409).json({error:"You cannot purchase your own listing."});
      const listingCountry=String(data.countryCode??"NG");
      const itemCurrency=String(data.price?.currency??"NGN");
      if(listingCountry!==buyerCountry) return res.status(409).json({error:"Your cart contains a product from another country. Change your marketplace country or remove that item."});
      if(itemCurrency!=="NGN") return res.status(409).json({error:"SUNNET checkout currently supports NGN orders only. International payments are being prepared."});
      if(currency!==itemCurrency) return res.status(409).json({error:"Your cart must contain products priced in one currency."});
      const unitPriceMinor=Number(data.price?.amountMinor);
      const subtotalMinor=unitPriceMinor*quantity;
      if(!Number.isSafeInteger(unitPriceMinor)||unitPriceMinor<1||!Number.isSafeInteger(subtotalMinor)) return res.status(409).json({error:"A product has an invalid price and cannot be checked out."});
      items.push({listingId:listing.id,sellerUid:String(data.sellerUid),title:String(data.title),quantity,unitPriceMinor,subtotalMinor,sellerCommissionMinor:Math.round(subtotalMinor*.02),orderId:db.collection("orders").doc().id});
    }
    const subtotalMinor=items.reduce((sum,item)=>sum+item.subtotalMinor,0);
    const buyerFeeMinor=Math.round(subtotalMinor*.01);
    const totalMinor=subtotalMinor+buyerFeeMinor;
    if(!Number.isSafeInteger(totalMinor)||totalMinor<1) return res.status(400).json({error:"The checkout total is invalid."});
    const txRef=`SUNNET-${buyer.uid.slice(0,8)}-${crypto.randomUUID()}`;
    const sessionRef=db.collection("checkoutSessions").doc(txRef);
    const orderRefs=items.map(item=>db.collection("orders").doc(item.orderId));
    const listingRefs=items.map(item=>db.collection("listings").doc(item.listingId));
    const sellerUids=[...new Set(items.map(item=>item.sellerUid))];
    const sellerWalletRefs=sellerUids.map(uid=>db.collection("wallets").doc(uid));
    const buyerWalletRef=db.collection("wallets").doc(buyer.uid);

    await db.runTransaction(async transaction=>{
      const listingSnapshots=await Promise.all(listingRefs.map(ref=>transaction.get(ref)));
      const buyerWallet=paymentMethod==="wallet"?await transaction.get(buyerWalletRef):null;
      const sellerWallets=paymentMethod==="wallet"?await Promise.all(sellerWalletRefs.map(ref=>transaction.get(ref))):[];
      if(paymentMethod==="wallet") {
        const available=Number(buyerWallet?.data()?.availableMinor??buyerWallet?.data()?.balanceMinor??0);
        if(!buyerWallet?.exists||available<totalMinor) throw new Error("Your SUNNET Wallet balance is insufficient. Fund your wallet or choose another payment method.");
      }
      for(let i=0;i<items.length;i++) {
        const snapshot=listingSnapshots[i],item=items[i];
        if(!snapshot.exists||snapshot.data()?.status!=="active"||Number(snapshot.data()?.inventoryCount??0)<item.quantity) throw new Error("A product's available stock changed. Refresh your cart and try again.");
      }
      const now=FieldValue.serverTimestamp();
      const sessionStatus=paymentMethod==="wallet"?"paid":paymentMethod==="cash_on_delivery"?"cash_due":"transfer_pending";
      transaction.create(sessionRef,{txRef,buyerUid:buyer.uid,buyerEmail:buyer.email,items,subtotalMinor,buyerFeeMinor,totalMinor,currency,countryCode:buyerCountry,paymentMethod,status:sessionStatus,createdAt:now,updatedAt:now,...(paymentMethod==="bank_transfer"?{bankTransferDetails:bankDetails}:{})});
      for(let i=0;i<items.length;i++) {
        const item=items[i];
        const listingData=listingSnapshots[i].data()!;
        const remaining=Number(listingData.inventoryCount)-item.quantity;
        transaction.update(listingRefs[i],{inventoryCount:remaining,status:remaining===0?"sold":"active",updatedAt:now});
        const paid=paymentMethod==="wallet";
        const orderStatus=paymentMethod==="cash_on_delivery"?"processing":paid?"paid":"awaiting_payment";
        const paymentStatus=paid?"successful":paymentMethod==="cash_on_delivery"?"cash_due":"transfer_pending";
        transaction.create(orderRefs[i],{
          buyerUid:buyer.uid,sellerUid:item.sellerUid,listingId:item.listingId,title:item.title,quantity:item.quantity,
          itemSubtotal:{amountMinor:item.subtotalMinor,currency},
          buyerServiceFee:{amountMinor:Math.round(item.subtotalMinor*.01),currency},
          sellerCommission:{amountMinor:item.sellerCommissionMinor,currency},
          totalDue:{amountMinor:item.subtotalMinor+Math.round(item.subtotalMinor*.01),currency},
          checkoutRef:txRef,status:orderStatus,paymentStatus,paymentMethod,countryCode:buyerCountry,
          ...(paymentMethod==="cash_on_delivery"?{paymentDueOnDelivery:true}:{}),
          ...(paid?{paidAt:now}:{}),createdAt:now,updatedAt:now
        });
      }
      if(paymentMethod==="wallet") {
        const balance=Number(buyerWallet?.data()?.balanceMinor??0);
        const available=Number(buyerWallet?.data()?.availableMinor??balance);
        transaction.update(buyerWalletRef,{balanceMinor:balance-totalMinor,availableMinor:available-totalMinor,updatedAt:now});
        transaction.create(db.collection("walletTransactions").doc(`BUY-${txRef}`),{uid:buyer.uid,type:"purchase",amountMinor:-totalMinor,currency,status:"successful",reference:txRef,createdAt:now});
        for(let i=0;i<sellerUids.length;i++) {
          const uid=sellerUids[i],wallet=sellerWallets[i],earnings=items.filter(item=>item.sellerUid===uid).reduce((sum,item)=>sum+item.subtotalMinor-item.sellerCommissionMinor,0);
          const balance=Number(wallet.data()?.balanceMinor??0),available=Number(wallet.data()?.availableMinor??balance);
          transaction.set(sellerWalletRefs[i],{uid,currency,balanceMinor:balance+earnings,availableMinor:available+earnings,reservedMinor:Number(wallet.data()?.reservedMinor??0),updatedAt:now},{merge:true});
          transaction.create(db.collection("walletTransactions").doc(`SALE-${txRef}-${uid}`),{uid,type:"sale_earning",amountMinor:earnings,currency,status:"successful",reference:txRef,createdAt:now});
        }
      }
      for(const item of items) transaction.delete(cartRef.collection("items").doc(item.listingId));
    });
    if(paymentMethod==="bank_transfer") return res.status(200).json({success:true,paymentMethod,txRef,totalMinor,currency,bankDetails,message:"Transfer the exact amount and use the payment reference in your narration. Your order will be confirmed after SUNNET verifies the transfer."});
    if(paymentMethod==="cash_on_delivery") return res.status(200).json({success:true,paymentMethod,txRef,totalMinor,currency,message:"Your order has been placed. Pay the seller when your order is delivered."});
    return res.status(200).json({success:true,paymentMethod,txRef,totalMinor,currency,message:"Payment completed from your SUNNET Wallet. Your order is confirmed."});
  } catch(error) {
    const message=error instanceof Error?error.message:"Checkout could not be completed.";
    const expected=/insufficient|changed|stock|another country|NGN|currency|invalid|active/.test(message);
    return res.status(expected?409:500).json({error:message});
  }
}
