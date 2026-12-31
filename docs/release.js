const repo = 'badgujarkunal93-blip/rustpdf';
const api = 'https://api.github.com/repos/' + repo;

const formats = {
  installer: ['Windows installer', /^RustPDF-[\d.]+-Setup-x64\.exe$/i],
  portable: ['Portable ZIP', /^RustPDF-windows-x64-portable\.zip$/i],
  standalone: ['Standalone EXE', /^RustPDF-[\d.]+-Standalone-x64\.exe$/i],
  linux: ['Linux archive'],
  macos: ['Mac DMG'],
  android: ['Android APK'],
  checksums: ['Checksums', /^SHA256SUMS\.txt$/i]
};
async function github(path) {
  const response = await fetch(api + path, {cache:'no-cache', signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('GitHub unavailable');
  return response.json();
}
async function downloadTotal() {
  let total = 0;
  for (let page = 1; ; page++) {
    const releases = await github('/releases?per_page=100&page=' + page);
    for (const release of releases) {
      if (release.draft) continue;
      for (const asset of release.assets) {
        if (asset.state === 'uploaded' && /\.(apk|exe|dmg|zip|tar\.gz)$/i.test(asset.name)) {
          total += asset.download_count;
        }
      }
    }
    if (releases.length < 100) return total;
  }
}

// Keep the last published counts visible if GitHub is unavailable.
let lastCount = 0;
function refreshStats() {
  if (document.hidden || Date.now() - lastCount < 300000) return;
  lastCount = Date.now();
  github('').then(({stargazers_count: count}) => {
    if (!Number.isInteger(count)) return;
    document.querySelectorAll('[data-stars]').forEach(el => {
      el.textContent = count.toLocaleString();
    });
    document.querySelector('.repo-stats [data-stars]').parentElement.title = 'See GitHub stargazers';
  }).catch(() => {});
  downloadTotal().then(count => {
    if (!Number.isInteger(count)) return;
    const el = document.querySelector('[data-downloads]');
    el.textContent = count.toLocaleString();
    el.parentElement.title = 'App downloads across all GitHub releases, excluding checksums';
  }).catch(() => {});
}
refreshStats();
setInterval(refreshStats, 300000);
document.addEventListener('visibilitychange', refreshStats);

const dialog = document.querySelector('#support');
const proceed = document.querySelector('#continue');
const links = document.querySelectorAll('[data-kind]');
const setup = document.querySelector('#linux-setup');
function showSetup() {
  if (location.hash === '#linux-setup') setup.open = true;
}
showSetup();
window.addEventListener('hashchange', showSetup);
document.querySelector('a[href="#linux-setup"]').addEventListener('click', () => { setup.open = true; });
const windowsTag = document.querySelector('[data-kind="installer"]').href.split('/download/')[1].split('/')[0];
let lookup;
let checked = 0;
function refresh() {
  if (lookup && Date.now() - checked < 60000) return lookup;
  checked = Date.now();
  lookup = github('/releases/tags/' + windowsTag).catch(() => null).then(release => {
    document.querySelector('#version').textContent = 'Windows ' + windowsTag;
    for (const link of links) {
      const kind = link.dataset.kind;
      // Only Windows downloads use assets from the Windows release.
      if (!formats[kind][1]) continue;
      const file = release?.assets.find(a => a.state === 'uploaded' && formats[kind][1].test(a.name));
      if (!file) continue;
      link.href = file.browser_download_url;
      const size = link.querySelector('small');
      if (size) size.textContent = (file.size / 1e6).toFixed(2) + ' MB ↓';
    }
  });
  return lookup;
}
refresh();

for (const link of links) {
  if (link.dataset.kind === 'checksums') continue;
  link.addEventListener('click', event => {
    if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.dataset.kind === 'linux') setup.open = true;
    document.querySelector('#choice').textContent = formats[link.dataset.kind][0];
    proceed.href = link.href;
    dialog.showModal();
    offerStar();
  });
}
proceed.addEventListener('click', () => dialog.close());

// Move the actual button icon from the palms to its final position.
// The path hugs the left margin to keep the text and both links clear.
const star = dialog.querySelector('.gold-star');
const scene = dialog.querySelector('.doom');
function offerStar() {
  const box = dialog.getBoundingClientRect();
  const hero = scene.getBoundingClientRect();
  const icon = star.ownerSVGElement.getBoundingClientRect();
  const x = icon.left + icon.width / 2;
  const y = icon.top + icon.height / 2;
  const dx = hero.left + hero.width / 2 - x;
  const dy = hero.top + hero.height * .69 - y;
  const edge = box.left + 18 - x;
  const gentle = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = [];
  function pose(time, left, top, size, angle, opacity = 1) {
    frames.push({offset:time / 4500, opacity,
      transform:'translate('+left+'px,'+top+'px) rotate('+angle+'deg) scale('+size+')'});
  }
  pose(0, dx, dy, 0, 0, 0);
  pose(2120, dx, dy, 0, 0, 0);
  pose(2530, dx, dy, 1.4, -12);
  pose(2810, dx, dy - 5, 2.8, 6);
  pose(3100, dx, dy, 2.35, 0);
  pose(3410, dx, dy - 4, 2.45, 0);
  if (gentle) {
    pose(3740, dx, dy, 2, 0, 0);
    pose(3750, 0, 0, .8, 0, 0);
  } else {
    for (let i = 1; i < 40; i++) {
      const t = i / 40;
      const u = 1 - t;
      const left = edge + (dx-edge)*u**6 - edge*t**9;
      const top = dy*u*u*u + 3*u*u*t*(dy-54) + 3*u*t*t*12;
      pose(3410+740*t, left, top, 1+1.45*u, -360*t);
      if (i % 2 === 0) spark(left, top, 3410+740*t, 0, 8);
    }
  }
  pose(4150, 0, 0, 1.35, gentle ? 0 : -360);
  pose(4320, 0, 0, .88, gentle ? 0 : -360);
  pose(4500, 0, 0, 1, gentle ? 0 : -360);
  star.animate(frames, 4500);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const radius = gentle ? 18 : 31 + i%2 * 13;
    spark(0, 0, 4100, Math.cos(a)*radius, Math.sin(a)*radius);
  }
  function spark(left, top, delay, vx, vy) {
    const dot = document.createElement('i');
    dot.className = 'spark';
    dot.style.cssText = 'width:6px;height:6px;left:'+(x+left-box.left-4)+'px;top:'+(y+top-box.top-4)+'px';
    dialog.append(dot);
    const flight = dot.animate([
      {opacity:0, transform:'scale(0)'},
      {opacity:1, offset:.15, transform:'scale(1)'},
      {opacity:0, transform:'translate('+vx+'px,'+vy+'px) scale(.15)'}
    ], {duration:480, delay, fill:'both'});
    flight.onfinish = () => dot.remove();
  }
}
dialog.addEventListener('close', () => {
  star.getAnimations().forEach(animation => animation.cancel());
  dialog.querySelectorAll('.spark').forEach(dot => dot.remove());
});
