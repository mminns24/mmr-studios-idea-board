import { supabase } from "./supabase";
import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Film, Smile, Shapes, Plus, Search, CalendarDays, LayoutGrid, Play, Lightbulb, X, Pencil, Trash2, ChevronDown, RefreshCw, Check, Clock, SlidersHorizontal } from "lucide-react";

const categories = [
  {id:"video",label:"MMR Video",color:"#83b9ff",icon:Clapperboard},
  {id:"movie",label:"Movie Idea",color:"#c0a1ff",icon:Film},
  {id:"meme",label:"Meme Idea",color:"#ffd479",icon:Smile},
  {id:"other",label:"Other",color:"#64daba",icon:Shapes},
] as const;
type Category=typeof categories[number]["id"];
type Status="idea"|"working";
type Idea={id:string;title:string;description:string;category:Category;status:Status;dueDate:string|null;author:string;createdAt:string;updatedAt:string;canEdit:boolean};
type FormData={title:string;description:string;category:Category;status:Status;dueDate:string;author:string};
const categoryOf=(id:Category)=>categories.find(c=>c.id===id) || categories[3];
const blank=(author:string,category:Category="video",status:Status="idea"):FormData=>({title:"",description:"",category,status,dueDate:"",author});
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function formatDate(s:string){return new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:s.slice(0,4)===today().slice(0,4)?undefined:"numeric"})}
function initial(name:string){return name.trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join("")||"M"}
async function request<T=unknown>(method:string,body?:unknown,id?:string):Promise<T>{
  if(!supabase)throw new Error("Connect this app to Supabase to load and save ideas.");
  let result;
  if(method==="GET")result=await supabase.rpc("mmr_get_board");
  else if(method==="DELETE")result=await supabase.rpc("mmr_delete_idea",{p_id:id});
  else {
    const data=body as FormData & {id?:string};
    result=await supabase.rpc("mmr_save_idea",{
      p_id:data.id||null,p_title:data.title,p_description:data.description,
      p_category:data.category,p_status:data.status,p_due_date:data.dueDate||null,p_author:data.author
    });
  }
  if(result.error)throw new Error(result.error.message);
  return result.data as T;
}
export default function Board({userName,signedIn,onSignIn,onSignOut}:{userName:string;signedIn:boolean;onSignIn:()=>void;onSignOut:()=>void}){
  const [ideas,setIdeas]=useState<Idea[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [toast,setToast]=useState("");
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState<Category|"all">("all");
  const [view,setView]=useState<"all"|"working"|"idea">("all");
  const [sort,setSort]=useState("newest");
  const [form,setForm]=useState<FormData>(blank(userName));
  const [editing,setEditing]=useState<string|null>(null);
  const [modal,setModal]=useState(false);
  const [busy,setBusy]=useState(false);
  const [formError,setFormError]=useState("");
  const [deleting,setDeleting]=useState<Idea|null>(null);
  const [refreshing,setRefreshing]=useState(false);
  const titleInput=useRef<HTMLInputElement>(null);
  const modalRef=useRef<HTMLDialogElement>(null);
  const deleteRef=useRef<HTMLDialogElement>(null);
  async function refresh(silent=false){
    if(!silent)setRefreshing(true);
    try{const data=await request<Idea[]>("GET");setIdeas(data);setError("")}
    catch(e){setError(e instanceof Error?e.message:"Couldn't load ideas.")}
    finally{setLoading(false);setRefreshing(false)}
  }
  useEffect(()=>{refresh();const onFocus=()=>refresh(true);window.addEventListener("focus",onFocus);const timer=setInterval(()=>refresh(true),30000);return()=>{clearInterval(timer);window.removeEventListener("focus",onFocus)}},[signedIn]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(""),3500);return()=>clearTimeout(t)}},[toast]);
  useEffect(()=>{if(modal){modalRef.current?.showModal();titleInput.current?.focus()}else modalRef.current?.close()},[modal]);
  useEffect(()=>{if(deleting)deleteRef.current?.showModal();else deleteRef.current?.close()},[deleting]);
  const active=ideas.filter(i=>i.status==="working");
  const backlog=ideas.filter(i=>i.status==="idea");
  const dueCount=ideas.filter(i=>i.dueDate && i.dueDate<=today()).length;
  const filtered=useMemo(()=>{
    let result=ideas.filter(i=>(filter==="all"||i.category===filter)&&(!query.trim()||[i.title,i.description,i.author,categoryOf(i.category).label].join(" ").toLowerCase().includes(query.toLowerCase().trim())));
    return result.sort((a,b)=>sort==="due"?((a.dueDate||"9999").localeCompare(b.dueDate||"9999")||b.createdAt.localeCompare(a.createdAt)):sort==="title"?a.title.localeCompare(b.title):b.createdAt.localeCompare(a.createdAt));
  },[ideas,filter,query,sort]);
  const visibleActive=filtered.filter(i=>i.status==="working");
  const visibleBacklog=filtered.filter(i=>i.status==="idea");
  function openNew(category:Category=filter==="all"?"video":filter,status:Status=view==="working"?"working":"idea"){
    setForm(blank(userName,category,status));setEditing(null);setFormError("");setModal(true)
  }
  function openEdit(i:Idea){
    setForm({title:i.title,description:i.description,category:i.category,status:i.status,dueDate:i.dueDate||"",author:i.author});setEditing(i.id);setFormError("");setModal(true)
  }
  async function save(e:React.FormEvent){
    e.preventDefault();setBusy(true);setFormError("");
    try { const saved=await request<Idea>(editing?"PATCH":"POST",{...form,...(editing?{id:editing}:{})});setIdeas(prev=>editing?prev.map(i=>i.id===saved.id?saved:i):[saved,...prev]);setModal(false);setToast(editing?"Idea updated":"Idea added to the board"); }
    catch(e){setFormError(e instanceof Error?e.message:"Could not save idea.")}
    finally{setBusy(false)}
  }
  async function move(i:Idea){
    setBusy(true);
    try{const saved=await request<Idea>("PATCH",{...i,status:i.status==="idea"?"working":"idea"});setIdeas(prev=>prev.map(x=>x.id===i.id?saved:x));setToast(saved.status==="working"?"Moved to Currently Working On":"Moved to idea backlog")}
    catch(e){setToast(e instanceof Error?e.message:"Couldn't move idea.")}
    finally{setBusy(false)}
  }
  async function remove(){
    if(!deleting)return;
    setBusy(true);
    try{await request("DELETE",undefined,deleting.id);setIdeas(prev=>prev.filter(i=>i.id!==deleting.id));setDeleting(null);setToast("Idea deleted")}
    catch(e){setToast(e instanceof Error?e.message:"Couldn't delete idea.")}
    finally{setBusy(false)}
  }
  function IdeaCard({item}:{item:Idea}){
    const cat=categoryOf(item.category), Icon=cat.icon;
    const late=item.dueDate&&item.dueDate<today(), dueToday=item.dueDate===today();
    return <article className="idea-card" style={{"--category":cat.color} as React.CSSProperties}>
      <div className="card-top"><span className="tag"><Icon size={13}/>{cat.label}</span>{item.canEdit&&<button className="icon-btn" aria-label={"Edit "+item.title} onClick={()=>openEdit(item)}><Pencil size={15}/></button>}</div>
      {item.canEdit?<button className="card-title" onClick={()=>openEdit(item)}>{item.title}</button>:<div className="card-title">{item.title}</div>}
      {item.description&&<p className={"description "+(!item.canEdit?"public-description":"")}>{item.description}</p>}
      <div className="card-meta">
        <span className="author"><span className="avatar small">{initial(item.author)}</span><span>{item.author}</span></span>
        {item.dueDate&&<span className={"due "+(late?"late":dueToday?"today":"")}><CalendarDays size={14}/>{late?"Overdue · ":dueToday?"Today · ":""}{formatDate(item.dueDate)}</span>}
      </div>
      {item.canEdit&&<div className="card-actions"><button onClick={()=>move(item)} disabled={busy} className="move-btn">{item.status==="idea"?<Play size={14}/>:<Lightbulb size={14}/>} {item.status==="idea"?"Start working":"Move to ideas"}</button><button onClick={()=>setDeleting(item)} aria-label={"Delete "+item.title} className="icon-btn danger"><Trash2 size={15}/></button></div>}
    </article>
  }
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Clapperboard size={25} strokeWidth={2.4}/></div><div><div className="brand-name">MMR<span> STUDIOS</span></div><div className="brand-sub">Creative workspace</div></div></div>
      <nav aria-label="Board views">
        <div className="nav-label">WORKSPACE</div>
        <button className={"nav-item "+(view==="all"?"selected":"")} onClick={()=>{setView("all");setFilter("all")}}><LayoutGrid size={18}/> Idea board <span>{ideas.length}</span></button>
        <button className={"nav-item "+(view==="working"?"selected":"")} onClick={()=>setView("working")}><Play size={18}/> Working on <span>{active.length}</span></button>
        <button className={"nav-item "+(view==="idea"?"selected":"")} onClick={()=>setView("idea")}><Lightbulb size={18}/> Idea backlog <span>{backlog.length}</span></button>
        <div className="nav-label second-label">CATEGORIES</div>
        {categories.map(c=><button key={c.id} className={"nav-item category-nav "+(filter===c.id?"selected":"")} onClick={()=>{setFilter(filter===c.id?"all":c.id);setView("all")}}><c.icon size={18} style={{color:c.color}}/>{c.label}<span>{ideas.filter(i=>i.category===c.id).length}</span></button>)}
      </nav>
      <div className="sidebar-bottom"><div className="avatar">{initial(userName||"MMR")}</div><div><strong>{userName||"Studio member"}</strong><small>MMR Studios</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb"><span>MMR Studios</span><span className="breadcrumb-slash">/</span><strong>Idea board</strong></div><div className="top-actions">{signedIn&&<button className="secondary sign-out" onClick={onSignOut}>Sign out</button>}<button className="icon-btn refresh" onClick={()=>refresh()} disabled={refreshing} title="Refresh board" aria-label="Refresh board"><RefreshCw size={18} className={refreshing?"spinning":""}/></button>{signedIn?<button className="primary" onClick={()=>openNew()}><Plus size={18}/> Add idea</button>:<button className="primary" onClick={onSignIn}>Sign in to add idea</button>}</div></header>
      <div className="content">
        <div className="page-header"><div><h1>Idea board<span>.</span></h1><p>Capture ideas. Make things happen.</p></div><div className="date-label"><CalendarDays size={18}/>{new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}</div></div>
        {!signedIn?<div className="notice"><div><strong>Sign in to contribute</strong><p>Anyone can view the board. Sign in to add or manage your own ideas.</p></div><button className="primary" onClick={onSignIn}>Sign in</button></div>:null}
        <div className="stats">
          <button className="stat" onClick={()=>{setView("all");setFilter("all")}}><div className="stat-icon total"><LayoutGrid size={19}/></div><div><span>Total ideas</span><strong>{ideas.length}</strong></div></button>
          <button className="stat" onClick={()=>{setView("working");setFilter("all")}}><div className="stat-icon in-progress"><Play size={19}/></div><div><span>In progress</span><strong>{active.length}</strong></div></button>
          <button className="stat" onClick={()=>{setView("idea");setFilter("all")}}><div className="stat-icon backlog"><Lightbulb size={19}/></div><div><span>In backlog</span><strong>{backlog.length}</strong></div></button>
          <div className="stat"><div className="stat-icon due-icon"><Clock size={19}/></div><div><span>Due or overdue</span><strong>{dueCount}</strong></div></div>
        </div>
        <div className="toolbar"><div className="view-tabs" aria-label="Status filter">{([["all","All ideas"],["working","In progress"],["idea","Backlog"]] as const).map(([id,label])=><button key={id} className={view===id?"active":""} onClick={()=>setView(id)}>{label}</button>)}</div><div className="tools"><div className="search"><Search size={17}/><input aria-label="Search ideas" placeholder="Search ideas..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="icon-btn" onClick={()=>setQuery("")} aria-label="Clear search"><X size={15}/></button>}</div><label className="select-wrap"><SlidersHorizontal size={16}/><select aria-label="Sort ideas" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest</option><option value="due">Due date</option><option value="title">A–Z</option></select><ChevronDown size={14}/></label></div></div>
        <div className="filters"><button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>All categories</button>{categories.map(c=><button key={c.id} className={filter===c.id?"active":""} onClick={()=>setFilter(c.id)}><span className="color-dot" style={{background:c.color}}/>{c.label}</button>)}</div>
        {error&&<div className="error" role="alert">{error} <button onClick={()=>refresh()}>Try again</button></div>}
        {loading?<div className="loading"><RefreshCw size={20} className="spinning"/> Loading the idea board…</div>:<>
          {view!=="idea"&&<section className="section working-section"><div className="section-heading"><div className="section-title"><div className="section-icon working-icon"><Play size={19} fill="currentColor"/></div><div><h2>Currently Working On <span className="count">{visibleActive.length}</span></h2><p>Projects in motion</p></div></div><button className="secondary" onClick={()=>signedIn?openNew(undefined,"working"):onSignIn()}><Plus size={17}/> Add project</button></div>
          {visibleActive.length?<div className="active-grid">{visibleActive.map(i=><IdeaCard item={i} key={i.id}/>)}</div>:<div className="working-empty"><div className="empty-icon"><Clapperboard size={24}/></div><div><strong>{query||filter!=="all"?"No matching projects":"Nothing in production yet"}</strong><p>{query||filter!=="all"?"Try another search or category.":"Start working on an idea or add an active project."}</p></div><button className="text-action" onClick={()=>signedIn?openNew(undefined,"working"):onSignIn()}><Plus size={16}/> Add project</button></div>}</section>}
          {view!=="working"&&<section className="section"><div className="section-heading"><div className="section-title"><div className="section-icon idea-icon"><Lightbulb size={20}/></div><div><h2>Idea backlog <span className="count">{visibleBacklog.length}</span></h2><p>All the ideas waiting for their moment</p></div></div></div><div className="category-grid">
          {categories.filter(c=>filter==="all"||c.id===filter).map(c=>{const items=visibleBacklog.filter(i=>i.category===c.id);return <div className="category-column" key={c.id} style={{"--category":c.color} as React.CSSProperties}><div className="column-header"><div className="category-symbol"><c.icon size={19}/></div><h3>{c.label}</h3><span className="count">{items.length}</span><button className="icon-btn" onClick={()=>signedIn?openNew(c.id,"idea"):onSignIn()} aria-label={"Add "+c.label}><Plus size={18}/></button></div><div className="column-body">{items.map(i=><IdeaCard item={i} key={i.id}/>)}<button className="add-card" onClick={()=>signedIn?openNew(c.id,"idea"):onSignIn()}><Plus size={18}/>{items.length?"Add another idea":"Add an idea"}</button></div></div>})}</div></section>}
        </>}
      </div>
      
    </main>
    <dialog ref={modalRef} className="modal" onCancel={e=>{e.preventDefault();if(!busy)setModal(false)}} onClick={e=>{if(e.target===modalRef.current&&!busy)setModal(false)}}>
      <form onSubmit={save} className="modal-form"><div className="modal-heading"><div><h2>{editing?"Edit idea":"New idea"}</h2><p>{editing?"Update the project details.":"What are we making next?"}</p></div><button type="button" className="icon-btn" onClick={()=>setModal(false)} disabled={busy} aria-label="Close"><X size={22}/></button></div>
        <label>Idea title <span className="required">*</span><input ref={titleInput} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Give your idea a title" required maxLength={160}/></label>
        <label>Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Add notes, a concept, or anything worth remembering..." rows={4} maxLength={6000}/></label>
        <fieldset><legend>Category</legend><div className="form-categories">{categories.map(c=><button key={c.id} type="button" style={{"--category":c.color} as React.CSSProperties} className={"choice "+(form.category===c.id?"chosen":"")} onClick={()=>setForm({...form,category:c.id})}><c.icon size={19}/>{c.label}{form.category===c.id&&<Check size={16} className="check"/>}</button>)}</div></fieldset>
        <fieldset><legend>Status</legend><div className="form-status"><button type="button" className={"choice status-choice "+(form.status==="idea"?"chosen":"")} onClick={()=>setForm({...form,status:"idea"})}><Lightbulb size={19}/><span>Just an idea</span>{form.status==="idea"&&<Check size={16} className="check"/>}</button><button type="button" className={"choice status-choice "+(form.status==="working"?"chosen":"")} onClick={()=>setForm({...form,status:"working"})}><Play size={19}/><span>Currently working on</span>{form.status==="working"&&<Check size={16} className="check"/>}</button></div></fieldset>
        <div className="form-row"><label>Submitted by<input value={form.author} maxLength={80} onChange={e=>setForm({...form,author:e.target.value})} placeholder="Your name"/></label><label>Due date <span className="optional">(optional)</span><div className="date-input"><input type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})}/>{form.dueDate&&<button type="button" className="icon-btn" onClick={()=>setForm({...form,dueDate:""})} aria-label="Remove due date"><X size={15}/></button>}</div></label></div>
        {formError&&<div className="error" role="alert">{formError}</div>}
        <div className="modal-footer"><button type="button" className="secondary" disabled={busy} onClick={()=>setModal(false)}>Cancel</button><button type="submit" className="primary" disabled={busy}>{busy?"Saving…":editing?"Save changes":"Add idea"}{!busy&&<Plus size={17}/>}</button></div>
      </form>
    </dialog>
    <dialog ref={deleteRef} className="modal confirm-modal" onCancel={e=>{e.preventDefault();if(!busy)setDeleting(null)}}><div className="modal-form"><div className="modal-heading"><div><h2>Delete idea?</h2><p>“{deleting?.title}” will be removed from the shared board.</p></div></div><div className="modal-footer"><button className="secondary" disabled={busy} onClick={()=>setDeleting(null)}>Cancel</button><button className="delete-btn" disabled={busy} onClick={remove}>{busy?"Deleting…":"Delete idea"}</button></div></div></dialog>
    {toast&&<div className="toast" role="status"><Check size={18}/>{toast}<button className="icon-btn" onClick={()=>setToast("")} aria-label="Dismiss"><X size={16}/></button></div>}
  </div>
}
