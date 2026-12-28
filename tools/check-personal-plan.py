"""Exercise adaptive scheduling against a local timetable, without real accounts."""
from pathlib import Path
import runpy

layout=runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect=layout['expect']
with layout['sync_playwright']() as w:
    browser=w.chromium.launch(executable_path=layout['which']('chromium'))
    for width,language in [(320,'az'),(390,'en'),(1280,'az')]:
        page=browser.new_page(viewport={'width':width,'height':840},service_workers='block')
        page.route('**/*',layout['serve'])
        page.set_default_timeout(9000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""const RealDate=Date;
          window.Date=class extends RealDate {
            static now(){return RealDate.parse('2026-12-21T04:50:00Z')}
            constructor(...a){super(...(a.length?a:[Date.now()]))}
          }""")
        page.goto('http://localhost/?splash=off#/timer?section=planner&view=plan',timeout=25000)
        expect(page.locator('#planner [data-do=exam]')).to_be_visible()
        page.locator('#planner [data-do=week]').click()
        page.evaluate("""l=>{
          setLang(l);
          UNECStudy.setItem('exam_countdowns',JSON.stringify([{id:13,name:'Maliyyə',date:'2026-12-27'}]));
          dispatchEvent(new CustomEvent('unec:examedit',{detail:{id:13,name:'Maliyyə'}}));
        }""",language)
        root=page.locator('#planner')
        def action(name):
            return root.locator('[data-do="'+name+'"]')
        action('new').click()
        root.locator('[name=name]').fill('Statistika')
        root.locator('#lesson-form button.btn--primary').click()
        action('plan').click()
        form=root.locator('#personal-form')
        form.locator('[name=from]').fill('09:00')
        form.locator('[name=to]').fill('08:00')
        form.locator('button.btn--primary').click()
        expect(form.locator('[role=alert]')).to_be_visible()
        form.locator('[name=to]').fill('11:00')
        form.locator('button.btn--primary').click()
        sessions=root.locator('.pl-session')
        expect(sessions).to_have_count(3)
        expect(sessions.first).to_contain_text('10:20')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        action('done').first.click()
        expect(root.locator('progress')).to_have_attribute('value','40')
        action('skip-day').first.click()
        expect(root.locator('[data-day="2026-12-22"]')).to_have_count(0)
        action('week').click()
        expect(sessions).to_have_count(3)
        sessions.first.locator('button').click()
        expect(root.locator('progress')).to_have_attribute('value','40')
        page.reload(timeout=25000)
        action('plan').click()
        expect(root.locator('progress')).to_have_attribute('value','40')
        action('restore-days').click()
        expect(root.locator('[data-day="2026-12-22"]')).to_be_visible()
        with page.expect_download() as download:
            action('export').click()
        calendar=download.value.path().read_text()
        assert 'DTSTART:20261222T050000Z' in calendar
        action('manual').click()
        expect(sessions).to_have_count(0)
        expect(root.locator('article[data-day]')).to_have_count(3)
        assert not errors,errors
        print(width,language,'OK')
        page.close()
    browser.close()
