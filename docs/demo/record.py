"""Films the Evenly demo, one clip per scene, at 1920x1080 / 30 fps."""
import asyncio, base64, json, os, shutil, subprocess, urllib.request, ssl
from playwright.async_api import async_playwright

SITE = 'https://evenly-splitter.vercel.app'
DUR = json.load(open('audio/durations.json'))
PAD = 1.0          # seconds of breathing room after each narration line
OUT = 'clips'
os.makedirs(OUT, exist_ok=True)

CURSOR_JS = r"""
(() => {
  const label = window.__EVENLY_LABEL__;
  const boot = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#10221d" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none',
      transform: 'translate(-100px,-100px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.25))' });
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX - 3}px, ${e.clientY - 2}px)`; }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'fixed', left: e.clientX - 18 + 'px', top: e.clientY - 18 + 'px', width: '36px', height: '36px',
        borderRadius: '50%', background: 'rgba(210,243,107,.55)', zIndex: 2147483646, pointerEvents: 'none',
        transition: 'transform .45s ease-out, opacity .45s ease-out' });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 500);
    }, true);
    if (label) {
      const b = document.createElement('div');
      b.textContent = label;
      Object.assign(b.style, { position: 'fixed', top: '86px', right: '18px', zIndex: 2147483645, pointerEvents: 'none',
        font: '600 13px Geist, sans-serif', letterSpacing: '.02em', color: '#1d2a00', background: '#d2f36b',
        padding: '7px 13px', borderRadius: '999px', boxShadow: '0 6px 18px -6px rgba(15,46,38,.45)' });
      document.documentElement.appendChild(b);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
"""


class Recorder:
    def __init__(self, page, cdp):
        self.page, self.cdp, self.frames, self.dir = page, cdp, [], None
        cdp.on('Page.screencastFrame', self._on_frame)

    async def _on_frame(self, e):
        if self.dir is not None:
            p = f'{self.dir}/{len(self.frames):05d}.jpg'
            with open(p, 'wb') as f:
                f.write(base64.b64decode(e['data']))
            self.frames.append((p, e['metadata']['timestamp']))
        try:
            await self.cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
        except Exception:
            pass

    async def start(self, name):
        self.name = name
        self.dir = f'{OUT}/{name}_frames'
        shutil.rmtree(self.dir, ignore_errors=True); os.makedirs(self.dir)
        self.frames = []
        self.t0 = await self.page.evaluate('Date.now()/1000')
        await self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1920, 'maxHeight': 1080, 'everyNthFrame': 1})
        # nudge a repaint so the first frame arrives immediately
        await self.page.mouse.move(*self.pos)

    async def stop(self):
        need = DUR[self.name] + PAD
        while True:
            now = await self.page.evaluate('Date.now()/1000')
            if now - self.t0 >= need:
                break
            await self.page.mouse.move(self.pos[0] + 0.5, self.pos[1]); await asyncio.sleep(0.25)
            await self.page.mouse.move(*self.pos); await asyncio.sleep(0.25)
        end = await self.page.evaluate('Date.now()/1000')
        await self.cdp.send('Page.stopScreencast')
        frames, self.dir = self.frames, None
        lines = ['ffconcat version 1.0']
        for i, (p, ts) in enumerate(frames):
            nxt = frames[i + 1][1] if i + 1 < len(frames) else end
            lines += [f"file '{os.path.abspath(p)}'", f'duration {max(nxt - ts, 0.001):.4f}']
        lines.append(f"file '{os.path.abspath(frames[-1][0])}'")
        lst = f'{OUT}/{self.name}.txt'
        open(lst, 'w').write('\n'.join(lines))
        tmp = f'{OUT}/{self.name}.tmp.mp4'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
                        '-vf', 'fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p',
                        '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-r', '30', tmp], check=True)
        os.replace(tmp, f'{OUT}/{self.name}.mp4')
        print(f'{self.name}: {len(frames)} frames, {end - self.t0:.1f}s')

    pos = (720, 405)


async def move(page, rec, x, y, steps=22):
    await page.mouse.move(x, y, steps=steps); rec.pos = (x, y)


async def click(page, rec, locator, pause=0.25):
    await locator.scroll_into_view_if_needed()
    b = await locator.bounding_box()
    await move(page, rec, b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)
    await asyncio.sleep(pause)
    await page.mouse.click(*rec.pos)


async def type_into(page, rec, locator, text, delay=55):
    await click(page, rec, locator, pause=0.15)
    await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace')
    await page.keyboard.type(text, delay=delay)


async def smooth_scroll(page, rec, dy, secs):
    steps = max(1, int(secs * 30))
    for _ in range(steps):
        await page.mouse.wheel(0, dy / steps); await asyncio.sleep(secs / steps)


