import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, Check, Download, FileAudio, FileVideo2, FolderOpen, X } from 'lucide-react';
import { api, ApiError, errorText, type Lang, type MediaInfo } from './api';
import { folderSupported, loadFolder, pickFolder, rememberFolder, saveToFolder, type Folder } from './folder';
import type { Saved } from './SidePanel';

type Job = { status: 'working' | 'ready' | 'error'; position: number; phase: 'queued' | 'starting' | 'downloading' | 'processing'; percent: number | null; speed: number | null; eta: number | null; size: number | null; filename: string; error?: { code: string } };

const words = {
  en: { direct:'Direct link from the source (faster)', directHint:'Opens in a new tab. If the video plays, use the ⋮ menu or right-click to save it.', quality:'Choose quality', download:'Download now', queued:'Waiting in line…', starting:'Getting ready…', downloading:'Downloading…', processing:'Merging and finishing…', cancel:'Cancel', done:'Download complete!', saved:'Your browser is saving the file.', again:'Save again', left:'left', saveTo:'Save to', browserFolder:'Browser download folder', choose:'Choose folder', reset:'Use default', saving:'Saving to your folder…', savedIn:'Saved in folder', unsupported:'To pick a folder here, turn on “Ask where to save each file” in your browser settings. Choosing inside the page works in desktop Chrome and Edge.' },
  bn: { direct:'উৎস থেকে সরাসরি লিংক (দ্রুত)', directHint:'নতুন ট্যাবে খুলবে। ভিডিও চলতে শুরু করলে ⋮ মেনু বা রাইট-ক্লিক করে সেভ করুন।', quality:'কোয়ালিটি বাছুন', download:'এখনই ডাউনলোড', queued:'লাইনে অপেক্ষা করছে…', starting:'প্রস্তুত হচ্ছে…', downloading:'ডাউনলোড হচ্ছে…', processing:'জোড়া লাগিয়ে শেষ করা হচ্ছে…', cancel:'বাতিল', done:'ডাউনলোড সম্পন্ন!', saved:'আপনার ব্রাউজার ফাইলটি সেভ করছে।', again:'আবার সেভ করুন', left:'বাকি', saveTo:'যেখানে সেভ হবে', browserFolder:'ব্রাউজারের ডাউনলোড ফোল্ডার', choose:'ফোল্ডার বাছুন', reset:'ডিফল্ট', saving:'আপনার ফোল্ডারে সেভ হচ্ছে…', savedIn:'সেভ হয়েছে ফোল্ডারে', unsupported:'এই ব্রাউজারে ফোল্ডার বাছতে সেটিংস থেকে “Ask where to save each file” চালু করুন। পেজ থেকে ফোল্ডার বাছাই ডেস্কটপের Chrome ও Edge-এ কাজ করে।' },
  hi: { direct:'स्रोत से सीधा लिंक (तेज़)', directHint:'नए टैब में खुलेगा। वीडियो चलने लगे तो ⋮ मेनू या राइट-क्लिक से सहेजें।', quality:'क्वालिटी चुनें', download:'अभी डाउनलोड करें', queued:'कतार में प्रतीक्षा…', starting:'तैयारी हो रही है…', downloading:'डाउनलोड हो रहा है…', processing:'फ़ाइल जोड़ी जा रही है…', cancel:'रद्द करें', done:'डाउनलोड पूरा हुआ!', saved:'आपका ब्राउज़र फ़ाइल सहेज रहा है।', again:'फिर सहेजें', left:'बाकी', saveTo:'कहाँ सहेजें', browserFolder:'ब्राउज़र का डाउनलोड फ़ोल्डर', choose:'फ़ोल्डर चुनें', reset:'डिफ़ॉल्ट', saving:'आपके फ़ोल्डर में सहेजा जा रहा है…', savedIn:'इस फ़ोल्डर में सहेजा गया', unsupported:'इस ब्राउज़र में फ़ोल्डर चुनने के लिए सेटिंग में “Ask where to save each file” चालू करें। पेज से फ़ोल्डर चुनना डेस्कटॉप Chrome और Edge में चलता है।' }
};
const bytes = (n: number) => n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`;
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The server sends an attachment, so the browser streams it to disk (nothing is held in page memory).
function save(id: string) {
  const a = document.createElement('a');
  a.href = `/api/jobs/${id}/file`; a.download = '';
  document.body.appendChild(a); a.click(); a.remove();
}

export function DownloadPanel({ info, lang, onSaved }: { info: MediaInfo; lang: Lang; onSaved: (entry: Saved) => void }) {
  const t = words[lang];
  const [option, setOption] = useState(info.options[0].id);
  const [jobId, setJobId] = useState('');
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const active = useRef('');
  const alive = useRef(true);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [writing, setWriting] = useState<number | null>(null);
  const [savedIn, setSavedIn] = useState('');
  const writer = useRef<AbortController | null>(null);
  const busy = starting || writing !== null || (!!jobId && job?.status !== 'ready');

  useEffect(() => { if (folderSupported) void loadFolder().then(f => f && setFolder(f)); return () => writer.current?.abort(); }, []);

  async function choose() {
    try { const f = await pickFolder(); setFolder(f); setError(''); await rememberFolder(f); }
    catch (e) { if ((e as DOMException).name !== 'AbortError') setError('folder'); }
  }
  // Asking for write access must happen right after a click.
  const allowed = async () => !folder || (await folder.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted';

  async function deliver(id: string, ready: Job) {
    const entry = { url: info.url, title: info.title, label: info.options.find(o => o.id === option)?.label || '', at: Date.now() };
    setError(''); setSavedIn('');
    if (!folder) { save(id); onSaved(entry); return; }
    const abort = new AbortController(); writer.current = abort;
    setWriting(0);
    try {
      await saveToFolder(folder, `/api/jobs/${id}/file`, ready.filename, abort.signal, setWriting);
      setSavedIn(folder.name); onSaved(entry);
    } catch { if (!abort.signal.aborted) setError('folder'); }
    finally { setWriting(null); }
  }

  const remove = (id: string) => void fetch(`/api/jobs/${id}`, { method: 'DELETE', keepalive: true }).catch(() => {});
  // Cancel an unfinished job if the panel closes.
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (active.current) remove(active.current); }; }, []);

  useEffect(() => {
    if (!jobId) return;
    let stopped = false, timer = 0, misses = 0;
    const fail = (code: string) => { setError(code); setJobId(''); setJob(null); active.current = ''; };
    const poll = async () => {
      try {
        const next = await api<Job>(`/api/jobs/${jobId}`);
        if (stopped) return;
        misses = 0;
        if (next.status === 'error') return fail(next.error?.code || 'failed');
        setJob(next);
        if (next.status === 'ready') { active.current = ''; void deliver(jobId, next); return; }
      } catch (e) {
        if (stopped) return;
        const code = e instanceof ApiError ? e.code : 'network';
        if (code !== 'network' || ++misses > 8) return fail(code);
      }
      timer = window.setTimeout(poll, 600);
    };
    void poll();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [jobId]);

  async function start() {
    setError(''); setJob(null); setJobId(''); setSavedIn(''); setStarting(true);
    try {
      if (!await allowed()) return setError('folder');
      const { id } = await api<{ id: string }>('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: info.url, option }) });
      if (!alive.current) return remove(id);
      active.current = id; setJobId(id);
    } catch (e) { setError(e instanceof ApiError ? e.code : 'network'); }
    finally { setStarting(false); }
  }
  function cancel() { writer.current?.abort(); remove(jobId); active.current = ''; setJobId(''); setJob(null); }

  const done = job?.status === 'ready' && writing === null && error !== 'folder';
  const percent = done ? 100 : writing !== null ? writing : job?.phase === 'downloading' ? job.percent : null;

  return <div className="result-panel">
    <div className="result-head">
      {info.thumbnail ? <img className="thumb" src={info.thumbnail} alt="" referrerPolicy="no-referrer"/> : <div className="file-icon">{info.options[0].kind === 'audio' ? <FileAudio size={24}/> : <FileVideo2 size={24}/>}</div>}
      <div className="file-meta"><strong title={info.title}>{info.title}</strong><span>{[info.site, info.duration ? clock(info.duration) : ''].filter(Boolean).join(' · ')}</span></div>
    </div>
    <fieldset className="quality-list" disabled={busy}><legend>{t.quality}</legend>
      {info.options.map(o => <button type="button" key={o.id} aria-pressed={option === o.id} className={`quality-option ${option === o.id ? 'selected' : ''}`} onClick={() => { setOption(o.id); setJobId(''); setJob(null); setError(''); setSavedIn(''); }}>
        {o.kind === 'audio' ? <FileAudio size={15}/> : <FileVideo2 size={15}/>}<b>{o.label}</b>{o.size && <small>≈ {bytes(o.size)}</small>}
      </button>)}
    </fieldset>
    {!!info.links?.length && <div className="direct-links">
      <small>{t.direct}</small>
      <div>{info.links.map(l => <a key={l.label} className="ghost-btn" href={l.url} target="_blank" rel="noopener noreferrer"><Download size={15}/>{l.label}</a>)}</div>
      <p>{t.directHint}</p>
    </div>}
    {folderSupported ? <div className="save-to">
      <FolderOpen size={18}/>
      <div><small>{t.saveTo}</small><strong>{folder ? folder.name : t.browserFolder}</strong></div>
      <button type="button" className="ghost-btn" onClick={choose} disabled={busy}>{t.choose}</button>
      {folder && <button type="button" className="ghost-btn" disabled={busy} onClick={() => { setFolder(null); setSavedIn(''); setError(''); void rememberFolder(null); }}>{t.reset}</button>}
    </div> : <p className="save-hint"><FolderOpen size={14}/>{t.unsupported}</p>}
    {error && <div className="error-box" role="alert">{errorText(lang, error)}</div>}
    {!busy && !done && <button className="download-btn" onClick={start}><Download size={19}/>{t.download}</button>}
    {(busy || done) && <div className={`stage ${done ? 'is-done' : ''}`}>
      <div className={`ring ${percent === null ? 'indeterminate' : ''}`} style={{ '--p': percent ?? 28 } as CSSProperties}>
        <div className="ring-core">{done ? <Check size={38}/> : <><ArrowDown className="falling" size={24}/>{percent !== null && <b>{percent}%</b>}</>}</div>
      </div>
      <strong aria-live="polite">{done ? t.done : writing !== null ? t.saving : t[job?.phase ?? 'starting']}</strong>
      <span>{done ? `${savedIn ? `${t.savedIn}: ${savedIn}` : t.saved}${job?.size ? ` (${bytes(job.size)})` : ''}` : writing !== null ? '\u00a0' : job?.position ? `#${job.position}` : [job?.speed ? `${bytes(job.speed)}/s` : '', job?.eta != null ? `${clock(job.eta)} ${t.left}` : ''].filter(Boolean).join(' · ') || '\u00a0'}</span>
      {!done && <div className={`progress-track ${percent === null ? 'indeterminate' : ''}`}><div className="progress-fill" style={{ width: `${percent ?? 35}%` }}/></div>}
      {done && <div className="confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ '--a': `${i * 10}deg`, '--d': `${80 + (i % 5) * 26}px`, '--c': ['#51b5ff', '#2ed39a', '#ffd166', '#ff7a9e', '#a78bfa'][i % 5] } as CSSProperties}/>)}</div>}
      {done ? <button className="ghost-btn" onClick={async () => { if (job && await allowed()) void deliver(jobId, job); else setError('folder'); }}><Download size={15}/>{t.again}</button> : jobId && <button className="ghost-btn" onClick={cancel}><X size={15}/>{t.cancel}</button>}
    </div>}
  </div>;
}
