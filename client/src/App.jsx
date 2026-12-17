import { useEffect, useState } from 'react'
import { Auth, Chat, AddLead, Extras, Connections } from './Extras.jsx'

const STATUSES = ['New', 'In Progress', 'Done', 'Won', 'Lost']
const send = (url, body, method = 'POST') => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export default function App() {
  const [leads, setLeads] = useState([]), [filter, setFilter] = useState(''), [query, setQuery] = useState('')
  const [error, setError] = useState(''), [stats, setStats] = useState(null), [auth, setAuth] = useState(false), [settings, setSettings] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('crm-theme') === 'dark' || (!localStorage.getItem('crm-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches))
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('crm-theme', dark ? 'dark' : 'light') }, [dark])
  const load = async () => {
    try {
      const r = await fetch('/api/stats')
      if (r.status === 401) return setAuth(true)
      if (!r.ok) throw Error()
      setStats(await r.json()); setLeads(await (await fetch('/api/leads')).json()); setAuth(false); setError('')
    } catch { setError('Unable to reach the server. Check that the CRM server is running.') }
  }
  useEffect(() => { load(); const timer = setInterval(load, 10000); return () => clearInterval(timer) }, [])
  const act = (url, body, method) => send(url, body, method).then(load)
  const q = query.toLowerCase()
  const visible = leads.filter(l => (!filter || l.status === filter) && `${l.name} ${l.email} ${l.message}`.toLowerCase().includes(q))
  if (auth) return <Auth onDone={load} />
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="brand-mark">C</span><span>ClearDesk<small>CRM WORKSPACE</small></span></div>
      <p className="nav-label">WORKSPACE</p><button className={!filter ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('')}>▦ <span>All leads</span><b>{leads.length}</b></button>
      <p className="nav-label">PIPELINE</p>{STATUSES.map((s, i) => <button key={s} className={filter === s ? 'nav-item active' : 'nav-item'} onClick={() => setFilter(s)}><i className={`dot dot-${i}`} /><span>{s}</span><b>{leads.filter(l => l.status === s).length}</b></button>)}
      <div className="sidebar-bottom"><button className="nav-item" onClick={() => setSettings(true)}>⚙ <span>Connections</span></button><button className="nav-item" onClick={() => send('/api/auth/logout', {}).then(load)}>↪ <span>Sign out</span></button></div>
    </aside>
    <main className="main-content"><div className="topbar"><span>Workspace <span className="crumb">/</span> {filter || 'All leads'}</span><div className="topbar-actions"><button className="button-secondary theme-toggle" onClick={() => setDark(v => !v)} aria-label="Toggle dark mode" title="Toggle dark mode">{dark ? '☀ Light' : '◐ Dark'}</button><button className="button-secondary" onClick={() => setSettings(true)}>⚙ Connections</button></div></div>
      <section className="page-heading"><div><p className="eyebrow">YOUR SALES PIPELINE</p><h1>{filter || 'All leads'}</h1><p className="subheading">Keep every conversation and next step in one place.</p></div><AddLead onDone={load} /></section>
      {stats && <div className="stats-grid"><Stat label="New leads today" value={stats.newLeads} hint="Added today"/><Stat label="Deals won" value={stats.won} hint={`₹${Number(stats.wonValue).toLocaleString()} in value`}/><Stat label="Follow-ups due" value={stats.followUpsDue} hint="Ready for attention"/><Stat label="Emails sent" value={stats.emailedLeads} hint="Sent today"/></div>}
      <section className="lead-section"><div className="section-head"><div><h2>Lead overview</h2><p>Search and update your active conversations.</p></div><label className="searchbox"><span>⌕</span><input type="search" placeholder="Search name, email, or details" value={query} onChange={e => setQuery(e.target.value)}/><kbd>⌘ K</kbd></label></div>
        {error && <p role="alert" className="notice error">{error}</p>}
        {!visible.length && !error && <div className="empty-state"><span>✳</span><h3>{query ? 'No matching leads' : 'Your pipeline is ready'}</h3><p>{query ? 'Try a different name, email, or keyword.' : 'Add your first lead to start tracking conversations.'}</p>{!query && <AddLead onDone={load} compact />}</div>}
        <div className="lead-list">{visible.map(l => <Lead key={l._id} lead={l} act={act}/>)}</div>
      </section>
    </main>
    <Chat/><Connections open={settings} onClose={() => setSettings(false)} onSaved={load}/>
  </div>
}
function Stat({label,value,hint}) { return <div className="stat-card"><span>{label}</span><strong>{value ?? '—'}</strong><small>{hint}</small></div> }
function Lead({lead,act}) {
  const [feedback,setFeedback]=useState(''), url=`/api/leads/${lead._id}`
  const decide=approve=>act(`${url}/decision`,{approve,feedback}).then(()=>setFeedback(''))
  return <article className="lead-card"><div className="lead-main"><div className="avatar">{lead.name?.[0]?.toUpperCase() || '?'}</div><div className="lead-details"><div className="lead-title"><strong>{lead.name}</strong><a href={`mailto:${lead.email}`}>{lead.email}</a></div><p>{lead.message}</p><Extras lead={lead} url={url} act={act}/>{lead.note && <small className="ai-note">AI update · {lead.note}</small>}
      {lead.pending ? lead.pending.map(({args},i)=><section className="approval-box" key={i}><strong>Review AI email draft</strong><h4>{args.subject}</h4><p className="draft">{args.body}</p><input placeholder="Feedback for changes (optional)" value={feedback} onChange={e=>setFeedback(e.target.value)}/><button className="button-primary" onClick={()=>decide(true)}>Approve &amp; send</button><button className="button-secondary" onClick={()=>decide(false)}>Request changes</button></section>) : <button className="text-button" onClick={()=>act(`${url}/run`)}>✦ Run AI assistant</button>}</div></div>
    <select className="status-select" aria-label={`Status for ${lead.name}`} value={lead.status} onChange={e=>act(url,{status:e.target.value},'PATCH')}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select>
  </article>
}