def api(path, body=None, token=None):
    ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request('https://localhost:8443/api' + path, method='POST' if body is not None else 'GET',
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
    return json.loads(urllib.request.urlopen(req, context=ctx).read() or b'{}')


async def browser_for(p, label, token=None):
    browser = await p.chromium.launch(args=[
        '--host-resolver-rules=MAP evenly-splitter.vercel.app:443 127.0.0.1:8443',
        '--ignore-certificate-errors', '--font-render-hinting=none',
        '--proxy-bypass-list=evenly-splitter.vercel.app;localhost;127.0.0.1'],
        env={**os.environ, 'NO_PROXY': 'evenly-splitter.vercel.app,localhost,127.0.0.1', 'no_proxy': 'evenly-splitter.vercel.app,localhost,127.0.0.1'})
    ctx = await browser.new_context(viewport={'width': 1440, 'height': 810}, device_scale_factor=4 / 3, ignore_https_errors=True)
    await ctx.add_init_script(f'window.__EVENLY_LABEL__ = {json.dumps(label)};')
    if token:
        await ctx.add_init_script(f"try{{localStorage.setItem('evenly.token', {json.dumps(token)})}}catch(e){{}}")
    await ctx.add_init_script(CURSOR_JS)
    page = await ctx.new_page()
    cdp = await ctx.new_cdp_session(page)
    return browser, page, Recorder(page, cdp)


async def title_card(p, name, html):
    browser = await p.chromium.launch()
    ctx = await browser.new_context(viewport={'width': 1440, 'height': 810}, device_scale_factor=4 / 3)
    page = await ctx.new_page(); cdp = await ctx.new_cdp_session(page); rec = Recorder(page, cdp)
    await page.set_content('<html><body></body></html>')
    await rec.start(name)
    await page.set_content(html)
    await rec.stop(); await browser.close()


CARD_CSS = """
*{margin:0;box-sizing:border-box} body{height:100vh;display:grid;place-items:center;overflow:hidden;
background:radial-gradient(900px 500px at 80% 10%,#23503f,transparent 60%),radial-gradient(700px 400px at 0% 100%,#1b4536,transparent 70%),#0f2e26;
color:#f4f1ea;font-family:Geist,sans-serif;text-align:center}
.wrap{display:grid;justify-items:center;gap:26px}
.logo{width:92px;height:92px;animation:pop .9s cubic-bezier(.2,1.3,.3,1) both}
.eyebrow{font:500 15px 'Geist Mono',monospace;letter-spacing:.28em;text-transform:uppercase;color:#a9bdb3;opacity:0;animation:rise .9s .35s cubic-bezier(.2,.7,.2,1) forwards}
h1{font:400 112px/0.98 'Instrument Serif',serif;letter-spacing:-.02em}
h1 span{display:inline-block;opacity:0;transform:translateY(40%);filter:blur(8px);animation:word 1s cubic-bezier(.2,.7,.2,1) forwards}
h1 em{color:#d2f36b}
p{font-size:24px;color:#a9bdb3;opacity:0;animation:rise .9s 1.6s cubic-bezier(.2,.7,.2,1) forwards}
.url{font:500 20px 'Geist Mono',monospace;color:#1d2a00;background:#d2f36b;padding:12px 22px;border-radius:999px;opacity:0;animation:rise .9s 1.4s forwards}
.gh{font:400 17px 'Geist Mono',monospace;color:#a9bdb3;opacity:0;animation:rise .9s 1.8s forwards}
@keyframes pop{from{opacity:0;transform:scale(.4) rotate(-20deg)}to{opacity:1;transform:none}}
@keyframes rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes word{to{opacity:1;transform:none;filter:blur(0)}}
"""
LOGO = '<svg class="logo" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#D2F36B"/><path d="M20 24h24M20 40h24" stroke="#0F2E26" stroke-width="6" stroke-linecap="round"/></svg>'


def words(text, start, step=0.11, em=()):
    out = []
    for i, w in enumerate(text.split(' ')):
        inner = f'<em>{w}</em>' if w.strip('.,:') in em else w
        out.append(f'<span style="animation-delay:{start + i * step:.2f}s">{inner}</span>')
    return ' '.join(out)


async def main():
    async with async_playwright() as p:
        # ── Intro card
        await title_card(p, 'intro', f"""<style>{CARD_CSS}</style><div class="wrap">{LOGO}
          <div class="eyebrow">Welcome to my new project</div>
          <h1>{words('Evenly', 0.7)}</h1>
          <h1 style="font-size:64px">{words('Split the bill, not the friendship.', 1.1, em=('not',))}</h1></div>""")

        anas_b, anas, rec = await browser_for(p, "Anas · laptop")
        # ── Landing
        await anas.goto(SITE + '/', wait_until='networkidle')
        await anas.evaluate('document.fonts.ready')
        await rec.start('landing')
        await asyncio.sleep(2.6)
        await move(anas, rec, 1000, 420)
        await smooth_scroll(anas, rec, 900, 2.2)
        for x, y in [(380, 420), (980, 380), (980, 640)]:
            await move(anas, rec, x, y, steps=30); await asyncio.sleep(0.35)
        await smooth_scroll(anas, rec, 1300, 2.0)
        await smooth_scroll(anas, rec, 1050, 1.8)
        await asyncio.sleep(0.6)
        inc = anas.get_by_label('More people')
        if await inc.count():
            await click(anas, rec, inc); await asyncio.sleep(0.35); await anas.mouse.click(*rec.pos); await asyncio.sleep(0.5)
        await smooth_scroll(anas, rec, 900, 1.6)
        await rec.stop()

        # ── Sign up
        await anas.evaluate('window.scrollTo({top:0})'); await asyncio.sleep(0.4)
        await rec.start('signup')
        await click(anas, rec, anas.get_by_role('link', name='Get started'))
        await anas.wait_for_url('**/signup'); await asyncio.sleep(0.9)
        await type_into(anas, rec, anas.get_by_placeholder('Ali Raza'), 'Anas Bhatti')
        await type_into(anas, rec, anas.get_by_placeholder('you@example.com'), 'anas@evenly.app', delay=40)
        await type_into(anas, rec, anas.get_by_placeholder('At least 8 characters'), 'evenly2026', delay=45)
        await click(anas, rec, anas.get_by_role('button', name='Create account'))
        await anas.wait_for_url('**/app'); await asyncio.sleep(1.6)
        await rec.stop()

        # ── Create group
        await rec.start('group')
        await click(anas, rec, anas.get_by_role('button', name='New group').first)
        await asyncio.sleep(0.8)
        await click(anas, rec, anas.get_by_label('Icon 🏔️')); await asyncio.sleep(0.3)
        await click(anas, rec, anas.get_by_label('Icon 🏠')); await asyncio.sleep(0.3)
        await type_into(anas, rec, anas.get_by_placeholder('e.g. Flat 4B, Hunza trip, Hostel Block C'), 'Flat 4B — G-11')
        await click(anas, rec, anas.locator('select.input')); await asyncio.sleep(0.4); await anas.keyboard.press('Escape')
        await click(anas, rec, anas.get_by_role('button', name='Create group'))
        await anas.wait_for_url('**/groups/**'); await asyncio.sleep(1.4)
        await rec.stop()

        # ── Invite link
        await rec.start('invite')
        link_text = await anas.locator('.invite-link .mono').inner_text()
        await move(anas, rec, *(lambda b: (b['x'] + 120, b['y'] + b['height'] / 2))(await anas.locator('.invite-link .mono').bounding_box()), steps=30)
        await asyncio.sleep(0.8)
        await click(anas, rec, anas.get_by_role('button', name='Copy'))
        await asyncio.sleep(1.0)
        await move(anas, rec, *(lambda b: (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2))(await anas.get_by_role('link', name='Share on WhatsApp').bounding_box()))
        await asyncio.sleep(1.0)
        await rec.stop()
        invite_url = 'https://' + link_text.strip()
        code = invite_url.rsplit('/', 1)[-1]
        print('invite', invite_url)

        # ── Ali joins from the link
        ali_b, ali, arec = await browser_for(p, "Ali · his phone browser")
        await ali.goto(SITE + '/', wait_until='networkidle')
        await arec.start('join')
        await ali.goto(invite_url); await ali.wait_for_url('**/login**'); await asyncio.sleep(1.0)
        await click(ali, arec, ali.get_by_role('link', name='Create an account'))
        await ali.wait_for_url('**/signup**'); await asyncio.sleep(0.6)
        await type_into(ali, arec, ali.get_by_placeholder('Ali Raza'), 'Ali Raza', delay=45)
        await type_into(ali, arec, ali.get_by_placeholder('you@example.com'), 'ali@evenly.app', delay=35)
        await type_into(ali, arec, ali.get_by_placeholder('At least 8 characters'), 'evenly2026', delay=35)
        await click(ali, arec, ali.get_by_role('button', name='Create account'))
        await ali.wait_for_url('**/join/**'); await asyncio.sleep(1.2)
        await click(ali, arec, ali.get_by_role('button', name='Join group'))
        await ali.wait_for_url('**/groups/**'); await asyncio.sleep(1.4)
        await arec.stop()

        # Sara joins the same way (off camera, through the API)
        sara = api('/auth/register', {'name': 'Sara Khan', 'email': 'sara@evenly.app', 'password': 'evenly2026'})
        api(f'/groups/join/{code}', {}, sara['token'])

        # ── Ali adds groceries, split equally
        await ali.reload(wait_until='networkidle'); await asyncio.sleep(0.8)
        await arec.start('expense1')
        await click(ali, arec, ali.get_by_role('button', name='Add expense').first)
        await asyncio.sleep(0.7)
        await type_into(ali, arec, ali.get_by_placeholder('What was it for?'), 'Weekly groceries — Metro', delay=40)
        await type_into(ali, arec, ali.get_by_placeholder('0.00'), '3000', delay=90)
        await click(ali, arec, ali.locator('.cat-chip', has_text='Groceries'))
        await asyncio.sleep(0.4)
        await move(ali, arec, *(lambda b: (b['x'] + b['width'] - 60, b['y'] + 30))(await ali.locator('.split-list').bounding_box()), steps=30)
        await asyncio.sleep(1.4)
        await click(ali, arec, ali.locator('.modal').get_by_role('button', name='Add expense'))
        await asyncio.sleep(2.0)
        await arec.stop()

        # ── Anas adds electricity, split by percentage
        await anas.keyboard.press('Escape'); await anas.reload(wait_until='networkidle'); await asyncio.sleep(1.0)
        await rec.start('expense2')
        await click(anas, rec, anas.get_by_role('button', name='Add expense').first)
        await asyncio.sleep(0.7)
        await type_into(anas, rec, anas.get_by_placeholder('What was it for?'), 'Electricity bill (IESCO)', delay=40)
        await type_into(anas, rec, anas.get_by_placeholder('0.00'), '6000', delay=90)
        await click(anas, rec, anas.locator('.cat-chip', has_text='Bills'))
        await click(anas, rec, anas.get_by_role('button', name='Percentages'))
        await asyncio.sleep(0.5)
        rows = anas.locator('.split-person')
        n = await rows.count()
        for i in range(n):
            name = await rows.nth(i).locator('.sp-name').inner_text()
            val = '50' if 'Sara' in name else '25'
            await type_into(anas, rec, rows.nth(i).locator('input'), val, delay=110)
        await asyncio.sleep(1.2)
        await click(anas, rec, anas.locator('.modal').get_by_role('button', name='Add expense'))
        await asyncio.sleep(2.0)
        await rec.stop()

        # ── Balances
        await rec.start('balances')
        await move(anas, rec, 1180, 230, steps=30); await asyncio.sleep(1.2)
        await smooth_scroll(anas, rec, 330, 1.2)
        await move(anas, rec, 1180, 420, steps=30); await asyncio.sleep(1.0)
        await move(anas, rec, 1180, 620, steps=30); await asyncio.sleep(1.0)
        await smooth_scroll(anas, rec, -330, 0.9)
        await click(anas, rec, anas.get_by_role('tab', name='Members')); await asyncio.sleep(2.2)
        await rec.stop()

        # ── Sara settles up
        sara_b, sara_page, srec = await browser_for(p, "Sara · her laptop", token=sara['token'])
        gid = anas.url.rstrip('/').rsplit('/', 1)[-1]
        await sara_page.goto(f'{SITE}/app/groups/{gid}', wait_until='networkidle'); await asyncio.sleep(1.2)
        await srec.start('settle')
        await asyncio.sleep(1.0)
        await click(sara_page, srec, sara_page.locator('.position-row').filter(has_text='Anas').get_by_role('button', name='Settle up'))
        await asyncio.sleep(0.8)
        await type_into(sara_page, srec, sara_page.get_by_placeholder('e.g. Paid via JazzCash'), 'Paid via JazzCash', delay=45)
        await asyncio.sleep(0.4)
        await click(sara_page, srec, sara_page.get_by_role('button', name='Record payment'))
        await asyncio.sleep(2.6)
        await rec_dummy(sara_page, srec)
        await srec.stop()

        # ── Activity + dashboard (Anas)
        await anas.reload(wait_until='networkidle'); await asyncio.sleep(1.0)
        await rec.start('activity')
        await click(anas, rec, anas.get_by_role('tab', name='Activity')); await asyncio.sleep(2.4)
        await click(anas, rec, anas.get_by_role('link', name='All groups')); await asyncio.sleep(2.6)
        await rec.stop()

        # ── Outro
        await title_card(p, 'outro', f"""<style>{CARD_CSS}</style><div class="wrap">{LOGO}
          <h1>{words('Thanks for watching', 0.4, em=('watching',))}</h1>
          <div class="url">evenly-splitter.vercel.app</div>
          <div class="gh">github.com/MAnasBhatti/evenly-expense-splitter</div></div>""")
        for b in (anas_b, ali_b, sara_b):
            await b.close()


async def rec_dummy(page, rec):
    await move(page, rec, 1180, 300, steps=25)


asyncio.run(main())
