"""Home actions, responsive layout and account boundaries using local fixtures."""
import runpy
from pathlib import Path

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def missions(route):
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type'}
    if route.request.method == 'OPTIONS':
        return route.fulfill(headers=headers)
    if route.request.post_data_json.get('action') != 'missions':
        return route.abort()
    route.fulfill(json={'daily': {'complete': 2}, 'xp': 30, 'badges': []}, headers=headers)


with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320, 'az'), (390, 'en'), (1280, 'az')]:
        page = browser.new_page(viewport={'width': width, 'height': 840}, service_workers='block')
        page.set_default_timeout(5000)
        page.route('**/*', layout['serve'])
        page.route('**/api/push', missions)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('http://localhost/?splash=off#/home')
        page.evaluate('l => setLang(l)', language)
        panel = page.locator('#studyDay')
        expect(panel.locator('h2')).to_have_text('Today' if language == 'en' else 'Bu gün')
        expect(panel.locator('[href="#/timer?section=planner"]')).to_be_visible()
        links = page.locator('#homeShortcuts a')
        first = links.first.get_attribute('href')
        links.first.press('Alt+ArrowRight')
        expect(links.nth(1)).to_have_attribute('href', first)
        expect(links.nth(1)).to_be_focused()
        page.evaluate("""()=>{
          const m = UNEC.getIndex().find(m => m.kind === 'pdf');
          UNECLearning.remember(null,m,9,'fixture');
          UNECStudy.setItem('exam_countdowns', JSON.stringify([
            {id:1,name:m.subject,date:StudyPlanner.add(StudyPlanner.today(),2)}
          ]));
          dispatchEvent(new Event('unec:readingchange'));
          UNEC.reader.open = material => window.opened = material === m;
        }""")
        expect(panel.locator('[href^="#/subject/"]')).to_be_visible()
        panel.locator('[data-action="book-open"]').click()
        assert page.evaluate('window.opened')
        page.evaluate("""()=>{
          const m = UNEC.getIndex().find(m => m.kind === 'pdf');
          UNECLearning.remember(null,{...m,addedAt:'obsolete'},9,'fixture');
          UNECLearning.write('cards',null,[{id:'q',due:StudyPlanner.today(),front:'A',back:'B'}]);
          dispatchEvent(new Event('unec:readingchange'));
        }""")
        expect(panel.locator('[data-action="book-open"]')).to_have_count(0)
        panel.locator('[data-action="layers"]').click()
        expect(page.locator('.study-desk')).to_be_visible()
        page.evaluate("UNECLearning.write('cards',null,[])")
        page.keyboard.press('Escape')
        expect(panel.locator('[data-action="layers"]')).to_have_count(0)
        page.evaluate("""()=>{
          currentUser={uid:'fixture',displayName:'Aysel',getIdToken:async()=>'fixture'};
          dispatchEvent(new Event('unec:ownerchange'));
          UNECStudy.setUser(currentUser);
          UNECMissions.sync();
          UNEC.renderStudyHome();
        }""")
        expect(page.locator('#hero-title')).to_contain_text('Aysel')
        expect(panel.locator('progress')).to_have_attribute('value','2')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.evaluate("""()=>{
          currentUser={uid:'other',getIdToken:async()=>'fixture'};
          dispatchEvent(new Event('unec:ownerchange'));
          UNECStudy.setUser(currentUser);
        }""")
        expect(page.locator('#hero-title')).not_to_contain_text('Aysel')
        expect(panel.locator('progress, button, [href*="exams"]')).to_have_count(0)
        assert not errors, errors
        print(width, language, 'OK')
        page.close()
    browser.close()
