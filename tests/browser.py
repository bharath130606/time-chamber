"""End-to-end checks. Use --screenshots to refresh the README captures."""
import http.server
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SCOPE = '/time-chamber/'
CAPTURE = '--screenshots' in sys.argv
SAVE = 'stone-world.time-chamber.v1'


class ScopedSite(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Mimic Pages. Out-of-scope requests never fall back to the site.
        path = urlsplit(path).path
        if not path.startswith(SCOPE):
            return str(ROOT / '.not-found')
        return super().translate_path(path[len(SCOPE)-1:])

    def log_message(self, *args):
        pass


def run(context, url):
    page = context.new_page()
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('request', lambda req: errors.append(req.url) if req.url.startswith('http') and not req.url.startswith(url) else None)
    loc = page.locator

    def action(cmd):
        loc(f'button[data-do="{cmd}"]:visible').click()

    def home():
        page.get_by_role('navigation').get_by_text('Chambers').click()
        expect(loc('.cards')).to_be_visible()

    def size(w, h):
        page.set_viewport_size({'width': w, 'height': h})
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), (w, h)

    def sweep():
        for w, h in [(320, 720), (390, 844), (680, 900), (768, 1024), (960, 720),
                     (1024, 768), (1366, 768), (1440, 920)]:
            size(w, h)
            overflow = page.evaluate("""() => [...document.querySelectorAll('.card-bottom,.board,.row,.stats,.sky,.grid-frame')]
                  .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
            assert not overflow, (w, overflow)

    def snap(name):
        if CAPTURE:
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=ROOT / 'screenshots' / (name + '.png'), full_page=True)

    def submit(words):
        for i, word in enumerate(words):
            loc('#recall input').nth(i).fill(word)
        loc('#recall button').click()

    def file(value):
        loc('#file').set_input_files({'name':'test.json', 'mimeType':'application/json',
                                      'buffer':json.dumps(value).encode('utf-8')})

    page.goto(url)
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    expect(loc('.card')).to_have_count(3)
    assert page.evaluate("navigator.serviceWorker.ready.then(r=>r.scope)") == url
    cdp = context.new_cdp_session(page)
    manifest = cdp.send('Page.getAppManifest')
    assert manifest['url'] == url+'manifest.webmanifest' and not manifest['errors'], manifest
    install = cdp.send('Page.getInstallabilityErrors')
    assert not install['installabilityErrors'], install
    print('PASS  Project scope, manifest and Chromium installability checks')
    assert all(page.evaluate('Array.from(document.images, img => img.complete && img.naturalWidth > 0)'))
    sweep()
    snap('chambers')
    size(390, 844)
    snap('mobile')
    size(1366, 768)
    action('about')
    expect(loc('dialog')).to_contain_text('Change one decision')
    loc('dialog .primary').click()
    action('start:crossing')
    expect(loc('.board')).to_contain_text('Drive from Base')
    assert loc('.options').bounding_box()['y'] + 44 <= 768
    # Take the inviting southern bridge first, then get stranded.
    loc('.map.wide .stop[data-do="move:3"]').click()
    expect(loc('.mentor')).to_contain_text('At most 6')
    page.reload()
    expect(loc('.board')).to_contain_text('Drive from Pines')
    home()
    loc('.crossing .primary').click()
    for destination in [4,3,0,3,1]:
        action('move:'+str(destination))
    expect(loc('.outcome')).to_contain_text('Rescue ended')
    page.get_by_role("button", name="Rewind", exact=True).click()
    expect(loc('.events li')).to_have_count(7)
    loc('.events button').first.click()
    action('move:1')
    expect(loc('.compare')).to_contain_text('First difference · move 1')
    expect(loc('.compare')).to_contain_text('at most 10')
    size(1440, 920)
    snap('rewind')
    sweep()
    for dest in [2,1,0,3,4,3,0]:
        action('move:'+str(dest))
    expect(loc('.outcome')).to_contain_text('Everyone is safe')
    expect(loc('.stats')).to_contain_text('10 / 10')
    action('paths:0')
    action('view:0:0')
    action('use:0:0')
    expect(loc('.outcome')).to_contain_text('Rescue ended')
    action('paths:0')
    action('view:0:1')
    action('use:0:1')
    action('again:crossing')
    action('start:crossing:1')
    expect(loc('.mission')).to_contain_text('New valley')
    action('hint')
    action('hint')
    expect(loc('.mentor')).to_contain_text('Head to')
    print('PASS  Rescue failure, reload, rewind, compare, rescue win and new valley')

    home()
    size(390, 844)
    action('start:memory')
    action('move:hide')
    loc('#recall input').first.fill('sample')
    page.reload()
    expect(loc('#recall input').first).to_have_value('sample')
    page.get_by_role('button',name='Rewind',exact=True).click()
    loc('.events button').first.click()
    action('paths:2')
    action('view:2:0')
    action('use:2:0')
    expect(loc('#recall input').first).to_have_value('sample')
    loc('#recall button').click()
    expect(loc('.board')).to_contain_text('0 of 8')
    action('move:learn')
    words = []
    for i in range(8):
        words.append(loc('.word').text_content())
        if i == 1:
            action('swap')
        if i == 3:
            snap('memory')
        loc('.board .primary').click()
    action('revisit:1')
    expect(loc('.board')).to_contain_text(words[1])
    action('move:ready')
    submit([words[1], words[0]]+words[2:])
    expect(loc('.mentor')).to_contain_text('2 items')
    action('move:retry')
    submit(words)
    expect(loc('.outcome')).to_contain_text('Route recalled')
    action('again:memory')
    action('cold:2')
    expect(loc('#recall')).to_be_visible()
    expect(loc('.board')).not_to_contain_text(words[2])
    submit(words)
    action('again:memory')
    action('custom')
    loc('textarea').fill('rose\nrock')
    loc('#custom button').click()
    expect(loc('#error')).to_contain_text('eight different')
    loc('textarea').fill('<img src=x onerror=alert()>\nrock\ncar\nplant\nseat\ncoin\nroad\ntree')
    loc('#custom button').click()
    expect(loc('.word')).to_contain_text('<img')
    expect(loc('.word img')).to_have_count(0)
    sweep()
    print('PASS  Mobile recall, draft recovery, swapped items, repair, delayed recall and custom text')

    home()
    action('start:signal')
    loc('.sky-grid button[tabindex="0"]').focus()
    page.keyboard.press('ArrowUp')
    expect(loc('.instruments h3')).to_contain_text('E4')
    page.keyboard.press('ArrowUp')
    page.keyboard.press('ArrowLeft')
    expect(loc('.instruments h3')).to_contain_text('D3')
    action('move:21')
    action('site:37')
    expect(loc('.rings')).to_be_visible()
    sweep()
    snap('signal')
    # Deliberately commit to a ruled-out cell, then replay from the preceding reading.
    loc('.sky-grid button:not(.possible)').first.click()
    action('lock')
    loc('dialog .primary').click()
    expect(loc('.outcome')).to_contain_text('Lock missed')
    page.get_by_role("button", name="Rewind", exact=True).click()
    loc('.events button').first.click()
    # The assistant uses only candidate splits. Follow its visible suggestions.
    def search():
        for _ in range(11):
            action('hint')
            action('hint')
            match = re.search(r'(Try|Lock on) ([A-I])([1-9])\.',loc('.mentor').inner_text())
            assert match, loc('.mentor').inner_text()
            verb, col, row = match.groups()
            site = ord(col)-65+(int(row)-1)*9
            action(f'site:{site}')
            if verb == 'Lock on':
                action('lock')
                loc('dialog .primary').click()
                break
            action(f'move:{site}')
        expect(loc('.outcome')).to_contain_text('Signal located')
        expect(loc('.stats strong').first).to_have_text('1')
    search()
    action('again:signal')
    action('start:signal:1')
    size(390,844)
    search()
    print('PASS  Missed signal, rewind and solved both clean and noisy targets with in-app hints')

    home()
    size(1366, 768)
    action('import')
    attack = json.loads((ROOT / 'examples' / 'night-market.json').read_text())
    attack['title'] = '<img src=x onerror=alert()>'
    file(attack)
    expect(loc('dialog h3')).to_contain_text('<img')
    expect(loc('dialog img')).to_have_count(0)
    action('close')
    action('import')
    file({'format':'chamber','version':999})
    expect(loc('#error')).to_contain_text('fields')
    expect(loc('.card')).to_have_count(3)
    loc('#file').set_input_files(ROOT / 'examples' / 'night-market.json')
    action('add')
    expect(loc('.card')).to_have_count(4)
    action('start:pack-night-market')
    for i in [0,0,0,0,1]:
        action('move:'+str(i))
    expect(loc('.outcome')).to_contain_text('All targets met')
    home()
    action('settings')
    expect(loc('dialog')).to_contain_text('Ready offline')
    with page.expect_download() as downloaded:
        action('export')
    backup = json.loads(downloaded.value.path().read_text())
    assert len(backup['runs']) == 7
    action('close')
    page.get_by_role('navigation').get_by_text('Timelines').click()
    action('delete:6')
    action('remove:6')
    expect(loc('.run-item')).to_have_count(6)
    action('settings')
    file({**backup, 'version': 55})
    expect(loc('#error')).to_contain_text('Unsupported')
    expect(loc('.run-item')).to_have_count(6)
    file(backup)
    action('confirm')
    expect(loc('.card')).to_have_count(4)
    assert page.evaluate('key=>JSON.parse(localStorage.getItem(key))', SAVE) == backup
    action('settings')
    action('recover')
    action('confirm')
    assert page.evaluate('key=>JSON.parse(localStorage.getItem(key)).runs.length', SAVE) == 6
    action('settings')
    action('recover')
    action('confirm')
    expect(loc('.cards')).to_be_visible()
    print('PASS  JSON scenario, download, deletion, invalid imports, backup restoration and recovery')

    page.get_by_role('navigation').get_by_text('Timelines').click()
    action('open:3')
    bookmark = page.url
    page.get_by_role('navigation').get_by_text('Timelines').click()
    action('delete:0')
    action('remove:0')
    page.goto(bookmark)
    expect(loc('.word')).to_contain_text('<img')
    action('settings')
    file(backup)
    action('confirm')
    expect(loc('.cards')).to_be_visible()
    cdp.send('Network.clearBrowserCache')
    context.set_offline(True)
    offline = context.new_page()
    offline.on('pageerror', lambda error: errors.append(str(error)))
    offline.goto(url)
    expect(offline.locator('.card')).to_have_count(4)
    assert offline.evaluate('Array.from(document.images).every(img => img.complete && img.naturalWidth > 0)')
    offline.close()
    print('PASS  Fresh offline tab after clearing the HTTP cache')
    page.reload()
    expect(loc('.card')).to_have_count(4)
    assert page.evaluate("fetch('./examples/night-market.json').then(r=>r.json()).then(d=>d.title)") == 'The Night Market'
    assert page.evaluate("""async () => {
        const manifest = await (await fetch('./manifest.webmanifest')).json()
        const sizes = []
        for(const icon of manifest.icons){
            const img = new Image()
            img.src = icon.src
            await img.decode()
            sizes.push(img.naturalWidth)
        }
        return sizes
    }""") == [192,512]
    page.get_by_role('navigation').get_by_text('Timelines').click()
    expect(loc('.run-item')).to_have_count(7)
    sweep()
    action('open:1')
    loc('.options button').first.click()
    page.reload()
    expect(loc('.feedback')).to_be_visible()
    # Simulate a damaged primary save. The on-device predecessor still opens offline.
    page.evaluate('k=>localStorage.setItem(k,"{")',SAVE)
    page.reload()
    expect(loc('#alert')).to_contain_text('unreadable')
    expect(loc('.board')).to_be_visible()
    home()
    assert not errors, errors
    print('PASS  Offline shell, install icons, example, decisions, reload and damaged local save')
    print('PASS  Eight viewport sizes, no external requests, browser errors or horizontal overflow')
    context.close()


if __name__ == '__main__':
    os.chdir(ROOT)
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), ScopedSite) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        # Chromium disables installation in incognito contexts. A throwaway
        # profile tests the normal install path without touching user data.
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=ROOT / '.local') as profile, sync_playwright() as pw:
            context = pw.chromium.launch_persistent_context(
                profile, executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'),
                viewport={'width': 1440, 'height': 920})
            print('Chromium', context.browser.version)
            run(context, f'http://127.0.0.1:{server.server_port}{SCOPE}')
        server.shutdown()
