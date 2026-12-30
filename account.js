// Accounts: Google or email sign-in through Firebase Authentication.
// The game works the same without an account.
import { firebaseConfig } from './firebase-config.js';
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
const $ = i => document.getElementById(i);

const ERR = {
  'auth/invalid-credential': 'Mali ang email o password.',
  'auth/wrong-password': 'Mali ang email o password.',
  'auth/user-not-found': 'Mali ang email o password.',
  'auth/email-already-in-use': 'May account na ang email na iyan. Mag-login na lang.',
  'auth/invalid-email': 'Hindi tama ang email.',
  'auth/weak-password': 'Mahina ang password. 8 characters pataas.',
  'auth/password-does-not-meet-requirements': 'Mahina ang password. Habaan at haluan ng numero.',
  'auth/too-many-requests': 'Sobrang daming subok. Maghintay muna ng ilang minuto.',
  'auth/network-request-failed': 'Walang internet. Subukan ulit.',
  'auth/popup-blocked': 'Hinarang ng browser ang popup. Payagan ito, saka ulitin.',
  'auth/unauthorized-domain': 'Hindi pa naka-allow ang site na ito sa Firebase.',
  'auth/operation-not-allowed': 'Hindi pa naka-on ang ganitong login sa Firebase.',
  'auth/requires-recent-login': 'Para ligtas: mag-logout, mag-login ulit, saka burahin.',
  'auth/user-disabled': 'Naka-disable ang account na ito.'
};
const QUIET = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

async function boot() {
  if (!firebaseConfig) { dispatchEvent(new CustomEvent('singsong-user', { detail: 'off' })); return; }
  const [{ initializeApp }, A] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js')]);
  const auth = A.getAuth(initializeApp(firebaseConfig));
  auth.languageCode = 'fil';
  if (window.SINGSONG_AUTH_EMULATOR && location.hostname === '127.0.0.1') A.connectAuthEmulator(auth, window.SINGSONG_AUTH_EMULATOR, { disableWarnings: true });

  let cloud = null; const ready = import('./cloud.js').then(m => m.openCloud(auth.app)).then(c => cloud = c).catch(e => console.warn('Hindi na-load ang pag-save', e));
  let creating = false;
  const say = (t, ok) => { for (const i of ['acMsg', 'acMsg2']) { $(i).textContent = t; $(i).className = ok ? 'msg ok' : 'msg'; } };
  const run = async (f, done) => {
    say(''); $('p-login').inert = $('p-account').inert = true;
    try { await f(); if (done) say(done, true); return true; }
    catch (e) { if (!QUIET.includes(e.code)) say(ERR[e.code] || 'May mali. Subukan ulit.'); return false; }
    finally { $('p-login').inert = $('p-account').inert = false; }
  };
  const mode = c => {
    creating = c; say('');
    $('acName').parentElement.hidden = !c; $('acName').required = c;
    $('acGo').textContent = c ? 'Gumawa ng account' : 'Pumasok';
    $('acSwap').textContent = c ? 'May account na ako' : 'Gumawa ng account';
    $('acForgot').hidden = c;
    $('acPass').autocomplete = c ? 'new-password' : 'current-password'; $('acPass').minLength = c ? 8 : 1;
  };
  const show = u => {
    const n = u && (u.displayName || u.email.split('@')[0]);
    $('acOpen').textContent = u ? n[0].toUpperCase() : 'Mag-login';
    $('acOpen').setAttribute('aria-label', u ? 'Account ni ' + n : 'Mag-login');
    $('acSure').hidden = true;
    if (u) {
      $('acInit').textContent = n[0].toUpperCase(); $('acWho').textContent = n; $('acMail').textContent = u.email;
      $('acChange').hidden = !u.providerData.some(p => p.providerId === 'password');
    } else mode(creating);
    window.singsongUser = u ? { uid: u.uid, name: n } : null;
    dispatchEvent(new CustomEvent('singsong-user', { detail: window.singsongUser }));
  };

  A.onAuthStateChanged(auth, u => { show(u); $('acOpen').hidden = false; $('acBox').inert = false; ready.then(() => cloud && auth.currentUser === u && cloud.user(u ? u.uid : null)); });
  $('acSwap').onclick = () => mode(!creating);
  $('acGoogle').onclick = () => run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()));
  $('acForm').onsubmit = async e => {
    e.preventDefault();
    const mail = $('acEmail').value.trim(), pw = $('acPass').value, name = $('acName').value.trim();
    await run(async () => {
      if (!creating) return A.signInWithEmailAndPassword(auth, mail, pw);
      const { user } = await A.createUserWithEmailAndPassword(auth, mail, pw);
      await A.updateProfile(user, { displayName: name }); show(user);
      A.sendEmailVerification(user).catch(() => {});
    });
    $('acPass').value = '';
  };
  $('acForgot').onclick = () => {
    const m = $('acEmail').value.trim();
    if (!m) { say('Ilagay muna ang email mo.'); $('acEmail').focus(); return; }
    run(() => A.sendPasswordResetEmail(auth, m), 'Kung may account ang email na iyan, may link na ipinadala. Tingnan din ang spam.');
  };
  $('acChange').onclick = () => run(() => A.sendPasswordResetEmail(auth, auth.currentUser.email), 'May link na ipinadala sa email mo. Tingnan din ang spam.');
  $('acLogout').onclick = () => { creating = false; run(async () => { if (cloud) await cloud.flush(); await A.signOut(auth); }); };
  $('acDel').onclick = () => { $('acSure').hidden = false; };
  $('acNo').onclick = () => { $('acSure').hidden = true; };
  $('acYes').onclick = () => { creating = false; run(async () => {
      const u = auth.currentUser; // a fresh login is needed, so check that before anything is erased
      if (Date.now() - Date.parse(u.metadata.lastSignInTime) > 4 * 60000) throw { code: 'auth/requires-recent-login' };
      await ready; if (cloud) await cloud.erase(u.uid).catch(e => { if (e.code !== 'permission-denied') throw e; return window.Local.wipe(u.uid); });
      await A.deleteUser(u);
    }); };
}
boot().catch(e => { console.warn('Hindi na-load ang account system', e); $('acMsg').textContent = 'Hindi ma-load ang login. Tingnan ang internet, saka i-refresh.'; });
