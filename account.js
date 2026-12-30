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
  if (!firebaseConfig) return;
  const [{ initializeApp }, A] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js')]);
  const auth = A.getAuth(initializeApp(firebaseConfig));
  auth.languageCode = 'fil';
  if (window.SINGSONG_AUTH_EMULATOR && location.hostname === '127.0.0.1') A.connectAuthEmulator(auth, window.SINGSONG_AUTH_EMULATOR, { disableWarnings: true });

  let creating = false;
  const say = (t, ok) => { $('acMsg').textContent = t; $('acMsg').className = ok ? 'ok' : ''; };
  const run = async (f, done) => {
    say(''); $('acBox').inert = true;
    try { await f(); if (done) say(done, true); return true; }
    catch (e) { if (!QUIET.includes(e.code)) say(ERR[e.code] || 'May mali. Subukan ulit.'); return false; }
    finally { $('acBox').inert = false; }
  };
  const mode = c => {
    creating = c; say('');
    $('acTitle').textContent = c ? 'Gumawa ng account' : 'Mag-login';
    $('acName').parentElement.hidden = !c; $('acName').required = c;
    $('acGo').textContent = c ? 'Gumawa ng account' : 'Mag-login';
    $('acSwap').textContent = c ? 'May account na? Mag-login' : 'Wala pang account? Gumawa';
    $('acForgot').hidden = c;
    $('acPass').autocomplete = c ? 'new-password' : 'current-password'; $('acPass').minLength = c ? 8 : 1;
  };
  const show = u => {
    const n = u && (u.displayName || u.email.split('@')[0]);
    $('acOpen').textContent = u ? n : 'Mag-login';
    $('acOut').hidden = !!u; $('acIn').hidden = !u; $('acSure').hidden = true;
    if (u) { $('acTitle').textContent = 'Account mo'; $('acWho').textContent = n; $('acMail').textContent = u.email; }
    else mode(creating);
    window.singsongUser = u ? { uid: u.uid, name: n } : null;
    dispatchEvent(new CustomEvent('singsong-user', { detail: window.singsongUser }));
  };

  A.onAuthStateChanged(auth, u => { show(u); $('acOpen').hidden = false; });
  $('acOpen').onclick = () => { say(''); $('account').showModal(); };
  $('acX').onclick = () => $('account').close();
  $('account').addEventListener('click', e => { if (e.target === $('account')) $('account').close(); });
  $('acSwap').onclick = () => mode(!creating);
  $('acGoogle').onclick = async () => { if (await run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()))) if (auth.currentUser) $('account').close(); };
  $('acForm').onsubmit = async e => {
    e.preventDefault();
    const mail = $('acEmail').value.trim(), pw = $('acPass').value, name = $('acName').value.trim();
    const ok = await run(async () => {
      if (!creating) return A.signInWithEmailAndPassword(auth, mail, pw);
      const { user } = await A.createUserWithEmailAndPassword(auth, mail, pw);
      await A.updateProfile(user, { displayName: name }); show(user);
      A.sendEmailVerification(user).catch(() => {});
    });
    $('acPass').value = '';
    if (ok) $('account').close();
  };
  $('acForgot').onclick = () => {
    const m = $('acEmail').value.trim();
    if (!m) { say('Ilagay muna ang email mo.'); $('acEmail').focus(); return; }
    run(() => A.sendPasswordResetEmail(auth, m), 'Kung may account ang email na iyan, may link na ipinadala. Tingnan din ang spam.');
  };
  $('acLogout').onclick = async () => { creating = false; if (await run(() => A.signOut(auth))) $('account').close(); };
  $('acDel').onclick = () => { $('acSure').hidden = false; };
  $('acNo').onclick = () => { $('acSure').hidden = true; };
  $('acYes').onclick = async () => { creating = false; if (await run(() => A.deleteUser(auth.currentUser))) $('account').close(); };
}
boot().catch(e => console.warn('Hindi na-load ang account system', e));
