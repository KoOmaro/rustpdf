(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const platforms = {windows:'Windows', macos:'macOS', linux:'Linux', android:'Android'};
  const repo = 'https://github.com/badgujarkunal93-blip/rustpdf';
  const templates = () => ({
    star: { title:'Enjoying RustPDF?', text:'A star on GitHub helps more people discover RustPDF. If it’s been useful to you, we’d love your support.', url:repo },
    app: { title:'Try our new app', text:'', url:'' },
    custom: { title:'', text:'', url:'' }
  });
  const local = location.hostname === '127.0.0.1' && window.notifyApi?.local === true;
  $('#connect').hidden = local;
  let token = local ? 'local' : '', feed, pending, kind = 'star', drafts = templates(), busy = false, nextAction;
  const form = $('#compose');
  const names = ids => ids.map(id => platforms[id]).join(', ');
  const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  for (const [id, label] of Object.entries(platforms)) {
    $('.audience').insertAdjacentHTML('beforeend','<label><input type="checkbox" checked value="'+id+'"><span>'+icon(id)+label+icon('check')+'</span></label>');
    $('#versions').insertAdjacentHTML('beforeend','<div class="version">'+icon(id)+'<b>'+label+'</b><span id="v-'+id+'">…</span></div>');
    $('#v-'+id).parentNode.querySelector('svg').classList.add(id);
  }
  function notice(id, message='', error=false) {
    const node = $('#'+id);
    node.hidden = !message;
    node.textContent = message;
    node.classList.toggle('error',error);
  }
  function showFeed(data) {
    feed = data;
    const m = data.message;
    $('.status').classList.toggle('active',!!m);
    $('#live').textContent = m ? 'Published announcement' : 'Announcement feed';
    $('#headline').textContent = m?.title || 'No active announcement';
    $('#currentBody').textContent = m?.text || '';
    $('#currentMeta').textContent = m ? [names(m.platforms), data.updatedAt && new Date(data.updatedAt).toLocaleString(), m.url].filter(Boolean).join(' · ') : '';
    $('#withdraw').hidden = !m;
    for (const id of Object.keys(platforms)) {
      const value = data.versions[id];
      $('#v-'+id).textContent = value ? 'v'+value.replace(/^v/,'') : 'Unavailable';
    }
    $('#permission').textContent = token ? 'Connected' : 'View only';
    $('#permission').classList.toggle('connected',!!token);
    $('#connect span').textContent = token ? 'Disconnect' : 'Connect GitHub';
    notice('feedback',data.warning,!!data.warning);
  }
  function lock(value) {
    busy = value;
    for (const id of ['refresh','authorize','review','withdraw','connect','commit']) $('#'+id).disabled = value;
    $('#authorize').textContent = value ? 'Connecting…' : 'Connect';
  }
  async function refresh(credential = token, connecting = false) {
    if (busy) return;
    lock(true);
    notice('authError');
    try {
      const data = await window.notifyApi.load(credential);
      if (connecting && !$('#auth').open) return;
      token = credential;
      showFeed(data);
      if (connecting) $('#auth').close();
    } catch (e) {
      const err = e.message || 'Could not reach GitHub. Try again.';
      notice(connecting?'authError':'feedback',err,true);
      if (!feed) {
        $('#headline').textContent = 'Cannot read announcement feed';
        all('#versions span').forEach(el=>el.textContent='—');
      }
      return;
    } finally {
      lock(false);
    }
    if (token && connecting && nextAction) review(nextAction);
  }
  $('#connect').onclick = () => {
    nextAction = null;
    if (!token) return $('#auth').showModal();
    token = '';
    $('#permission').textContent = 'View only';
    $('#permission').classList.remove('connected');
    $('#connect span').textContent = 'Connect GitHub';
    refresh();
  };
  $('#refresh').onclick = () => refresh();
  $('#auth').onclose = () => { $('#token').value = ''; notice('authError'); };
  $('#signIn').onsubmit = event => {
    event.preventDefault();
    const credential = $('#token').value.trim();
    $('#token').value = '';
    if (!credential.startsWith('github_pat_')) return notice('authError','Enter a fine-grained GitHub token.');
    refresh(credential,true);
  };
  all('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
  function choose(value) {
    kind = value;
    const draft = drafts[kind];
    $('#title').value = draft.title;
    $('#message').value = draft.text;
    $('#url').value = draft.url;
    $('#linkArea').hidden = kind==='star';
    $('#urlHint').textContent = kind==='app' ? 'Required · HTTPS' : 'Optional · HTTPS';
    draw();
  }
  function draw() {
    const draft = drafts[kind] = {title:$('#title').value, text:$('#message').value, url:kind==='star'?repo:$('#url').value.trim()};
    $('#titleCount').textContent = [...draft.title].length+' / 60';
    $('#messageCount').textContent = [...draft.text].length+' / 280';
    $('#previewTitle').textContent = draft.title.trim() || 'Your title';
    $('#previewText').textContent = draft.text.trim() || 'Your message will appear here.';
    $('#action').textContent = kind==='star' ? 'Star on GitHub' : draft.url ? 'Open link' : '';
    $('#dismiss').textContent = $('#action').textContent ? 'Dismiss' : 'Got it';
    notice('issue');
  }
  form.oninput = e => e.target.name==='kind' ? choose(e.target.value) : draw();
  $('#reset').onclick = () => {
    drafts[kind] = templates()[kind];
    all('.audience input').forEach(el=>el.checked=true);
    choose(kind);
  };
  for (const mode of ['day','night']) {
    $('#'+mode).onclick = () => {
      $('#stage').classList.toggle('dark',mode==='night');
      all('.modes button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.id===mode)));
    };
  }
  function message() {
    const platforms = all('.audience input:checked').map(el=>el.value);
    const draft = drafts[kind];
    const title = draft.title.trim(), text = draft.text.trim().replace(/[\r\n\t]+/g,' ');
    let url = draft.url;
    if (!title || [...title].length>60 || !text || [...text].length>280 || /[\x00-\x1f\x7f-\x9f]/.test(title+text)) {
      throw new Error('Enter a title of up to 60 characters and a message of up to 280 characters.');
    }
    if (!platforms.length) throw new Error('Select at least one platform.');
    if (kind==='app' || url) {
      let parsed;
      try { parsed = new URL(url); } catch {}
      if (!/^https:\/\//i.test(url) || !parsed || parsed.username || parsed.password || parsed.href.length>512 || /[\s\\]/.test(url)) {
        throw new Error('Enter an HTTPS link without credentials or spaces, up to 512 characters.');
      }
      url = parsed.href;
    }
    return {id:crypto.randomUUID(), kind, title, text, url, platforms};
  }
  function review(action) {
    nextAction = null;
    const withdrawing = action==='withdraw';
    try {
      pending = withdrawing ? null : message();
    } catch (e) { return notice('issue',e.message,true); }
    if (!token) {
      nextAction = action;
      return $('#auth').showModal();
    }
    if (withdrawing && !feed.message) return notice('feedback','The feed is already empty.');
    const m = withdrawing ? feed.message : pending;
    $('#confirmTitle').textContent = withdrawing ? 'Withdraw announcement?' : 'Publish announcement?';
    $('#summary h3').textContent = m.title;
    $('#summary p').textContent = m.text;
    $('#summary span').textContent = [names(m.platforms),m.url].filter(Boolean).join(' · ');
    $('#warning').textContent = withdrawing
      ? 'Apps stop offering this message after their next successful check. The message remains in public GitHub history.'
      : (feed.message ? 'This replaces the current announcement across all platforms, including unselected ones. ' : '')+
        'The message will be public in GitHub history. Selected apps can display it at their next successful check. Publishing again creates a new notification.';
    $('#commit').textContent = withdrawing ? 'Withdraw' : 'Publish';
    $('#confirm').showModal();
  }
  form.onsubmit = e => { e.preventDefault(); review('publish'); };
  $('#withdraw').onclick = () => review('withdraw');
  $('#commit').onclick = async () => {
    if (busy || !token || !feed || !$('#confirm').open) return;
    lock(true);
    $('#confirm').close();
    notice('feedback', pending ? 'Publishing…' : 'Withdrawing…');
    $('#feedback').scrollIntoView({block:'nearest'});
    try {
      const data = await window.notifyApi.publish(token, feed.revision, pending);
      showFeed(data);
      if (!data.warning) notice('feedback',pending ? 'Announcement published. Apps can pick it up on their next check.' : 'Announcement withdrawn.');
    } catch (e) {
      notice('feedback',(e.message || 'Could not verify the change.')+' Refresh before retrying.',true);
    } finally {
      pending = null;
      lock(false);
    }
  };
  window.addEventListener('pagehide',()=>{ token=''; $('#token').value=''; });
  window.addEventListener('pageshow',e=>{ if(e.persisted) location.reload(); });
  choose(kind);
  if (window.self===window.top) refresh();
  else { document.body.inert=true; notice('feedback','Open this dashboard in its own tab.',true); }
})();
