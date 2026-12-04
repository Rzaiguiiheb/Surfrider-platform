import { useState,type FormEvent } from 'react';
import { authConfigured,signIn,signOut,type LocalProfile } from './session';
export default function Account({profile,online,onBeforeSignOut}:{profile:LocalProfile|null;online:boolean;onBeforeSignOut?:(accountId:string)=>Promise<void>}) {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[remember,setRemember]=useState(Boolean(profile));
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy||!online)return;setBusy(true);setMessage('');
    try{await signIn(email.trim(),password,remember);setEmail('');setPassword('');}catch{setMessage('Sign-in failed. Check credentials and connection.');}finally{setBusy(false);}
  }
  async function logout(){setBusy(true);setMessage('');try{const id=profile?.accountId;try{await signOut();}finally{if(id)await onBeforeSignOut?.(id);}}catch{setMessage('Local access ended; provider sign-out or cache cleanup could not be confirmed.');}finally{setBusy(false);}}
  return <section className="panel account" aria-labelledby="account-title"><h2 id="account-title">Reporter account</h2>
    {profile&&<><p>{profile.authenticated?'Signed in for this session.':'Local-only profile — not authenticated. Reconnect and sign in to send reports.'}</p><button className="secondary" disabled={busy} onClick={()=>void logout()}>Sign out / lock local profile</button></>}
    {!profile?.authenticated&&(authConfigured?<form onSubmit={submit}><div className="field-row"><label>Email<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button disabled={busy||!online}>{busy?'Signing in…':'Sign in'}</button></div><label className="check-line"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Keep local profile across reloads in this tab (private device only)</label><p className="muted">Local-only access is not authentication or encryption. Anyone with access to this browser profile may inspect local data. Never enable on a shared device; sign out to lock the UI.</p></form>:<p className="muted">Account sign-in is not configured.</p>)}
    <p role="status">{message}</p></section>;
}
