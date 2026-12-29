import { useEffect, useState } from 'react';
import { ArrowDownToLine, History, RotateCcw, Trash2 } from 'lucide-react';
import type { Lang } from './api';

export type Saved = { url: string; title: string; label: string; at: number };

const words = {
  en: { online:'Download server is ready', offline:'Download server is not ready', checking:'Checking server…', start:'Start a download', recent:'Recent downloads', empty:'Your finished downloads will appear here.', clear:'Clear history', sites:'Popular sites (public videos)' },
  bn: { online:'ডাউনলোড সার্ভার প্রস্তুত', offline:'ডাউনলোড সার্ভার প্রস্তুত নেই', checking:'সার্ভার যাচাই হচ্ছে…', start:'ডাউনলোড শুরু করুন', recent:'সাম্প্রতিক ডাউনলোড', empty:'আপনার শেষ হওয়া ডাউনলোড এখানে দেখাবে।', clear:'হিস্টোরি মুছুন', sites:'জনপ্রিয় সাইট (পাবলিক ভিডিও)' },
  hi: { online:'डाउनलोड सर्वर तैयार है', offline:'डाउनलोड सर्वर तैयार नहीं है', checking:'सर्वर की जाँच…', start:'डाउनलोड शुरू करें', recent:'हाल के डाउनलोड', empty:'पूरे हुए डाउनलोड यहाँ दिखेंगे।', clear:'इतिहास मिटाएँ', sites:'लोकप्रिय साइटें (सार्वजनिक वीडियो)' }
};
const sites = ['YouTube', 'Facebook', 'Instagram', 'TikTok', 'Vimeo', 'X', 'Dailymotion', 'SoundCloud'];

export function SidePanel({ lang, history, onStart, onReuse, onClear }: { lang: Lang; history: Saved[]; onStart: () => void; onReuse: (url: string) => void; onClear: () => void }) {
  const t = words[lang];
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => { fetch('/api/health').then(r => r.json()).then(d => setReady(!!(d.engine && d.ffmpeg))).catch(() => setReady(false)); }, []);
  return <>
    <div className="side-card">
      <div className={`server-status ${ready === false ? 'down' : ''}`}><i/>{ready === null ? t.checking : ready ? t.online : t.offline}</div>
      <button type="button" className="side-start" onClick={onStart}><ArrowDownToLine size={16}/>{t.start}</button>
    </div>
    <div className="side-card">
      <h4><History size={15}/>{t.recent}</h4>
      {history.length === 0 ? <p className="side-empty">{t.empty}</p> : <>
        <ul className="history">{history.map(h => <li key={h.at}><button type="button" title={h.title} onClick={() => onReuse(h.url)}><span><b>{h.title}</b><small>{h.label}</small></span><RotateCcw size={13}/></button></li>)}</ul>
        <button type="button" className="side-clear" onClick={onClear}><Trash2 size={13}/>{t.clear}</button>
      </>}
    </div>
    <div className="side-card"><h4>{t.sites}</h4><div className="site-chips">{sites.map(s => <span key={s}>{s}</span>)}</div></div>
  </>;
}
