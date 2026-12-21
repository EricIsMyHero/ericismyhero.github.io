"""PDF search and reader acceptance checks, without network access."""
import runpy
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

serve = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))['serve']


def reader(page, direction):
    page.evaluate("""async direction => {
      localStorage.setItem('unec-reader-direction', direction);
      window.fixtureMode = 'text';
      const pdf = {
        numPages: 8, fingerprints: ['fixture-' + direction],
        getPage: async n => ({
          rotate: 0, getViewport: ({scale}) => ({width:600*scale,height:850*scale}),
          render: () => ({promise:Promise.resolve()}), cleanup() {},
          getTextContent: async () => {
            if (fixtureMode === 'slow') await new Promise(resolve => setTimeout(resolve, 250));
            return {items: fixtureMode === 'scan' ? [] : [{
              str: n===4 || n===8 ? 'İKT [A]' : 'Other',
              width:50, height:12, transform:[12,0,0,12,10,30]
            }]};
          }
        })
      };
      _loadPdfLibrary = async () => ({getDocument: () => ({promise:Promise.resolve(pdf),destroy(){}})});
      await UNEC.reader.open(UNEC.getIndex()[0], true);
    }""", direction)
    assert page.locator('.reader-head').evaluate('e => e.clientWidth >= e.scrollWidth')
    page.keyboard.press('Control+f')
    field = page.locator('.reader-find input')
    field.fill('ikt [a]')
    field.press('Enter')
    expect(page.locator('.reader-find nav button')).to_have_text(['4', '8'])
    for n in ('4', '8'):
        if n == '8':
            page.locator('.reader-find nav button').last.click()
        expect(page.locator('.reader-bar input')).to_have_value(n)
        expect(page.locator(f'.reader-page[data-page="{n}"] mark')).to_be_in_viewport()
    page.evaluate("window.fixtureMode = 'scan'")
    field.press('Enter')
    expect(page.locator('.reader-find output')).to_contain_text('Skan')
    page.evaluate("window.fixtureMode = 'slow'")
    field.press('Enter')
    page.locator('[data-control=stop]').click()
    expect(page.locator('.reader-find output')).to_have_text('Axtarış dayandırıldı')
    page.locator('[data-control=dismiss]').click()
    page.locator('[data-control=close]').click()
    expect(page.locator('.pdf-reader')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, direction in [(320, 'vertical'), (1440, 'horizontal')]:
            page = browser.new_page(viewport={'width': width, 'height': 740}, service_workers='block')
            errors = []
            page.on('pageerror', lambda error: errors.append(error))
            page.set_default_timeout(5000)
            page.route('**/*', serve)
            page.goto('http://localhost/?splash=off#/home')
            expect(page.locator('#appHeader [type=search], #appHeader use[href="#i-search"]')).to_have_count(0)
            for shortcut in ('Control+k', 'Meta+k'):
                page.keyboard.press(shortcut)
                expect(page.locator('dialog[open]')).to_have_count(0)
            reader(page, direction)
            assert not errors, errors
            print(f'{width}px — header and {direction} reader OK')
            page.close()
        browser.close()
