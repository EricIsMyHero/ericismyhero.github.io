"""Exercise the UNEC forest with local assets and simulated Firestore snapshots."""
import runpy
from pathlib import Path

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']

with layout['sync_playwright']() as pw:
    for width in (320, 390, 1280):
        flat = width == 320
        browser = pw.chromium.launch(executable_path=layout['which']('chromium'),
            args=['--disable-webgl' if flat else '--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport=dict(width=width, height=840),
                                service_workers='block', reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', layout['serve'])
        page.goto('http://localhost/?splash=off#/functions')
        page.locator('#functionsList [data-function-id=forest]').click()
        expect(page.locator('.sf-caption')).to_have_text('Nümunə')
        if flat:
            expect(page.locator('.sf-flat svg')).to_have_count(24)
        else:
            expect(page.locator('.sf-view canvas')).to_be_visible()
            page.locator('[data-spin="1"]').click()
        page.evaluate("""() => {
          window.getCurrentUser=()=>({uid:'sample'});
          window.snapshot={};
          window.stopped=0;
          const db={collection:()=>db,doc:()=>db,onSnapshot(fn){
            window.active=fn;
            fn({data:()=>window.snapshot});
            return ()=>window.stopped++;
          }};
          window.getDb=()=>db;
          window.sendProgress=value=>{window.snapshot=value;window.active({data:()=>value})};
          dispatchEvent(new Event('unec:ownerchange'));
        }""")
        metrics = page.locator('.sf-metrics dd')
        expect(metrics).to_have_text(['0 dəq', '0', '0'])
        expect(page.locator('.sf-zones button:disabled')).to_have_count(2)
        page.evaluate('sendProgress({pomodoroSessions:3,streak:7})')
        expect(metrics).to_have_text(['1 saat 15 dəq', '2', '1'])
        expect(page.locator('.sf-view')).to_have_attribute('data-area', '1')
        page.evaluate('sendProgress({pomodoroSessions:25,streak:1,aquariumBest:30})')
        expect(page.locator('.sf-view')).to_have_attribute('data-area', '2')
        expect(page.locator('.sf-pages span')).to_have_text('Sahə 2 / 2')
        page.locator('.sf-pages button').first.click()
        expect(page.locator('.sf-pages span')).to_have_text('Sahə 1 / 2')
        page.evaluate("applyTheme('arctic');setLang('en')")
        expect(page.locator('#forestRoot h1')).to_have_text('Study Forest')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('.sf-info a').click()
        shortcut = page.locator('#forestTimer span')
        expect(shortcut).to_have_text('15 saplings · 10 trees')
        page.evaluate('sendProgress({pomodoroSessions:26})')
        expect(shortcut).to_have_text('16 saplings · 10 trees')
        page.locator('#forestTimer').click()
        expect(metrics).to_have_text(['10 h 50 min', '16', '10'])
        page.evaluate("""() => {
          const previous=window.active;
          window.getCurrentUser=()=>null;
          dispatchEvent(new Event('unec:ownerchange'));
          previous({data:()=>({pomodoroSessions:1})});
        }""")
        expect(page.locator('.sf-caption')).to_have_text('Preview')
        expect(metrics).to_have_text(['20 h', '28', '20'])
        assert page.evaluate('window.stopped>=3')
        assert not errors, errors
        browser.close()
        print(width, 'OK')
