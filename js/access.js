// The envelope contains a different authenticated ciphertext on each page.
(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const box = JSON.parse($('archive').textContent);
  const bytes = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
  const keyName = 'bioboro.access.' + box.salt;
  const savedKey = () => {
    try { return sessionStorage.getItem(keyName); } catch { return null; }
  };
  const clearKey = () => {
    try { sessionStorage.removeItem(keyName); } catch { /* no storage */ }
  };
  const subtle = window.crypto?.subtle;
  const lab = $('lab');
  const form = $('access');
  const pass = $('password');
  const hint = $('message').textContent;
  const submit = form.querySelector('.submit');
  let busy = false;

  async function derive(password) {
    const material = await subtle.importKey('raw', new TextEncoder().encode(password.toLowerCase()),
      'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({
      name: 'PBKDF2', salt: bytes(box.salt), iterations: 600000, hash: 'SHA-256'
    }, material, 256);
    const wrappingKey = await subtle.importKey('raw', bits, 'AES-GCM', false, ['decrypt']);
    for (const entry of box.keys) {
      try {
        const raw = await subtle.decrypt({name:'AES-GCM',iv:bytes(entry.iv)},wrappingKey,bytes(entry.data));
        return btoa(String.fromCharCode(...new Uint8Array(raw)));
      } catch (err) {
        if (err.name !== 'OperationError') throw err;
      }
    }
    throw new DOMException('Access denied','OperationError');
  }

  async function unlock(secret) {
    const key = await subtle.importKey('raw', bytes(secret), 'AES-GCM', false, ['decrypt']);
    const data = await subtle.decrypt({name: 'AES-GCM', iv: bytes(box.iv)}, key, bytes(box.data));
    return new TextDecoder().decode(data);
  }

  function openPage(html) {
    // Restore the original document, including script order and relative links.
    // Only authenticated HTML from this site's packer reaches the parser.
    lab.dispatchEvent(new Event('leave'));
    const base = document.querySelector('base');
    if (base) html = html.replace('<head>', () => '<head>' + base.outerHTML);
    document.open();
    document.write(html);
    document.close();
    const lock = document.createElement('button');
    lock.type = 'button';
    lock.textContent = 'Закрыть доступ';
    lock.style.cssText = 'background:none;border:1px solid currentColor;padding:8px 12px;cursor:pointer;color:var(--acid);font-size:13px';
    lock.onclick = () => { clearKey(); location.reload(); };
    document.querySelector('.footer-bottom')?.append(lock);
    window.addEventListener('pagehide', event => {
      if (event.persisted) document.documentElement.style.visibility = 'hidden';
    });
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      if (!savedKey()) location.reload();
      else document.documentElement.style.visibility = '';
    });
    if (location.hash) {
      try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); }
      catch { /* malformed fragment */ }
    }
  }

  const cached = savedKey();
  if (cached && subtle) {
    let html;
    try { html = await unlock(cached); } catch { clearKey(); }
    if (html) { openPage(html); return; }
  }

  function error(text) {
    lab.classList.add('invalid');
    pass.setAttribute('aria-invalid', 'true');
    $('message').textContent = text;
    pass.focus({preventScroll:true});
    pass.select();
  }

  function reveal(visible) {
    pass.type = visible ? 'text' : 'password';
    $('reveal').setAttribute('aria-label', visible ? 'Скрыть пароль' : 'Показать пароль');
    lab.classList.toggle('peeking', visible);
  }
  $('reveal').onclick = () => {
    reveal(pass.type === 'password');
    pass.focus({preventScroll:true});
  };
  pass.addEventListener('input', () => {
    lab.classList.remove('invalid');
    pass.removeAttribute('aria-invalid');
    $('message').textContent = $('message').dataset?.hint || hint;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (!pass.value) { error('Введи пароль для входа в Институт'); return; }
    if (!subtle) { error('Для входа открой сайт по HTTPS или на localhost'); return; }
    busy = true;
    pass.readOnly = true;
    submit.disabled = true;
    reveal(false);
    let secret, html;
    try {
      secret = await derive(pass.value);
      html = await unlock(secret);
    } catch (err) {
      busy = false;
      pass.readOnly = false;
      submit.disabled = false;
      if (err.name === 'OperationError') {
        error('Неверный пароль. Попробуй ещё раз');
        lab.dispatchEvent(new Event('split'));
      } else {
        error('Не удалось открыть архив. Обнови страницу');
      }
      return;
    }
    try { sessionStorage.setItem(keyName, secret); } catch { /* unlock this page only */ }
    pass.value = '';
    lab.classList.remove('invalid');
    lab.classList.add('accepted');
    $('message').textContent = 'Доступ разрешён. Добро пожаловать в Институт!';
    submit.querySelector('span').textContent = 'Открыто';
    lab.dispatchEvent(new Event('cleared'));
    if (!lab.classList.contains('paused')) await new Promise(done => setTimeout(done, 1050));
    openPage(html);
  });

  if (!subtle) $('message').textContent = 'Для входа открой сайт по HTTPS или на localhost';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('static')) {
    lab.classList.add('paused');
  }
  // A soft keyboard can shrink only the visual viewport, leaving CSS sizes intact.
  const viewport=window.visualViewport;
  if (viewport) {
    const keepInputVisible=()=>{
      const field=document.activeElement;
      if (field!==pass && field!==$('nickname')) return;
      const rect=field.getBoundingClientRect();
      if (rect.bottom>viewport.offsetTop+viewport.height-12 || rect.top<viewport.offsetTop+12) {
        field.scrollIntoView({block:'center',inline:'nearest'});
      }
    };
    viewport.addEventListener('resize',keepInputVisible);
    lab.addEventListener('leave',()=>viewport.removeEventListener('resize',keepInputVisible),{once:true});
  }
  document.body.hidden = false;
  // Optional scene. Authentication also works without animation or sound.
  const scene = document.createElement('script');
  scene.src = 'js/specimen.js?v=2026-12-29g';
  const skin = document.createElement('script');
  skin.src = 'js/softbody.js?v=2026-12-29e';
  skin.onload = skin.onerror = () => { if (lab.isConnected) document.head.append(scene); };
  document.head.append(skin);
})();
