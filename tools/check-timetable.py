"""Timetable, exam integration, local reminders and account isolation with fixture data."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']

with layout['sync_playwright']() as w:
    browser = w.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320,'az'),(390,'az'),(1280,'en')]:
        page=browser.new_page(viewport={'width':width,'height':840},service_workers='block')
        page.route('**/*',layout['serve'])
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""window.sent=[];
          window.Notification=class {static permission='granted';constructor(title,options){sent.push(options)}};
          const RealDate=Date;
          window.Date=class extends RealDate {
            static now(){return RealDate.parse('2026-12-21T04:50:00Z')}
            constructor(...a){super(...(a.length?a:[Date.now()]))}
          }""")
        page.goto('http://localhost/?splash=off#/timer?section=planner')
        page.evaluate("l=>setLang(l)",language)
        root=page.locator('#planner')
        root.locator('[data-do=new]').click()
        form=root.locator('#lesson-form')
        form.locator('[name=name]').fill('Statistika')
        form.locator('[name=room]').fill('302')
        form.locator('[name=campus]').select_option(index=1)
        form.locator('[name=repeat]').select_option('upper')
        form.locator('button.btn--primary').click()
        expect(root.locator('[data-lesson]')).to_have_count(1)
        expect(root.locator('[data-countdown]')).to_contain_text('10')
        root.locator('[name=classAlert]').select_option('10')
        page.wait_for_function("sent.some(s=>s.body.includes('Statistika'))")
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        root.locator('[data-do=next]').click()
        expect(root.locator('.pl-cycle b')).to_have_text('Alt həftə' if language=='az' else 'Lower week')
        expect(root.locator('[data-lesson]')).to_have_count(0)
        root.locator('[data-do=prev]').click()
        page.evaluate("""()=>{
          UNECStudy.setItem('exam_countdowns',JSON.stringify([{id:13,name:'Maliyyə',date:StudyPlanner.today()}]));
          dispatchEvent(new CustomEvent('unec:examedit',{detail:{id:13,name:'Maliyyə'}}));
        }""")
        root.locator('[data-do=prepare]').click()
        root.locator('[name=time]').fill('09:30')
        root.locator('[name=time]').press('Tab')
        root.locator('[data-do=week]').click()
        expect(root.locator('.pl-exam span')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.evaluate("UNEC.go('/home')")
        agenda=page.locator('#home-agenda')
        for text in ['Statistika','Maliyyə','302','09:30']:
            expect(agenda).to_contain_text(text)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        agenda.locator('a').click()
        expect(root.locator('#planner-title')).to_be_in_viewport()
        root.locator('.pl-date').first.click()
        expect(root.locator('.pl-day')).to_have_count(1)
        assert page.evaluate("sent.filter(s=>s.body.includes('Statistika')).length")==1
        page.evaluate("""()=>{currentUser={uid:'other',getIdToken:async()=>'fixture'};
          dispatchEvent(new Event('unec:ownerchange'));UNECStudy.setUser(currentUser);}""")
        expect(agenda).to_be_hidden()
        expect(root.locator('[data-lesson]')).to_have_count(0)
        assert not errors,errors
        print(width,language,'OK')
        page.close()
    browser.close()
