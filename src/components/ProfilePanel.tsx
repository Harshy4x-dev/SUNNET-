import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { User } from "firebase/auth";
import { updateProfile } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Camera, Save, UserRound } from "lucide-react";
import { db } from "../lib/firebase";
import { ensureUserProfile } from "../lib/profiles";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

export default function ProfilePanel({ user }: { user: User }) {
  const [name,setName]=useState(user.displayName ?? "");
  const [phone,setPhone]=useState("");
  const [photo,setPhoto]=useState(user.photoURL ?? "");
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    const firestore = db;
    if(!firestore)return;
    if(!user.emailVerified){setError("Verify your email before opening your SUNNET profile.");return;}
    ensureUserProfile(user).then(()=>getDoc(doc(firestore,"users",user.uid))).then(snapshot=>{
      if(!active||!snapshot.exists())return;
      const data=snapshot.data();
      setName(String(data.displayName ?? user.displayName ?? ""));
      setPhone(String(data.phoneNumber ?? ""));
      setPhoto(String(data.photoURL ?? user.photoURL ?? ""));
    }).catch((cause:unknown)=>{if(active)setError(cause instanceof Error?`Profile could not load: ${cause.message}`:"Your profile details could not be loaded. Please try again.");});
    return ()=>{active=false;};
  },[user]);
  const choosePhoto=(event:ChangeEvent<HTMLInputElement>)=>{
    const selected=event.target.files?.[0]??null;
    setError("");setMessage("");
    if(!selected){setFile(null);return;}
    if(!["image/jpeg","image/png","image/webp"].includes(selected.type)){setError("Choose a JPG, PNG or WebP image.");event.target.value="";return;}
    if(selected.size>MAX_PHOTO_BYTES){setError("Your profile photo must be 3 MB or smaller.");event.target.value="";return;}
    setFile(selected);
  };
  const uploadProfilePhoto=async(selected:File)=>{
    const dataUrl=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error("Could not read the selected photo."));
      reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Could not read the selected photo."));
      reader.readAsDataURL(selected);
    });
    const token=await user.getIdToken();
    const response=await fetch("/api/profile-photo-upload",{
      method:"POST",
      headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},
      body:JSON.stringify({dataUrl})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Profile photo upload failed. Please try again.");
    if(typeof result.secureUrl!=="string")throw new Error("The photo service did not return a valid image URL.");
    return result.secureUrl as string;
  };
  const save=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      if(!db)throw new Error("SUNNET profile database is not configured.");
      if(!user.emailVerified)throw new Error("Verify your email before saving your profile.");
      await ensureUserProfile(user);
      const cleanName=name.trim();
      const cleanPhone=phone.trim();
      if(cleanName.length<2||cleanName.length>80)throw new Error("Your full name must be between 2 and 80 characters.");
      if(cleanPhone.length>24)throw new Error("Your phone number must be 24 characters or fewer.");
      let nextPhoto=photo;
      if(file)nextPhoto=await uploadProfilePhoto(file);
      await updateDoc(doc(db,"users",user.uid),{displayName:cleanName,phoneNumber:cleanPhone,photoURL:nextPhoto,updatedAt:serverTimestamp()});
      await updateProfile(user,{displayName:cleanName,photoURL:nextPhoto||null});
      setPhoto(nextPhoto);setFile(null);setMessage("Your SUNNET profile has been updated.");
    }catch(e){setError(e instanceof Error?e.message:"Could not save your profile.");}
    finally{setBusy(false);}
  };
  if(!user.emailVerified)return <section className="sunnet-profile"><div className="auth-message">Verify your email address before accessing profile settings. Sign in again after verification to continue.</div></section>;
  return <section className="sunnet-profile">
    <div className="sunnet-profile-heading"><div><div className="eyebrow">YOUR DETAILS</div><h3>My profile</h3><p>Keep your account information up to date.</p></div><div className="profile-avatar">{photo?<img src={photo} alt="Your profile"/>:<UserRound size={30}/>}</div></div>
    {message&&<div className="auth-message">{message}</div>}{error&&<div className="auth-error" role="alert">{error}</div>}
    <form className="auth-form" onSubmit={save}>
      <label>Full name<input required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label>
      <label>Email address<input value={user.email??""} readOnly disabled/></label>
      <label>Phone number<input type="tel" maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="e.g. 08012345678" autoComplete="tel"/></label>
      <label className="profile-photo-picker"><span><Camera size={16}/> Profile photo</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/><small>JPG, PNG or WebP · Maximum 3 MB</small></label>
      <button className="button auth-submit" disabled={busy}>{busy?"Saving profile…":<><Save size={16}/> Save profile</>}</button>
    </form>
  </section>;
}
