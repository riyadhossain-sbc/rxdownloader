export type Lang = 'en' | 'bn' | 'hi';
export type Option = { id: string; kind: 'video' | 'audio'; label: string; size: number | null };
export type MediaInfo = { source: 'direct' | 'platform'; title: string; site: string; thumbnail: string | null; duration: number | null; url: string; options: Option[]; links?: { label: string; url: string }[] };

export class ApiError extends Error {
  constructor(public code: string, public detail = '') { super(code); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init).catch(e => { if (e?.name === 'AbortError') throw e; throw new ApiError('network'); });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.code || 'network', data?.detail);
  return data as T;
}

const errors: Record<string, [string, string, string]> = {
  errorEmpty: ['Paste a video link first.', 'প্রথমে একটি ভিডিও লিংক পেস্ট করুন।', 'पहले वीडियो लिंक पेस्ट करें।'],
  invalid: ['This link is not valid.', 'লিংকটি সঠিক নয়।', 'यह लिंक सही नहीं है।'],
  unsupported: ['This website or link is not supported.', 'এই ওয়েবসাইট বা লিংক সমর্থিত নয়।', 'यह वेबसाइट या लिंक समर्थित नहीं है।'],
  private: ['This video is private or needs a login.', 'ভিডিওটি প্রাইভেট অথবা লগইন প্রয়োজন।', 'यह वीडियो निजी है या लॉगिन चाहिए।'],
  drm: ['This video is DRM protected.', 'ভিডিওটি DRM-সুরক্ষিত।', 'यह वीडियो DRM सुरक्षित है।'],
  blocked: ['The website is blocking the server for now. Try again later.', 'ওয়েবসাইটটি আপাতত সার্ভারকে ব্লক করছে। পরে আবার চেষ্টা করুন।', 'वेबसाइट अभी सर्वर को रोक रही है। बाद में प्रयास करें।'],
  playlist: ['Paste a single video link, not a playlist.', 'প্লেলিস্ট নয়, একটি ভিডিওর লিংক দিন।', 'प्लेलिस्ट नहीं, एक वीडियो का लिंक दें।'],
  live: ['Live videos can be downloaded after they end.', 'লাইভ শেষ হওয়ার পর ডাউনলোড করা যাবে।', 'लाइव खत्म होने के बाद डाउनलोड करें।'],
  tooLarge: ['This file is larger than the allowed size.', 'ফাইলটি অনুমোদিত সাইজের চেয়ে বড়।', 'फ़ाइल तय सीमा से बड़ी है।'],
  busy: ['The server is busy. Try again in a moment.', 'সার্ভার ব্যস্ত। একটু পরে চেষ্টা করুন।', 'सर्वर व्यस्त है। थोड़ी देर बाद प्रयास करें।'],
  engine: ['The download engine is not installed on the server.', 'সার্ভারে ডাউনলোড ইঞ্জিন ইনস্টল করা নেই।', 'सर्वर पर डाउनलोड इंजन इंस्टॉल नहीं है।'],
  expired: ['This download expired. Please start again.', 'ডাউনলোডের সময় শেষ। আবার শুরু করুন।', 'डाउनलोड की अवधि खत्म हुई। फिर शुरू करें।'],
  network: ['Cannot reach the server. Check your connection.', 'সার্ভারে সংযোগ হচ্ছে না। ইন্টারনেট যাচাই করুন।', 'सर्वर से संपर्क नहीं हो रहा।'],
  folder: ['Could not save to that folder. Choose it again or use the default.', 'ওই ফোল্ডারে সেভ করা যায়নি। আবার বাছুন অথবা ডিফল্ট ব্যবহার করুন।', 'उस फ़ोल्डर में सहेजा नहीं जा सका। फिर चुनें या डिफ़ॉल्ट उपयोग करें।'],
  timeout: ['The server took too long. Please try again.', 'সার্ভার বেশি সময় নিচ্ছে। আবার চেষ্টা করুন।', 'सर्वर को बहुत समय लग रहा है। फिर प्रयास करें।'],
  failed: ['Download failed. Check the link and try again.', 'ডাউনলোড ব্যর্থ হয়েছে। লিংক যাচাই করে আবার চেষ্টা করুন।', 'डाउनलोड विफल। लिंक जाँचकर फिर प्रयास करें।']
};
export const errorText = (lang: Lang, code: string) => (errors[code] || errors.failed)[['en', 'bn', 'hi'].indexOf(lang)];
