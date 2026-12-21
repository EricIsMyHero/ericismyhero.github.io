"""Check theme controls in the real settings sheet using local files."""
import runpy
from pathlib import Path
layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']

with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width in (320, 390, 1280):
        page = browser.new_page(viewport=dict(width=width, height=840), service_workers='block',
                                reduced_motion='reduce' if width == 320 else 'no-preference')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', layout['serve'])
        page.goto('http://localhost/?splash=off#/more')
        page.locator('#rowSettings').click()
        scene = page.locator('#campusScene')
        expect(scene).to_be_visible(timeout=2000)
        page.locator('#campusMode').click()
        expect(page.locator('body')).to_have_attribute('data-theme','arctic')
        page.locator('#campusMode').click()
        expect(page.locator('body')).to_have_attribute('data-theme','unec')
        page.locator('#campusPrev').click()
        page.locator('#campusNext').click()
        expect(page.locator('body')).to_have_attribute('data-theme','unec')
        if not page.locator('[data-theme=ocean].sidebar-theme-opt').is_visible():
            page.locator('#themeExpandBtn').click()
        choices = page.locator('#themeOptions button')
        assert choices.count() == 13
        for option in choices.all():
            option.click()
            expect(option).to_have_attribute('aria-pressed','true')
            expect(page.locator('#campusName')).to_have_text(option.inner_text())
            assert page.evaluate("document.querySelector('#sheet-settings .sheet-body').scrollWidth <= document.querySelector('#sheet-settings .sheet-body').clientWidth")
        page.evaluate("setLang('en'); applyTheme('sunset')")
        expect(page.locator('#campusNext')).to_have_accessible_name('Next theme')
        expect(page.locator('#themeExpandLabel')).to_have_text('Fewer themes', timeout=500)
        page.locator('[data-speed-mode=lite]').click()
        scene.scroll_into_view_if_needed()
        page.wait_for_timeout(120)
        picture = scene.evaluate('el=>el.toDataURL()')
        page.wait_for_timeout(160)
        assert picture == scene.evaluate('el=>el.toDataURL()')
        page.reload()
        expect(page.locator('body')).to_have_attribute('data-theme','sunset')
        page.locator('#rowSettings').click()
        expect(page.locator('#campusName')).to_have_text('Sunset')
        page.locator('#sheet-settings [data-sheet-close]').click()
        assert not errors, errors
        page.close()
        print(width,'OK')
    browser.close()
