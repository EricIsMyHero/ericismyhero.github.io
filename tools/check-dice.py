"""Browser exercise with a local catalogue, fictional roster and test bonus."""
from pathlib import Path
import re
import runpy

layout=runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect=layout['expect']

def check(page,webgl,width):
    requests=[]
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'}
    def api(route):
        if route.request.method=='OPTIONS':
            return route.fulfill(headers=headers)
        payload=route.request.post_data_json
        if payload.get('action')!='dice':
            return route.abort()
        assert set(payload)=={'op','action','idToken'}
        requests.append(payload['op'])
        claimed='roll' in requests
        route.fulfill(json=dict(day=day,xp=20,face=4 if claimed else 0,gain=20 if claimed else 0),headers=headers)

    page.set_default_timeout(7000)
    page.route('**/*',layout['serve'])
    page.route('**/api/push',api)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://localhost/?splash=off#/games')
    day=page.evaluate("new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baku'}).format(new Date())")
    page.locator('a[href="#/games/dice"]').click()
    mode=lambda key:page.locator(f'[data-mode="{key}"]').click()
    roll=page.locator('.jd-roll')
    result=page.locator('.jd-output')
    expect(roll).to_be_enabled()
    expect(page.locator('.jd-die canvas')).to_have_count(int(webgl))
    page.locator('.jd select').select_option(index=1)
    roll.click()
    expect(result.locator('a')).to_have_attribute('href',re.compile('^#/subject/'))
    mode('group')
    expect(roll).to_be_disabled()
    page.locator('.jd textarea').fill('Əli\nƏLİ\nNigar')
    roll.click()
    expect(result.locator('strong')).to_be_visible()
    first=result.locator('strong').inner_text()
    roll.click()
    expect(result).to_contain_text('Hər kəsin növbəsi çatdı.')
    assert result.locator('strong').inner_text()!=first
    page.locator('.jd [data-action=reset]').click()
    expect(roll).to_be_enabled()
    mode('topic')
    page.locator('.jd textarea').fill('Tələb və təklif')
    roll.click()
    expect(result).to_contain_text('Tələb və təklif')
    mode('stats')
    page.locator('.jd [data-action="1000"]').click()
    roll.click()
    expect(page.locator('.jd-total b')).to_have_text('1001')
    assert sum(map(int,page.locator('.jd-bar b').all_text_contents()))==1001
    page.evaluate("applyTheme('arctic');setLang('en')")
    expect(page.locator('.jd-total b')).to_have_text('1001')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    mode('bonus')
    expect(roll).to_have_text('Sign in')
    page.evaluate("""() => {
      window.getCurrentUser=()=>({uid:'local',getIdToken:async()=>'mock'});
      dispatchEvent(new Event('unec:ownerchange'));
    }""")
    expect(page.locator('.jd-panel h2')).to_have_text('Daily bonus',timeout=1100)
    expect(roll).to_be_enabled()
    roll.click()
    expect(result).to_contain_text('20 XP')
    expect(roll).to_be_disabled()
    assert requests==['status','roll']
    mode('group')
    expect(page.locator('.jd textarea')).to_have_value('')
    mode('test')
    page.locator('.jd select').select_option(index=2)
    roll.click()
    expect(result.locator('a')).to_be_visible()
    subject=result.locator('strong').inner_text()
    page.evaluate("() => { UNECTests.load=async()=>new Promise(()=>{}); }")
    result.locator('a').click()
    expect(page.locator('#testSubjectSelect')).to_have_value(subject)
    assert page.evaluate("decodeURIComponent(testState.selectedFile.split('/').pop())===UNEC.route.query.dice")
    expect(page.locator('.jd')).to_have_count(0)
    assert not errors,errors
    print(width,'OK')

with layout['sync_playwright']() as pw:
    for webgl in [False,True]:
        browser=pw.chromium.launch(executable_path=layout['which']('chromium'),
            args=['--enable-unsafe-swiftshader' if webgl else '--disable-webgl'])
        for width in ([390,1280] if webgl else [320]):
            page=browser.new_page(viewport={'width':width,'height':840},service_workers='block',
                reduced_motion='reduce' if width!=390 else 'no-preference')
            check(page,webgl,width)
            page.close()
        browser.close()
