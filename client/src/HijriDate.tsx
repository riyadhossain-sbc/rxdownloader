import { useEffect, useState } from 'react';
import { Moon } from 'lucide-react';

// Bangladesh follows local moon sighting, usually one day behind the Saudi (Umm al-Qura) calendar.
// If the date shown is off by a day in some month, change this to 0 or -2.
const BD_OFFSET_DAYS = -1;

const months = ['মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'];
const digits = (n: number) => n.toLocaleString('bn-BD', { useGrouping: false });

function hijri(now: Date) {
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'numeric', year: 'numeric' })
    .formatToParts(new Date(now.getTime() + BD_OFFSET_DAYS * 86_400_000));
  const get = (type: string) => parseInt(parts.find(p => p.type === type)?.value || '', 10);
  const [day, month, year] = [get('day'), get('month'), get('year')];
  // Old browsers without the Islamic calendar would give a Gregorian year; show nothing then.
  return year > 1400 && year < 1600 ? `${digits(day)} ${months[month - 1]} ${digits(year)} হিজরি` : '';
}

export function HijriDate() {
  const [text, setText] = useState(() => hijri(new Date()));
  useEffect(() => { const timer = setInterval(() => setText(hijri(new Date())), 60_000); return () => clearInterval(timer); }, []);
  return text ? <div className="hijri-date" lang="bn"><Moon size={15}/>{text}</div> : null;
}
