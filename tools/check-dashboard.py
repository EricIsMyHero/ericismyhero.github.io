"""Check dashboard and Arena navigation against local assets and a fixture account."""
import runpy
from pathlib import Path

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def check(page, width):
    page.route('**/*', layout['serve'])
    page.route('**/api/ask', lambda route: route.fulfill(
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'},
        json={'enabled':False,'minutes':5}))
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost/?splash=off#/dashboard', timeout=20000)
    expect(page.locator('#dash-guest-view')).to_be_visible()
    expect(page.locator('#main-dashboard a[href*="games"], #main-dashboard #semester-leaderboard')).to_have_count(0)
    page.evaluate("""() => {
      window.isLoggedIn=()=>true;
      window.getCurrentUser=()=>({uid:'fixture', displayName:'UNEC', getIdToken:async()=>'fixture'});
      window.getProfile=()=>({name:'UNEC',year:'3-cü kurs',major:'İqtisadiyyat',
        faculty:'İqtisadiyyat və idarəetmə fakültəsi',
        progress:{streak:1,xp:380,solvedTests:2,badges:['first_login','streak_3']}});
      const db={collection:()=>db,doc:()=>db,orderBy:()=>db,limit:()=>db,
        get:async()=>({empty:true,exists:true,data:()=>({current:65})})};
      window.getDb=()=>db;
      location.hash='/functions';
    }""")
    page.locator('#functionsList [data-function-id=dashboard]').click()
    expect(page.locator('#dash-profile-facts .dash-fact')).to_have_count(3)
    expect(page.locator('#dash-rank-name')).to_have_text('Analyst')
    expect(page.locator('#dash-gpa')).to_have_text('65.0')
    expect(page.locator('#semester-wallet dd')).to_have_count(3)
    expect(page.locator('#dash-solved')).to_have_text('2')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    actions = page.locator('.dash-semester-actions')
    expect(actions.locator('button, a')).to_have_count(4)
    expect(actions.locator('[aria-label] svg')).to_have_count(4)
    assert not actions.inner_text().strip()
    assert actions.evaluate('el=>new Set([...el.children].map(c=>c.offsetTop)).size===1')
    expect(actions.locator('[href="#/aquarium"]')).to_be_visible()
    expect(actions.locator('[href="#/forest"]')).to_be_visible()
    toggle = page.locator('.dash-hello #dash-security summary')
    expect(toggle).to_have_attribute('data-unlocked','false')
    toggle.click()
    expect(page.locator('#dash-security-options')).to_be_visible()
    toggle.click()
    actions.locator('#open-semester-wardrobe').click()
    expect(page.locator('#semester-wardrobe')).to_be_visible()
    page.keyboard.press('Escape')
    badges = page.locator('#dash-badges-grid button')
    expect(badges).to_have_count(16)
    expect(page.locator('.badge-earned')).to_have_count(2)
    expect(badges.locator('svg')).to_have_count(16)
    page.locator('#dash-level').click()
    expect(page.locator('#dash-rank-next')).to_have_text('Expert üçün 320 XP lazımdır')
    page.locator('#dash-level').click()
    expect(page.locator('#dash-rank-next')).to_be_hidden()
    badges.nth(1).press('Enter')
    dialog = page.locator('#dash-badge-detail')
    expect(dialog).to_be_visible()
    expect(dialog).to_contain_text('İlk şərhini yaz.')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    page.evaluate("applyTheme('arctic');setLang('en')")
    badges.first.click()
    expect(dialog).to_contain_text('Create a UNEC Students Hub account.')
    dialog.locator('button').click()
    for button in badges.all():
        button.click()
        assert dialog.locator('#dash-badge-rule').inner_text().endswith('.')
        page.keyboard.press('Escape')
    page.evaluate("location.hash='/functions'")
    if width < 768:
        page.locator('#functionCategory').select_option('extra')
    else:
        page.locator('[data-function-filter=extra]').click()
    page.locator('#functionsList [data-function-id=arena-records]').click()
    expect(page.locator('#gamesRoot h1')).to_have_text('Arena records')
    expect(page.locator('#gamesRoot #semester-board-title')).to_have_text('Semester Defense leaders')
    assert not errors, errors


with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width in (390, 320, 1024, 1440):
        page = browser.new_page(viewport=dict(width=width, height=850), service_workers='block',
                                reduced_motion='reduce')
        check(page, width)
        page.close()
        print(width, 'OK')
    browser.close()
