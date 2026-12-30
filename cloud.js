// Keeps a signed-in user's songs and tries in their account (Cloud Firestore), next to the copy in the browser.
// Pitch, time and score only. No voice is ever recorded, here or in the browser.
import { firebaseConfig } from './firebase-config.js';
const V = 'https://www.gstatic.com/firebasejs/13.5.1/', KINDS = ['songs', 'takes'], MAX = 950000;
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

const stream = async (data, S) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(S)).arrayBuffer());
const pack = o => stream(JSON.stringify(o), new CompressionStream('gzip'));
const unpack = async b => JSON.parse(new TextDecoder().decode(await stream(b, new DecompressionStream('gzip'))));

export async function openCloud(app) {
  const F = await import(V + 'firebase-firestore-lite.js'), db = F.getFirestore(app), L = window.Local;
  if (window.SINGSONG_DB_EMULATOR && location.hostname === '127.0.0.1') F.connectFirestoreEmulator(db, '127.0.0.1', window.SINGSONG_DB_EMULATOR);
  let uid = null, busy = null, again = false, timer = 0, last = 0;
  const at = (k, id) => F.doc(db, 'users', uid, k, id);
  const tell = s => dispatchEvent(new CustomEvent('singsong-sync', { detail: s }));

  async function push(me) {
    for (const k of KINDS) for (const r of await L.dirty(k, me)) {
      if (uid !== me) return;
      const { own, dirty, ...rest } = r, b = await pack(rest);
      if (b.length > MAX) { await L.keep(k, r.id, dirty); continue; } // too large for one record: stays in this browser
      await F.setDoc(at(k, r.id), { data: F.Bytes.fromUint8Array(b), up: F.serverTimestamp() });
      await L.clean(k, r.id, dirty);
    }
    for (const x of L.gone(me)) { if (uid !== me) return; await F.setDoc(at(x.k, x.id), { gone: true, up: F.serverTimestamp() }); L.forget(me, x); }
  }
  async function pull(me) { // only what changed since last time
    let n = 0;
    for (const k of KINDS) for (let more = true; more;) {
      const key = `sync-${me}-${k}`, c = get(key), base = [F.collection(db, 'users', me, k), F.orderBy('up'), F.limit(50)];
      const q = await F.getDocs(F.query(...base, ...(c ? [F.where('up', '>', new F.Timestamp(c[0], c[1]))] : [])));
      if (uid !== me) return n;
      for (const d of q.docs) { const v = d.data(); n += await L.apply(k, me, d.id, v.gone ? null : await unpack(v.data.toUint8Array())); put(key, [v.up.seconds, v.up.nanoseconds]); }
      more = q.size === 50;
    }
    return n;
  }
  async function sync() {
    if (!uid) return; if (busy) { again = true; return busy; }
    const me = uid; last = Date.now(); tell('busy');
    busy = (async () => {
      try { await push(me); if (await pull(me)) L.changed(); if (uid === me) tell('ok'); }
      catch (e) { console.warn('Hindi na-sync', e.code || e); if (uid === me) tell(e.code === 'permission-denied' ? 'closed' : e.code === 'resource-exhausted' ? 'full' : 'offline'); }
    })();
    await busy; busy = null; if (again) { again = false; return sync(); }
  }
  addEventListener('singsong-local', () => { if (uid) tell('busy'); clearTimeout(timer); timer = setTimeout(sync, 2000); });
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 60000) sync(); });

  return {
    flush: () => Promise.race([sync(), new Promise(r => setTimeout(r, 4000))]), // last save before signing out
    async user(id) { uid = id; if (id) await sync(); },
    async erase(id) { // before the account itself is deleted
      uid = null; await busy;
      for (const k of KINDS) for (;;) {
        const q = await F.getDocs(F.query(F.collection(db, 'users', id, k), F.limit(200))); if (!q.size) break;
        const b = F.writeBatch(db); q.docs.forEach(d => b.delete(d.ref)); await b.commit();
      }
      for (const k of KINDS) try { localStorage.removeItem(`sync-${id}-${k}`); } catch (e) { }
      await L.wipe(id);
    }
  };
}
export const enabled = !!firebaseConfig;
