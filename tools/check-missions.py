"""Browser checks with a local account fixture. No real XP or student data."""
import runpy
from pathlib import Path
layout=runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect=layout['expect']

headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'}
def api(route):
    if route.request.method=='OPTIONS':
        return route.fulfill(headers=headers)
    data=route.request.post_data_json
    if data.get('action')!='missions':
        return route.abort()
    assert data=={'action':'missions','idToken':'fixture'}
    daily=dict(complete=4,values=[11,25,3,1],stars=3,earned=200)
    weekly=dict(complete=1,values=[55,50,3,1],stars=1,earned=60)
    route.fulfill(json=dict(daily=daily,weekly=weekly,badges=['mission_day'],xp=260,gain=0),headers=headers)

with layout['sync_playwright']() as pw:
    browser=pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width in [320,390,1280]:
        p=browser.new_page(viewport={'width':width,'height':800},service_workers='block')
        p.set_default_timeout(5000)
        p.route('**/*',layout['serve'])
        p.route('**/api/push',api)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('http://localhost/?splash=off#/functions')
        p.locator('#functionsList [data-function-id=missions]').click()
        expect(p.locator('#missionRoot [data-login]')).to_be_visible()
        p.evaluate("""()=>{
          window.getCurrentUser=()=>({uid:'fixture',getIdToken:async()=>'fixture'});
          window.writes=[];
          const db={collection:()=>db,doc:()=>db,orderBy:()=>db,limit:()=>db,where:()=>db,onSnapshot:()=>()=>{},update:async value=>writes.push(value)};
          window.getDb=()=>db;
          window.firebase={firestore:{FieldValue:{arrayUnion:s=>[s]}}};
          dispatchEvent(new Event('unec:ownerchange'));
          dispatchEvent(new Event('unec:authchange'));
        }""")
        expect(p.locator('.ms-stars .earned')).to_have_count(3)
        expect(p.locator('.ms-sky p')).to_have_text('200 / 200 XP')
        expect(p.locator('.ms-bonus')).to_contain_text('Nişan qazanılıb')
        p.locator('[data-cards]').click()
        expect(p.locator('.deck-goal')).to_contain_text('10 XP')
        p.locator('.study-desk header button').click()
        p.locator('[data-period=weekly]').click()
        expect(p.locator('.ms-sky p')).to_have_text('60 / 450 XP')
        expect(p.locator('.ms-stars .earned')).to_have_count(1)
        p.evaluate("setLang('en');applyTheme('arctic')")
        expect(p.locator('#missionRoot h1')).to_have_text('Study Missions')
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.locator('.ms-row[href="#/materials"]').click()
        p.wait_for_function("UNEC.route.tab==='courses'")
        subjects=p.evaluate('Object.keys(UNEC.getSubjectCatalog()).slice(0,3)')
        for index in [0,1,2,0]:
            p.evaluate('s=>location.hash=UNEC.subjectHref(s)',subjects[index])
            p.wait_for_function('s=>UNEC.route.subject===s',arg=subjects[index])
        assert p.evaluate('writes.map(w=>Object.values(w)[0][0])')==subjects
        p.evaluate("location.hash='/missions'")
        expect(p.locator('.ms-sky p')).to_have_text('60 / 450 XP')
        p.evaluate("window.getCurrentUser=()=>null;dispatchEvent(new Event('unec:ownerchange'))")
        expect(p.locator('.ms-sky p')).to_have_text('0 / 200 XP')
        assert not errors,errors
        print(width,'OK')
        p.close()
    browser.close()
