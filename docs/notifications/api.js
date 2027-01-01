'use strict';
(() => {
  const repo = 'badgujarkunal93-blip/rustpdf';
  const root = 'https://api.github.com/repos/' + repo;
  const path = '/contents/announcement.json';
  const platforms = ['windows', 'linux', 'macos', 'android'];
  const check = (ok, error) => { if (!ok) throw new Error(error); };
  async function request(token, route, method = 'GET', body) {
    const headers = { Accept:'application/vnd.github+json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(root + route, {
      method, headers, body: body && JSON.stringify(body), redirect:'error',
      credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(25000)
    });
    if ([409,422].includes(response.status)) throw new Error('The feed changed or GitHub rejected this edit. Refresh before retrying.');
    if (response.status === 401) throw new Error('GitHub rejected this token. Check the token and expiry.');
    if (response.status === 403) throw new Error('Check repository permissions or try again after the GitHub rate limit resets.');
    check(response.ok, 'GitHub returned ' + response.status + '. Refresh and check the live message.');
    return response.json();
  }

  function validate(m) {
    if (m === null) return null;
    check(m && /^[a-zA-Z0-9_-]{1,64}$/.test(m.id) && typeof m.id === 'string', 'Invalid message ID.');
    const {id, title, text, kind, platforms: audience} = m;
    for (const [s, max] of [[title,60],[text,280]]) {
      check(typeof s === 'string' && s.trim() && [...s].length <= max && !/[\u0000-\u001f\u007f-\u009f]/.test(s), 'Use a title and message without line breaks or control characters.');
    }
    check(['app','star','custom'].includes(kind), 'Unknown message type.');
    check(Array.isArray(audience) && audience.length && audience.every(p => platforms.includes(p)), 'Select at least one platform.');
    const url = kind === 'star' ? 'https://github.com/' + repo : (m.url || '');
    if (url) {
      check(typeof url === 'string' && /^https:\/\//i.test(url) && url.length <= 512 && !/[\s\\]/.test(url), 'Use a valid HTTPS link.');
      const dest = new URL(url);
      check(!dest.username && !dest.password && dest.hostname, 'Links cannot contain credentials.');
    }
    check(kind !== 'app' || url, 'Add an HTTPS app link.');
    return {id, title:title.trim(), text:text.trim(), kind, url, platforms:[...new Set(audience)]};
  }

  function latest(releases) {
    const found = {};
    for (const r of releases) {
      if (r.draft !== false || r.prerelease !== false) continue;
      const match = /^(?:(desktop|macos|linux|android)-)?v(\d+\.\d+\.\d+)$/.exec(r.tag_name);
      if (!match) continue;
      const [,prefix,v] = match;
      const files = new Set(r.assets.filter(a => a.state === 'uploaded' && a.size > 0).map(a => a.name));
      const eligible = {
        windows: !prefix && ['RustPDF-'+v+'-Setup-x64.exe','RustPDF-'+v+'-Standalone-x64.exe','RustPDF-windows-x64-portable.zip'].some(f => files.has(f)),
        linux: [undefined,'desktop','linux'].includes(prefix) && files.has('RustPDF-linux-x64.tar.gz'),
        macos: [undefined,'desktop','macos'].includes(prefix) && files.has('RustPDF-macOS-universal.dmg'),
        android: (!prefix || prefix === 'android') && files.has('RustPDF-'+v+'-universal.apk')
      };
      for (const p of platforms) {
        if (eligible[p] && (!found[p] || v.localeCompare(found[p].version,'en',{numeric:true}) > 0)) found[p]={release:r,version:v};
      }
    }
    return found;
  }

  async function read(token) {
    const [file,releases,permissions] = await Promise.all([
      request(token,path+'?ref=notifications'),request(token,'/releases?per_page=100'),
      token ? request(token,'') : null
    ]);
    if (token) check(permissions.permissions?.push, 'Use an account with write access to RustPDF.');
    const feed = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content), c=>c.charCodeAt(0))));
    check(feed.schema === 1 && file.sha,'Unrecognized feed. No changes made.');
    const found = latest(releases);
    const versions = Object.fromEntries(platforms.map(p => [p,found[p]?.version || null]));
    return {windows:found.windows?.release, state:{revision:file.sha, message:validate(feed.message), versions, updatedAt:feed.updatedAt}};
  }

  // Existing Windows clients read a single plain-text marker from stable release notes.
  function legacyBody(body,previous,next) {
    const marker = /^[ \t]*<!-- rustpdf-message:(\{.*\}) -->[ \t]*\r?$/gm;
    const existing = [...body.matchAll(marker)];
    check(existing.length <= 1 && existing.length === (body.match(/<!-- rustpdf-message:/g)||[]).length, 'Unexpected Windows controls.');
    if (existing.length) {
      const current = JSON.parse(existing[0][1]);
      check(current.id === previous?.id || current.id === next?.id, 'A separate Windows notice is active.');
    }
    const notes = body.replace(marker,'');
    if (!next?.platforms.includes('windows')) return notes;
    const json = JSON.stringify({id:next.id,title:next.title,text:next.text})
      .replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('--','\\u002d\\u002d');
    return notes.trimEnd()+'\n\n<!-- rustpdf-message:'+json+' -->';
  }

  async function publish(token, revision, input) {
    check(token, 'Connect GitHub first.');
    const message = validate(input);
    const {state,windows} = await read(token);
    check(state.revision === revision,'Another edit was published. Refresh before sending.');
    const updatedAt = new Date().toISOString();
    const encoded = new TextEncoder().encode(JSON.stringify({schema:1,message,updatedAt},null,2)+'\n');
    const result = await request(token,path,'PUT',{
      branch:'notifications',sha:revision,content:btoa(String.fromCharCode(...encoded)),
      message:message ? 'Publish RustPDF notice '+message.id : 'Withdraw RustPDF notice'
    });
    const status={...state,message,updatedAt,revision:result.content.sha};
    if (message?.platforms.includes('windows') || state.message?.platforms.includes('windows')) {
      try {
        check(windows && Number.isSafeInteger(windows.id),'No stable Windows release.');
        const route='/releases/'+windows.id;
        const current=await request(token,route);
        check(!current.draft && !current.prerelease && current.tag_name===windows.tag_name && current.body===windows.body,'Windows release changed.');
        const body=legacyBody(current.body||'',state.message,message);
        if (body!==current.body) {
          const saved=await request(token,route,'PATCH',{body});
          check(saved.body.replaceAll('\r\n','\n')===body.replaceAll('\r\n','\n'),'Check release notes.');
        }
      } catch {
        status.warning='The feed was saved. Older Windows clients may still show the previous notice. Check the latest Windows release notes.';
      }
    }
    return status;
  }
  const client=Object.freeze({load:async token=>(await read(token)).state,publish});
  if (typeof window !== 'undefined') window.notifyApi=client;
  else module.exports=client;
})();
