import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { X, Clapperboard } from "lucide-react";
import Board from "./Board";
import { supabase } from "./supabase";

type Mode = "signin"|"signup"|"forgot"|"recovery";
function redirectUrl(){return window.location.origin+window.location.pathname}
export default function App(){
  const [session,setSession]=useState<Session|null>(null);
  const [authOpen,setAuthOpen]=useState(false);
  const [mode,setMode]=useState<Mode>("signin");
  const [email,setEmail]=useState("");
  const [name,setName]=useState("");
  const [password,setPassword]=useState("");
  const [authError,setAuthError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!supabase)return;
    const {data}=supabase.auth.onAuthStateChange((event,s)=>{
      setSession(s);
      if(event==="PASSWORD_RECOVERY"){
        setMode("recovery");setPassword("");setAuthOpen(true);
      } else if(event==="SIGNED_OUT") {setAuthOpen(false);setPassword("");}
    });
    return()=>data.subscription.unsubscribe();
  },[]);
  useEffect(()=>{if(authOpen)dialog.current?.showModal();else dialog.current?.close()},[authOpen]);
  function open(){setMode("signin");setMessage("");setAuthError("");setPassword("");setAuthOpen(true)}
  function change(m:Mode){setMode(m);setAuthError("");setMessage("");setPassword("")}
  async function submit(e:React.FormEvent){
    e.preventDefault();setAuthError("");setMessage("");setBusy(true);
    if(!supabase){setAuthError("The app has not been connected to Supabase yet.");setBusy(false);return}
    try{
      if(mode==="signup"){
        const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:name.trim()},emailRedirectTo:redirectUrl()}});
        if(error)throw error;
        if(data.session){setSession(data.session);setAuthOpen(false)}
        else{setMessage("Check your email to confirm your account. After confirming, return here to sign in.");setMode("signin")}
      }else if(mode==="signin"){
        const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
        if(error)throw error;
        setSession(data.session);setAuthOpen(false);
      }else if(mode==="forgot"){
        const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:redirectUrl()});
        if(error)throw error;
        setMessage("If an account exists for this email, a password reset link will be sent.");
      }else{
        const {error}=await supabase.auth.updateUser({password});
        if(error)throw error;
        setMessage("Password updated.");setAuthOpen(false);
      }
      setPassword("");
    }catch(e){setAuthError(e&&typeof e==="object"&&"message"in e?String(e.message):"Something went wrong.")}
    finally{setBusy(false)}
  }
  async function signOut(){if(supabase){const {error}=await supabase.auth.signOut();if(error){setAuthError(error.message);setAuthOpen(true)}else setSession(null)}}
  const userName=typeof session?.user.user_metadata?.display_name==="string"?session.user.user_metadata.display_name:"";
  return <>
    {!supabase&&<div className="configuration-notice" role="status">Supabase setup is required. Add the project URL and publishable key to the deployment environment.</div>}
    <Board userName={userName} signedIn={!!session} onSignIn={open} onSignOut={signOut}/>
    <dialog ref={dialog} className="modal auth-modal" onCancel={e=>{e.preventDefault();if(!busy)setAuthOpen(false)}} onClick={e=>{if(e.target===dialog.current&&!busy)setAuthOpen(false)}}>
      <form className="modal-form" onSubmit={submit}>
        <div className="modal-heading"><div><div className="auth-brand"><span className="brand-mark"><Clapperboard size={25}/></span> MMR STUDIOS</div><h2>{mode==="signup"?"Create your account":mode==="forgot"?"Reset your password":mode==="recovery"?"Choose a new password":"Sign in to contribute"}</h2><p>{mode==="signup"?"Join the creative workspace.":mode==="forgot"?"We'll email you a reset link.":mode==="recovery"?"Enter your new password.":"Add ideas and manage your submissions."}</p></div><button type="button" onClick={()=>setAuthOpen(false)} className="icon-btn" disabled={busy} aria-label="Close"><X size={22}/></button></div>
        {mode==="signup"&&<label>Your name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required autoComplete="name" placeholder="Your name"/></label>}
        {mode!=="recovery"&&<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com"/></label>}
        {mode!=="forgot"&&<label>{mode==="recovery"?"New password":"Password"}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={mode==="signin"?1:8} required autoComplete={mode==="signin"?"current-password":"new-password"} placeholder={mode==="signin"?"Password":"At least 8 characters"}/></label>}
        {authError&&<div className="error" role="alert">{authError}</div>}
        {message&&<div className="auth-message" role="status">{message}</div>}
        <button type="submit" className="primary" disabled={busy||!supabase}>{busy?"Please wait…":mode==="signup"?"Create account":mode==="forgot"?"Send reset email":mode==="recovery"?"Update password":"Sign in"}</button>
        {mode==="signin"&&<div className="auth-links"><button type="button" onClick={()=>change("signup")}>Create an account</button><button type="button" onClick={()=>change("forgot")}>Forgot password?</button></div>}
        {(mode==="signup"||mode==="forgot")&&<div className="auth-links"><button type="button" onClick={()=>change("signin")}>Back to sign in</button></div>}
      </form>
    </dialog>
  </>
}
