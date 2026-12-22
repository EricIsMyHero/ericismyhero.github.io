"""Exercise the local simulator with WebGL and with the static scene."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def check(page, width, webgl):
    page.set_default_timeout(6000)
    page.route('**/*', layout['serve'])
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    block_wasm = width == 320
    if block_wasm:
        page.route('**/scripts/simulation.wasm', lambda route: route.abort())
    page.goto('http://localhost/?splash=off#/games')
    page.locator('a[href="#/games/economy"]').click()
    def action(name, value=None):
        selector = '[data-act=' + name + ']'
        if value is not None:
            selector += f'[data-value="{value}"]'
        return page.locator(selector)

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    expect(action('ship')).to_be_visible()
    assert page.evaluate("async () => !!(await import('/scripts/simulation.mjs')).simulation()") != block_wasm
    expect(page.locator('.eco-scene canvas')).to_have_count(int(webgl))
    fits()
    action('direction',2).click()
    action('product',3).click()
    action('port',1).click()
    page.locator('#ecoUnits').press('End')
    expect(action('ship')).to_be_disabled()
    fits()
    page.locator('#ecoUnits').press('Home')
    action('ship').click()
    expect(action('sell')).to_be_visible()
    expect(page.locator('.eco-route')).to_contain_text('Türkmənbaşı → Ələt')
    action('rate',10).click()
    fits()
    page.reload()
    expect(action('sell')).to_be_visible()
    page.evaluate("applyTheme('arctic');setLang('en')")
    expect(action('sell')).to_have_text('Complete sale')
    expect(action('rate',10)).to_have_attribute('aria-pressed','true',timeout=500)
    action('sell').click()
    expect(page.locator('.eco-log summary')).to_contain_text('Equipment')
    page.locator('.eco-log summary').click()
    fits()
    action('direction',0).click()
    action('ship').click()
    action('rate',-10).click()
    action('sell').click()
    for _ in range(6):
        action('skip').click()
    expect(action('again')).to_be_visible()
    expect(action('ship')).to_have_count(0)
    fits()
    action('again').click()
    expect(page.locator('.eco-stats')).to_contain_text('10,000.00')
    expect(page.locator('.eco-log summary')).to_have_count(0)
    page.locator('.eco header a').click()
    expect(page.locator('.eco-scene')).to_have_count(0)
    assert not errors,errors
    print(width,'OK')


with layout['sync_playwright']() as pw:
    for webgl in [False, True]:
        browser = pw.chromium.launch(executable_path=layout['which']('chromium'),
                                     args=['--enable-unsafe-swiftshader' if webgl else '--disable-webgl'])
        for width in ([1280] if webgl else [320,390]):
            page = browser.new_page(viewport={'width':width,'height':840},service_workers='block',
                                    reduced_motion='reduce' if width==320 else 'no-preference')
            check(page,width,webgl)
            page.close()
        browser.close()
