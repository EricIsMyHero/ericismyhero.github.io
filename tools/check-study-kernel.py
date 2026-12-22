"""Run the study and movement paths in a real browser with and without WASM."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def check(page, fallback):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', layout['serve'])
    if fallback:
        page.route('**/scripts/study.wasm', lambda route: route.abort())
    page.set_default_timeout(7500)
    page.goto('http://localhost/?splash=off#/gpa')
    assert page.evaluate('async () => !!(await loadStudyKernel())') != fallback
    if not fallback:
        page.evaluate("""() => {
          window.calls = new Set();
          const kernel = window.UNECStudyKernel;
          kernel.api = Object.fromEntries(Object.entries(kernel.api).map(([key,fn])=>
            [key,typeof fn==='function' ? (...args)=>{calls.add(key);return fn(...args)} : fn]));
        }""")

    score = page.locator('#gpa-subject-list .gpa-score-input').first
    score.fill('50')
    expect(page.locator('#gpa-stat-earned')).to_have_text('0')
    score.fill('90')
    expect(page.locator('#gpa-stat-gpa')).to_have_text('90.00')
    page.locator('#gpa-mode-pred').click()
    page.locator('#gpa-pred-target').fill('80')
    page.locator('#gpa-pred-credits').fill('3')
    expect(page.locator('#gpa-target-result')).to_contain_text('70')
    page.evaluate("setLang('en');applyTheme('arctic')")
    expect(page.locator('#gpa-target-result')).to_contain_text('70')
    for route, key in [('ring-escape','game-action'), ('tower-descent','tower')]:
        page.evaluate("route=>location.hash='/games/'+route",route)
        main = page.locator('[data-'+key+'=main]')
        main.click()
        page.wait_for_timeout(800)
        main.click()
        expect(main).to_have_text('Resume')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.evaluate("location.hash='/forest'")
    expect(page.locator('.sf-metrics dd')).to_have_text(['20 h','28','20'])
    page.evaluate("location.hash='/atlas'")
    expect(page.locator('.ta-island')).to_have_count(5)
    page.evaluate("location.hash='/aquarium'")
    expect(page.locator('.aq-water canvas').first).to_be_visible()
    if not fallback:
        page.wait_for_function("calls.has('spine') && calls.has('swim')")
        assert set(page.evaluate('[...calls]')) >= {'gpa','ring','tower','forest','plot','atlas','swim','spine'}
    assert not errors, errors


with layout['sync_playwright']() as pw:
    for fallback in (False, True):
        browser = pw.chromium.launch(executable_path=layout['which']('chromium'),
            args=['--disable-webgl' if fallback else '--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport=dict(width=320 if fallback else 1280,height=840),
                                service_workers='block', reduced_motion='reduce')
        check(page, fallback)
        print('JS fallback OK' if fallback else 'WASM OK')
        browser.close()
