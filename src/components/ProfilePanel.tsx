import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { User } from "firebase/auth";
import { updateProfile } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { Camera, Save, UserRound } from "lucide-react";
import { db, storage } from "../lib/firebase";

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
    if(!db)return;
    getDoc(doc(db,"users",user.uid)).then(snapshot=>{
      if(!active||!snapshot.exists())return;
      const data=snapshot.data();
      setName(String(data.displayName ?? user.displayName ?? ""));
      setPhone(String(data.phoneNumber ?? ""));
      setPhoto(String(data.photoURL ?? user.photoURL ?? ""));
    }).catch(()=>{if(active)setError("Your profile details could not be loaded.");});
    return ()=>{active=false;};
  },[user]);
  const choosePhoto=(event:ChangeEvent<HTMLInputElement>)=>{
    const selected=event.target.files?.[0]??null;
    setError("");setMessage("");
    if(!selected){setFile(null);return;}
    if(!["image/jpeg","image/png","image/webp"].includes(selected.type)){setError("Choose a JPG, PNG or WebP image.");event.target.value="";return;}
    if(selected.size>3*1024*1024){setError("Your profile photo must be 3 MB or smaller.");event.target.value="";return;}
    setFile(selected);
  };
  const save=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      if(!db||!storage)throw new Error("SUNNET profile storage is not configured.");
      const cleanName=name.trim();
      if(cleanName.length<2)throw new Error("Enter your full name.");
      let nextPhoto=photo;
      if(file){
        const extension=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
        const photoRef=ref(storage,`profile-photos/${user.uid}/avatar.${extension}`);
        await uploadBytes(photoRef,file,{contentType:file.type,cacheControl:"public,max-age=3600"});
        nextPhoto=await getDownloadURL(photoRef);
      }
      await updateDoc(doc(db,"users",user.uid),{displayName:cleanName,phoneNumber:phone.trim(),photoURL:nextPhoto,updatedAt:serverTimestamp()});
      await updateProfile(user,{displayName:cleanName,photoURL:nextPhoto||null});
      setPhoto(nextPhoto);setFile(null);setMessage("Your SUNNET profile has been updated.");
    }catch(e){setError(e instanceof Error?e.message:"Could not save your profile.");}
    finally{setBusy(false);}
  };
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
