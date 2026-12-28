"""Check the credits sheet locally without contacting external projects."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']

with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320,'az'), (390,'en'), (1280,'az')]:
        page = browser.new_page(viewport={'width':width,'height':810}, service_workers='block')
        page.route('**/*',layout['serve'])
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto('http://localhost/?splash=off#/more')
        page.evaluate("language => setLang(language)",language)
        opener = page.locator('#moreGroupInfo #rowReferences')
        opener.click()
        sheet = page.locator('#sheet-references')
        expect(sheet).to_be_visible()
        expect(sheet.locator('h2')).to_have_text('İstinadlar' if language=='az' else 'References')
        expect(sheet.locator('#studentReferences strong')).to_have_text(['UniBot','TalabaPlus','Unitalky'])
        expect(sheet.locator('#repoReferences a strong')).to_have_text([
            'QuestXP','Second Brain','Recensio','Datagen','HRN Evals','CodePiler','Sprintdown'])
        expect(sheet.locator('a[target="_blank"][rel="noopener noreferrer"]')).to_have_count(8)
        expect(sheet.locator('#repoReferences a[href^="https://github.com/"]')).to_have_count(7)
        assert sheet.locator('.sheet-body').evaluate('el=>el.scrollWidth<=el.clientWidth')
        assert sheet.locator('li [data-i18n]').evaluate_all('items=>items.every(i=>i.textContent && i.textContent!==i.dataset.i18n)')
        sheet.locator('a').last.focus()
        page.keyboard.press('Escape')
        expect(opener).to_be_focused()
        opener.click()
        expect(sheet.locator('li')).to_have_count(10)
        sheet.locator('[data-sheet-close]').click()
        expect(opener).to_be_focused()
        assert not errors,errors
        print(width,language,'OK')
        page.close()
    browser.close()
