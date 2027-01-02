'use strict';
const owner = 'badgujarkunal93-blip';
const revision = 'b518bb4d6042e5c87f373eca894f9c613ec2eaf8';
const form = document.querySelector('form');
const input = document.querySelector('#key');
const error = document.querySelector('#error');
const submit = form.querySelector('button');
if (window.top !== window.self) document.body.inert = true;
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

async function get(path, token) {
  const response = await fetch('https://api.github.com/' + path, {
    headers: {Authorization:'Bearer ' + token, Accept:'application/vnd.github+json'},
    credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(20000)
  });
  if (!response.ok) throw Error('Check the token, its expiry and access to both repositories.');
  return response.json();
}

async function asset(file, token) {
  const result = await get('repos/' + owner + '/rustpdf-notifications/contents/docs/notifications/' + file + '?ref=' + revision, token);
  return new TextDecoder().decode(Uint8Array.from(atob(result.content), c => c.charCodeAt(0)));
}

function attach(tag, type, source) {
  return new Promise((resolve, reject) => {
    const link = URL.createObjectURL(new Blob([source], {type}));
    const node = document.createElement(tag);
    node.onload = () => { URL.revokeObjectURL(link); resolve(); };
    node.onerror = () => { URL.revokeObjectURL(link); reject(Error('Reload and try again.')); };
    if (tag === 'link') {
      node.rel = 'stylesheet';
      node.href = link;
    } else node.src = link;
    document.head.append(node);
  });
}

form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled || window.top !== window.self) return;
  const token = input.value.trim();
  input.value = '';
  submit.disabled = true;
  error.hidden = true;
  submit.textContent = 'Checking access…';
  try {
    if (!token.startsWith('github_pat_')) throw Error('Enter a fine-grained GitHub token.');
    const user = await get('user', token);
    if (user.login !== owner) throw Error('Only the RustPDF owner can sign in.');
    const [html, css, api, app] = await Promise.all(
      ['index.html','style.css','api.js','app.js'].map(name => asset(name, token))
    );
    const template = document.createElement('template');
    template.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
    template.content.querySelectorAll('img').forEach(img => img.src = '../images/rustpdf.png');
    await attach('link','text/css',css);
    await attach('script','text/javascript',api);
    document.querySelector('link[rel=stylesheet]').remove();
    document.body.replaceChildren(template.content);
    document.title = 'RustPDF · Notifications';
    window.takeOwnerSession = () => token;
    await attach('script','text/javascript',app);
  } catch (e) {
    if (!form.isConnected) return location.reload();
    error.textContent = e.message;
    error.hidden = false;
  } finally {
    delete window.takeOwnerSession;
    submit.disabled = false;
    submit.textContent = 'Open dashboard';
  }
};
