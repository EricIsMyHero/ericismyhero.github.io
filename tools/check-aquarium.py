"""Local browser checks. The Firebase user and API responses are fixtures."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def check(page, fallback):
    state = dict(food=35, fish=[dict(id='kohaku')], revision=1, special=True,
                 prices=dict(showa=100, ogon=250), balance=200)
    calls = []

    def api(route):
        if route.request.method == 'OPTIONS':
            return route.fulfill(headers=headers)
        data = route.request.post_data_json
        if data.get('action') != 'aquarium':
            return route.abort()
        assert data['idToken'] == 'fixture'
        op = data['op']
        calls.append(op)
        if op != 'load':
            assert data['revision'] == state['revision']
            state['revision'] += 1
        if op == 'feed':
            state['food'] -= 1
        if op == 'buy':
            state['balance'] -= state['prices'][data['id']]
            state['fish'].append(dict(id=data['id']))
        if op == 'rename':
            state['fish'][0]['name'] = data['name']
        route.fulfill(json=state, headers=headers)

    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type'}
    page.route('**/*', layout['serve'])
    page.route('**/api/push', api)
    page.set_default_timeout(6000)
    block_wasm = fallback
    if block_wasm:
        page.route('**/scripts/simulation.wasm', lambda route: route.abort())
    page.goto('http://localhost/?splash=off#/functions')
    page.locator('#functionsList [data-function-id=aquarium]').click()
    water = page.locator('.aq-water canvas')
    expect(water).to_have_count(3 if fallback else 4)
    assert page.evaluate("async () => !!(await import('/scripts/simulation.mjs')).simulation()") != block_wasm
    action = lambda name: page.locator('#aqRoot [data-a=' + name + ']').first
    action('rain').click()
    expect(action('rain')).to_have_attribute('aria-pressed', 'true')
    action('feed').click()
    expect(page.locator('.aq-food')).to_have_text('4 yem')
    page.evaluate('pomodoroToggle()')
    page.evaluate("""() => {
      setLang('en');
      applyTheme('arctic');
      window.isLoggedIn=()=>true;
      window.getCurrentUser=()=>({uid:'fixture', getIdToken:async()=>'fixture'});
      window.dispatchEvent(new Event('unec:ownerchange'));
      navigator.clipboard.writeText=async value=>window.link=value;
    }""")
    expect(page.locator('#aqRoot h1')).to_have_text('Study Aquarium')
    expect(page.locator('.aq-food')).to_have_text('35 food')
    expect(water).to_have_count(3 if fallback else 4)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('#pomodoro-play-btn use')).to_have_attribute('href', '#i-play', timeout=500)
    action('rain').click()
    state['food'] += 10
    page.evaluate("dispatchEvent(new Event('unec:pondreward'))")
    expect(page.locator('.aq-food')).to_have_text('45 food')
    expect(action('rain')).to_have_attribute('aria-pressed', 'true', timeout=500)
    action('feed').click()
    expect(page.locator('.aq-food')).to_have_text('44 food')
    action('buy').click()
    expect(page.locator('.aq-balance')).to_have_text('100 XP')
    page.once('dialog',lambda dialog: dialog.accept('İnci'))
    action('edit').click()
    expect(page.locator('.aq-list')).to_contain_text('İnci')
    action('share').click()
    assert page.evaluate('window.link') == 'http://localhost/#/aquarium?pond=ksn'
    page.evaluate('location.hash=new URL(window.link).hash')
    expect(page.locator('#aqRoot h1')).to_have_text('Shared aquarium')
    expect(action('feed')).to_have_count(0)
    expect(page.locator('#aqRoot')).not_to_contain_text('İnci')
    assert calls == ['load','load','feed','buy','rename']
    page.evaluate('location.hash="/dashboard"')
    expect(page.locator('#main-dashboard')).to_be_visible()
    expect(page.locator('#aqPreview, #aqRoot canvas')).to_have_count(0)
    assert calls == ['load','load','feed','buy','rename']
    page.evaluate("window.getCurrentUser=()=>null; dispatchEvent(new Event('unec:ownerchange'))")
    expect(water).to_have_count(0)


with layout['sync_playwright']() as pw:
    for fallback in [True, False]:
        browser = pw.chromium.launch(executable_path=layout['which']('chromium'),
                                     args=['--disable-webgl' if fallback else '--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport=dict(width=320 if fallback else 1280, height=820),
                                service_workers='block', reduced_motion='reduce')
        check(page, fallback)
        browser.close()
        print('Canvas OK' if fallback else 'WebGL OK')
