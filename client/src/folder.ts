// "Choose a folder" uses the File System Access API (desktop Chrome, Edge and Opera).
export type Folder = FileSystemDirectoryHandle & { requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState> };
type Picker = { showDirectoryPicker(o: { mode: 'readwrite'; id: string }): Promise<Folder> };

export const folderSupported = 'showDirectoryPicker' in window;
export const pickFolder = () => (window as unknown as Picker).showDirectoryPicker({ mode: 'readwrite', id: 'rx-downloads' });

// The chosen folder is remembered in IndexedDB (handles cannot go into localStorage).
function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest) {
  return new Promise<T | undefined>(resolve => {
    try {
      const open = indexedDB.open('rx-downloader', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('settings');
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const tx = open.result.transaction('settings', mode);
        const request = work(tx.objectStore('settings'));
        tx.oncomplete = () => { resolve(request.result as T); open.result.close(); };
        tx.onerror = tx.onabort = () => { resolve(undefined); open.result.close(); };
      };
    } catch { resolve(undefined); }
  });
}
export const loadFolder = () => store<Folder>('readonly', s => s.get('folder'));
export const rememberFolder = (f: Folder | null) => store('readwrite', s => f ? s.put(f, 'folder') : s.delete('folder'));

// Never overwrite an existing file: "video.mp4" becomes "video (1).mp4".
async function freeName(folder: Folder, name: string) {
  const dot = name.lastIndexOf('.');
  const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let i = 0; ; i++) {
    const candidate = i ? `${base} (${i})${ext}` : name;
    try { await folder.getFileHandle(candidate); }
    catch (e) {
      if ((e as DOMException).name === 'NotFoundError') return candidate;
      if ((e as DOMException).name !== 'TypeMismatchError') throw e;
    }
  }
}

export async function saveToFolder(folder: Folder, url: string, name: string, signal: AbortSignal, onProgress: (percent: number) => void) {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error('File request failed');
  const total = Number(res.headers.get('content-length')) || 0;
  const filename = await freeName(folder, name);
  const writable = await (await folder.getFileHandle(filename, { create: true })).createWritable();
  let received = 0;
  const meter = new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, out) {
    received += chunk.byteLength;
    if (total) onProgress(Math.min(99, Math.floor(received / total * 100)));
    out.enqueue(chunk);
  } });
  try { await res.body.pipeThrough(meter).pipeTo(writable, { signal }); }
  catch (e) { await folder.removeEntry(filename).catch(() => {}); throw e; }
  return filename;
}
