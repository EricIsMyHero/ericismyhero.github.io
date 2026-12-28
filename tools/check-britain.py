"""Test actual panorama images with simulated Firebase identities and purchase states."""
from pathlib import Path
import base64
import runpy
import re

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']
art = layout['ROOT'] / 'ai-vercel/lib/_britain'
headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'}

def api(route):
    if route.request.method == 'OPTIONS':
        return route.fulfill(headers=headers)
    body = route.request.post_data_json
    if body.get('action') != 'britain-panorama':
        return route.abort()
    assert body['idToken'] == 'fixture'
    calls.append(body['small'])
    if remaining == 0:
        return route.fulfill(status=403,json={'error':'premium_required'},headers=headers)
    suffix = '-small' if body['small'] else ''
    images = {p.stem.removesuffix(suffix): base64.b64encode(p.read_bytes()).decode()
              for p in art.glob('*.webp') if p.stem.endswith('-small') == bool(suffix)}
    route.fulfill(json=dict(remainingMs=remaining,images=images),headers=headers)

with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width,language in [(360,'az'),(1280,'en')]:
        page = browser.new_page(viewport={'width':width,'height':830},service_workers='block',reduced_motion='reduce')
        page.set_default_timeout(10000)
        page.route('**/*',layout['serve'])
        page.route('**/api/ask',api)
        errors, calls = [], []
        page.on('pageerror',lambda e: errors.append(str(e)))
        remaining = 0
        page.goto('http://localhost/?splash=off#/home',timeout=25000)
        page.evaluate("""l=>{
          setLang(l);
          window.getCurrentUser=()=>({uid:'alice',displayName:'Student',getIdToken:async()=>'fixture'});
          dispatchEvent(new Event('unec:ownerchange'));
          UNEC.openSheet('sheet-settings');
        }""",language)
        az, gb = page.locator('#azScenes'),page.locator('#gbScenes')
        place = page.locator('#gbPlace')
        expect(az).to_have_attribute('aria-pressed','true')
        assert not calls
        gb.click()
        expect(page.locator('#sceneStatus')).to_contain_text('Premium')
        expect(gb).to_be_enabled()
        expect(place).to_be_hidden()
        remaining = None
        gb.click()
        expect(place).to_be_visible()
        expect(place.locator('option:not([value=auto])')).to_have_count(9)
        assert calls == [width<740]*2
        place.select_option('edinburgh')
        page.evaluate('UNEC.closeSheet()')
        expect(page.locator('#panoramaName')).to_have_text('Edinburq' if language=='az' else 'Edinburgh')
        page.wait_for_function("document.querySelector('.britain img')?.naturalWidth>0")
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#nextPanorama').click()
        expect(page.locator('#panoramaName')).to_have_text('Brayton' if language=='az' else 'Brighton')
        remaining = 3000
        page.evaluate("""()=>{
          dispatchEvent(new Event('unec:ownerchange'));
          dispatchEvent(new Event('unec:authchange'));
        }""")
        expect(page.locator('.britain img')).to_be_visible()
        expect(page.locator('#panoramaName')).to_have_text('Brayton' if language=='az' else 'Brighton')
        expect(page.locator('.panorama img')).to_have_attribute('src',re.compile('images/baku-.*'),timeout=8000)
        expect(az).to_have_attribute('aria-pressed','true')
        remaining = None
        page.evaluate("UNEC.openSheet('sheet-settings')")
        gb.click()
        expect(place).to_be_visible()
        page.evaluate("""()=>{
          window.getCurrentUser=()=>null;
          dispatchEvent(new Event('unec:ownerchange'));
        }""")
        expect(place).to_be_hidden()
        expect(page.locator('.britain img')).to_have_count(0)
        assert not errors,errors
        print(width,language,'OK')
        page.close()
    browser.close()
