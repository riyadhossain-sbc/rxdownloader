import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, errorText, type MediaInfo } from './api';
import { faq } from './faq';
import { cleanLink } from './link';
import { store, stored } from './storage';
import { SidePanel, type Saved } from './SidePanel';
import { DownloadPanel } from './DownloadPanel';
import { ArrowDownToLine, ArrowUpRight, Check, CircleHelp, Download, FileVideo2, Link2, LoaderCircle, LockKeyhole, Moon, ShieldCheck, Sparkles, Sun, Zap, PartyPopper } from 'lucide-react';

type Lang = 'en' | 'bn' | 'hi';
const copy = {
  en: { navHow:'How it works', navFaq:'FAQ', badge:'PRIVATE • FAST • SIMPLE', hero1:'Your media,', hero2:'your way.', intro:'Paste a video link from YouTube, Facebook and many other sites, pick a quality and download.', noAccount:'No account required', direct:'YouTube, Facebook & more', control:'You stay in control', title:'Download your media', subtitle:'Paste any public video or audio link', placeholder:'https://www.youtube.com/watch?v=…', paste:'Paste', analyze:'Get video', hint:'A link is detected when pasted. Nothing happens until you press Get video.', detected:'LINK DETECTED', ready:'Ready to check', secure:'Links are checked on the server. Only download content you own or have permission to save.', features:'Built for a smoother download', f1:'Simple workflow', f1d:'Paste a link, pick a quality, and save it to your device.', f2:'Choose your quality', f2d:'Pick from the resolutions the source offers, saved as MP4.', f3:'Video & audio', f3d:'Save the video as MP4 or just the sound as MP3.', how:'Three steps. No clutter.', s1:'Paste a link', s1d:'Copy a public video link and paste it here.', s2:'Review details', s2d:'RX reads the title, preview and available qualities.', s3:'Download', s3d:'Pick MP4 or MP3 and the file is saved to your device.', faq:'Which links work?', faqText:'Public videos from YouTube, Facebook and many other sites, plus direct media files. Private, login-only, live and DRM-protected videos do not work. Sites change often, so a link can sometimes fail.', footer:'A cleaner way to save the media you are allowed to download.', rights:'Use responsibly • Respect creators’ rights', language:'Language' },
  bn: { navHow:'যেভাবে কাজ করে', navFaq:'সাধারণ প্রশ্ন', badge:'নিরাপদ • দ্রুত • সহজ', hero1:'আপনার মিডিয়া,', hero2:'আপনার নিয়মে।', intro:'YouTube, Facebook সহ অনেক সাইটের ভিডিও লিংক পেস্ট করুন, কোয়ালিটি বেছে ডাউনলোড করুন।', noAccount:'অ্যাকাউন্ট লাগবে না', direct:'YouTube, Facebook ও আরও', control:'নিয়ন্ত্রণ আপনার হাতে', title:'মিডিয়া ডাউনলোড করুন', subtitle:'যেকোনো পাবলিক ভিডিও বা অডিও লিংক পেস্ট করুন', placeholder:'https://www.youtube.com/watch?v=…', paste:'পেস্ট', analyze:'ভিডিও খুঁজুন', hint:'পেস্ট করলে লিংক শনাক্ত হবে। বাটনে ক্লিক না করা পর্যন্ত কিছু হবে না।', detected:'লিংক শনাক্ত হয়েছে', ready:'যাচাই করার জন্য প্রস্তুত', secure:'লিংক সার্ভারে যাচাই করা হয়। শুধুমাত্র নিজের বা অনুমতিপ্রাপ্ত কনটেন্ট ডাউনলোড করুন।', features:'আরও সহজ ডাউনলোড অভিজ্ঞতা', f1:'সহজ পদ্ধতি', f1d:'লিংক পেস্ট করুন, কোয়ালিটি বাছুন এবং ডিভাইসে সংরক্ষণ করুন।', f2:'পছন্দের কোয়ালিটি', f2d:'উৎসে থাকা রেজোলিউশন থেকে বেছে MP4 হিসেবে নিন।', f3:'ভিডিও ও অডিও', f3d:'ভিডিও MP4 অথবা শুধু শব্দ MP3 হিসেবে সংরক্ষণ করুন।', how:'তিনটি ধাপ। বাড়তি ঝামেলা নেই।', s1:'লিংক পেস্ট', s1d:'পাবলিক ভিডিওর লিংক কপি করে এখানে পেস্ট করুন।', s2:'তথ্য যাচাই', s2d:'RX শিরোনাম, প্রিভিউ ও কোয়ালিটির তালিকা দেখায়।', s3:'ডাউনলোড', s3d:'MP4 বা MP3 বাছলেই ফাইল ডিভাইসে সেভ হবে।', faq:'কোন লিংক কাজ করে?', faqText:'YouTube, Facebook ও অনেক সাইটের পাবলিক ভিডিও এবং সরাসরি মিডিয়া ফাইল। প্রাইভেট, লগইন লাগে এমন, লাইভ ও DRM-সুরক্ষিত ভিডিও কাজ করে না। সাইটগুলো প্রায়ই বদলায়, তাই মাঝে মাঝে কোনো লিংক ব্যর্থ হতে পারে।', footer:'অনুমোদিত মিডিয়া সংরক্ষণের আরও সুন্দর উপায়।', rights:'দায়িত্বশীলভাবে ব্যবহার করুন • নির্মাতার অধিকার সম্মান করুন', language:'ভাষা' },
  hi: { navHow:'यह कैसे काम करता है', navFaq:'सामान्य प्रश्न', badge:'निजी • तेज़ • आसान', hero1:'आपका मीडिया,', hero2:'आपके तरीके से।', intro:'YouTube, Facebook और कई साइटों का वीडियो लिंक पेस्ट करें, क्वालिटी चुनें और डाउनलोड करें।', noAccount:'खाते की ज़रूरत नहीं', direct:'YouTube, Facebook और अधिक', control:'नियंत्रण आपके हाथ में', title:'अपना मीडिया डाउनलोड करें', subtitle:'कोई भी सार्वजनिक वीडियो या ऑडियो लिंक पेस्ट करें', placeholder:'https://www.youtube.com/watch?v=…', paste:'पेस्ट', analyze:'वीडियो खोजें', hint:'पेस्ट करते ही लिंक पहचाना जाएगा। बटन दबाने तक कुछ नहीं होगा।', detected:'लिंक पहचाना गया', ready:'जाँच के लिए तैयार', secure:'लिंक सर्वर पर जाँचे जाते हैं। केवल वही सामग्री डाउनलोड करें जिसकी आपको अनुमति है।', features:'बेहतर डाउनलोड अनुभव', f1:'आसान प्रक्रिया', f1d:'लिंक पेस्ट करें, क्वालिटी चुनें और डिवाइस पर सहेजें।', f2:'अपनी क्वालिटी चुनें', f2d:'स्रोत के उपलब्ध रिज़ॉल्यूशन में से चुनें, MP4 में सहेजें।', f3:'वीडियो और ऑडियो', f3d:'वीडियो MP4 में या केवल आवाज़ MP3 में सहेजें।', how:'तीन चरण। कोई उलझन नहीं।', s1:'लिंक पेस्ट करें', s1d:'सार्वजनिक वीडियो लिंक कॉपी करके यहाँ पेस्ट करें।', s2:'विवरण जाँचें', s2d:'RX शीर्षक, प्रीव्यू और उपलब्ध क्वालिटी दिखाता है।', s3:'डाउनलोड करें', s3d:'MP4 या MP3 चुनें और फ़ाइल डिवाइस पर सहेजें।', faq:'कौन से लिंक चलते हैं?', faqText:'YouTube, Facebook और कई साइटों के सार्वजनिक वीडियो तथा डायरेक्ट मीडिया फ़ाइलें। निजी, लॉगिन वाले, लाइव और DRM वीडियो नहीं चलते। साइटें बदलती रहती हैं, इसलिए कभी-कभी कोई लिंक विफल हो सकता है।', footer:'अनुमत मीडिया को सहेजने का एक बेहतर तरीका।', rights:'ज़िम्मेदारी से उपयोग करें • निर्माता के अधिकारों का सम्मान करें', language:'भाषा' }
} as const;
function App() {
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<'dark'|'light'>(() => stored('rx-theme') === 'light' ? 'light' : 'dark');
  const [lang, setLang] = useState<Lang>(() => { const v = stored('rx-lang'); return v === 'bn' || v === 'hi' ? v : 'en'; });
  const t = copy[lang];
  const [languageOpen, setLanguageOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const placeholderExamples = ['https://www.youtube.com/watch?v=…','https://www.facebook.com/watch?v=…','https://example.com/video.mp4'];
  const languageOptions = [{code:'en' as Lang, flag:'🇺🇸', label:'English'},{code:'bn' as Lang, flag:'🇧🇩', label:'বাংলা'},{code:'hi' as Lang, flag:'🇮🇳', label:'हिन्दी'}];
  const faqItems = faq[lang];
  useEffect(() => { const timer = window.setInterval(() => setPlaceholderIndex(i => (i + 1) % placeholderExamples.length), 2800); return () => window.clearInterval(timer); }, []);
  const detected = useMemo(() => /^https?:\/\/\S+$/i.test(url.trim()), [url]);
  useEffect(() => { document.documentElement.dataset.theme = theme; store('rx-theme', theme); }, [theme]);
  useEffect(() => { store('rx-lang', lang); document.documentElement.lang = lang; }, [lang]);
  function updateUrl(value: string) { request.current++; setUrl(value); setInfo(null); setError(''); setLoading(false); }
  const [history, setHistory] = useState<Saved[]>(() => { try { const v = JSON.parse(localStorage.getItem('rx-history') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } });
  useEffect(() => { try { localStorage.setItem('rx-history', JSON.stringify(history)); } catch {} }, [history]);
  const remember = (entry: Saved) => setHistory(list => [entry, ...list.filter(h => h.url !== entry.url)].slice(0, 4));
  function goDownload() {
    document.getElementById('downloader')?.scrollIntoView({ behavior: 'smooth' });
    document.getElementById('media-url')?.focus({ preventScroll: true });
  }
  const request = useRef(0);
  const [detail, setDetail] = useState('');
  async function analyze() {
    const current = ++request.current;
    setError(''); setInfo(null); setDetail('');
    const link = cleanLink(url);
    if (link !== url) setUrl(link);
    if (!link) { setError('errorEmpty'); return; }
    setLoading(true);
    try {
      const data = await api<MediaInfo>('/api/analyze', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:link}) });
      if (current === request.current) setInfo(data);
    } catch(e) { if (current === request.current) { setError(e instanceof ApiError ? e.code : 'network'); setDetail(e instanceof ApiError ? e.detail : ''); } }
    finally { if (current === request.current) setLoading(false); }
  }
  const downloadLabel = lang==='bn'?'ডাউনলোড':lang==='hi'?'डाउनलोड':'Download';
  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="header wrap" id="top">
      <a className="brand" href="#"><span className="brand-mark"><ArrowDownToLine size={21}/></span><span>RX<span className="brand-light">Downloader</span><small>MEDIA • MADE SIMPLE</small></span></a>
      <nav><a className="nav-download" href="#downloader" aria-label={downloadLabel} onClick={e=>{e.preventDefault();goDownload();}}><ArrowDownToLine size={15}/><span>{downloadLabel}</span></a><a href="#how">{t.navHow}</a><a href="#faq">{t.navFaq}</a></nav>
      <div className="header-actions">
        <div className="language-wrap">
          <button className={`language-control ${languageOpen?'is-open':''}`} onClick={()=>setLanguageOpen(v=>!v)} aria-expanded={languageOpen} aria-label={t.language}>
            <span className="language-flag">{languageOptions.find(x=>x.code===lang)?.flag}</span><span className="language-current">{languageOptions.find(x=>x.code===lang)?.label}</span>
          </button>
          {languageOpen&&<div className="language-menu">{languageOptions.map(option=><button key={option.code} className={`language-option ${lang===option.code?'selected':''}`} onClick={()=>{setLang(option.code);setLanguageOpen(false);}}><span className="language-flag">{option.flag}</span><span>{option.label}</span>{lang===option.code&&<Check size={15}/>}</button>)}</div>}
        </div>
        <button className="theme-toggle" onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label="Toggle color theme">{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button>
      </div>
    </header>
    <main className="wrap">
      <section className="hero">
        <div className="eyebrow"><Sparkles size={14}/>{t.badge}</div>
        <h1>{t.hero1}<br/><span>{t.hero2}</span></h1><p className="hero-copy">{t.intro}</p>
        <div className="trust-row"><span><ShieldCheck size={15}/>{t.noAccount}</span><span><Link2 size={15}/>{t.direct}</span><span><Zap size={15}/>{t.control}</span></div>
      </section>
      <section className="downloader-card" id="downloader">
        <div className="card-top"><div><div className="section-kicker">RX / DOWNLOAD STUDIO</div><h2>{t.title}</h2><p>{t.subtitle}</p></div><div className="card-icon"><Download size={21}/></div></div>
        <div className="url-row"><div className="url-input"><Link2 size={19}/><input id="media-url" onPaste={e=>{const text=e.clipboardData.getData('text'); if(/https?:\/\//i.test(text)){e.preventDefault();updateUrl(cleanLink(text));}}} value={url} onChange={e=>updateUrl(e.target.value)} onKeyDown={e=>e.key==='Enter'&&analyze()} placeholder={placeholderExamples[placeholderIndex]} aria-label="Media URL"/>{url&&<button className="clear-btn" onClick={()=>updateUrl('')} aria-label="Clear URL">×</button>}</div><button className="magnetic-btn" onClick={analyze} disabled={loading}>{loading?<LoaderCircle className="spin" size={18}/>:<><Sparkles size={17}/>{t.analyze}</>}</button></div>
        <div className="input-hint"><span className={`detect-dot ${detected?'active':''}`}/>{detected?t.detected+' · '+t.ready:t.hint}</div>
        {error&&<div className="error-box" role="alert">{errorText(lang, error)}{detail&&<small className="error-detail">{detail}</small>}</div>}
        {loading&&<div className="scan-panel"><i/><i/><i/></div>}
        {info&&<DownloadPanel key={info.url} info={info} lang={lang} onSaved={remember}/>}
        <div className="privacy-note"><ShieldCheck size={15}/>{t.secure}</div>
      </section>
      <section className="feature-heading"><div className="section-kicker">WHY RX DOWNLOADER</div><h2>{t.features}</h2></section>
      <section className="feature-grid">
        <article className="feature-card"><div className="feature-symbol"><Zap size={21}/></div><h3>{t.f1}</h3><p>{t.f1d}</p><span className="feature-number">01</span></article>
        <article className="feature-card"><div className="feature-symbol"><ShieldCheck size={21}/></div><h3>{t.f2}</h3><p>{t.f2d}</p><span className="feature-number">02</span></article>
        <article className="feature-card"><div className="feature-symbol"><FileVideo2 size={21}/></div><h3>{t.f3}</h3><p>{t.f3d}</p><span className="feature-number">03</span></article>
      </section>
      <section className="how-section" id="how"><div className="section-kicker">THE WORKFLOW</div><h2>{t.how}</h2><div className="steps"><div className="step"><span>01</span><h3>{t.s1}</h3><p>{t.s1d}</p></div><div className="step"><span>02</span><h3>{t.s2}</h3><p>{t.s2d}</p></div><div className="step"><span>03</span><h3>{t.s3}</h3><p>{t.s3d}</p></div></div></section>
      <section className="faq-section" id="faq">
        <div className="faq-heading"><div className="section-kicker">HELP CENTER / KNOW RX</div><h2>{lang==='bn'?'RX Downloader সম্পর্কে জানুন':lang==='hi'?'RX Downloader के बारे में जानें':'Everything you need to know.'}</h2><p>{lang==='bn'?'ব্যবহার, সুবিধা, ডাউনলোড ও নিরাপত্তা সম্পর্কে সাধারণ প্রশ্নের উত্তর।':lang==='hi'?'उपयोग, सुविधाओं, डाउनलोड और सुरक्षा से जुड़े सामान्य प्रश्न।':'Clear answers about features, supported links, downloads and safe use.'}</p></div>
        <div className="faq-layout"><div className="faq-side"><aside className="faq-aside"><div className="faq-aside-icon"><CircleHelp size={25}/></div><strong>{lang==='bn'?'সাহায্য দরকার?':lang==='hi'?'मदद चाहिए?':'Need a quick answer?'}</strong><p>{lang==='bn'?'নিচের প্রশ্নগুলো থেকে আপনার প্রয়োজনীয় তথ্য খুঁজে নিন।':lang==='hi'?'नीचे दिए गए सवालों में अपना जवाब खोजें।':'Explore the answers below to understand what RX can do and how to use it.'}</p><a href="https://riyadhossain-me.netlify.app" target="_blank" rel="noreferrer">{lang==='bn'?'ডেভেলপার ওয়েবসাইট':lang==='hi'?'डेवलपर वेबसाइट':'Developer website'} <ArrowUpRight size={14}/></a></aside><SidePanel lang={lang} history={history} onStart={goDownload} onReuse={link=>{updateUrl(link);goDownload();}} onClear={()=>setHistory([])}/></div>
          <div className="faq-list">{faqItems.map((item,index)=><article className={`faq-item ${faqOpen===index?'active':''}`} key={index}><button className="faq-question" onClick={()=>setFaqOpen(faqOpen===index?null:index)} aria-expanded={faqOpen===index}><span className="faq-index">{String(index+1).padStart(2,'0')}</span><strong>{item[0]}</strong><span className="faq-plus">{faqOpen===index?'−':'+'}</span></button><div className="faq-answer" style={{gridTemplateRows:faqOpen===index?'1fr':'0fr'}}><div><p>{item[1]}</p></div></div></article>)}</div>
        </div>
      </section>
    </main>
    <footer className="footer"><div className="footer-glow"/><div className="footer-main wrap">
      <div className="footer-brand"><a className="brand" href="#"><span className="brand-mark"><ArrowDownToLine size={19}/></span><span>RX<span className="brand-light">Downloader</span><small>MEDIA • MADE SIMPLE</small></span></a><p>{t.footer}</p><div className="footer-status"><i/> {lang==='bn'?'সহজ, দ্রুত এবং দায়িত্বশীল ডাউনলোড':lang==='hi'?'आसान, तेज़ और ज़िम्मेदार डाउनलोड':'Simple, fast & responsible downloads'}</div></div>
      <div className="footer-column"><span className="footer-label">EXPLORE</span><a href="#downloader">{t.title}</a><a href="#how">{t.navHow}</a><a href="#faq">{t.navFaq}</a></div>
      <div className="footer-column"><span className="footer-label">SUPPORTED MEDIA</span><a href="#supported">Video files</a><a href="#supported">Audio files</a><a href="#faq">Usage & safety</a></div>
      <div className="footer-credit"><span className="footer-label">DESIGNED & DEVELOPED BY</span><a href="https://riyadhossain-me.netlify.app" target="_blank" rel="noreferrer">Riyad Hossain <span className="credit-arrow"><ArrowUpRight size={15}/></span></a><small>Building useful digital experiences.</small></div>
    </div><div className="footer-bottom wrap"><span>© {new Date().getFullYear()} RX Downloader. All rights reserved.</span><span>{t.rights}</span><a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});}}>BACK TO TOP ↑</a></div></footer>
  </div>;
}
export default App;
