"""Local public search and PDF reader acceptance checks, without network access."""
import runpy
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

serve = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))['serve']
CASES = {
    '00175': 'Beynəlxalq menecment', 'İKT Q26': 'iktQ26.pdf',
    'korpuslararası': 'Korpuslararası', 'GPA': '#/gpa',
    'audit': 'Audit', 'timer': '#/timer', 'test': '#/tests',
    'menecment': 'Menecment', 'marketinq': 'Marketinq', 'iqtisadiyyat': 'İqtisadiyyata giriş',
    'karyera': '#/career', 'kompas': '#/compass', 'tedris plani': '#/curriculum',
    'statistika': 'Statistika', 'maliyye': 'Maliyyə uçotu', '00152': 'Audit',
    'ikt q26': 'iktQ26.pdf', 'riyaziyyat': 'Riyaziyyat-1', 'bank': 'bank kartı',
    'biznes': 'Biznes hüququ',
}


def search(page):
    page.goto('http://localhost/?splash=off#/home')
    page.evaluate("window.TEST_CATALOG = {PrivateExample: []}")
    page.keyboard.press('Control+k')
    field = page.locator('.hub-search input')
    expect(field).to_be_focused()
    links = page.locator('.hub-list a')
    field.fill('PrivateExample')
    expect(links).to_have_count(0)
    for query, expected in CASES.items():
        field.fill(query)
        results = links.evaluate_all("a => a.slice(0,3).map(el => el.textContent + el.hash)")
        assert any(expected in hit for hit in results), (query, results)
    field.fill('GPA')
    field.press('ArrowDown')
    expect(links.first).to_be_focused()
    page.keyboard.press('Enter')
    expect(page).to_have_url('http://localhost/?splash=off#/gpa')
    page.go_back()
    expect(page).to_have_url('http://localhost/?splash=off#/home')
    page.locator('#hubSearch').click()
    field.fill('InternExample')
    expect(links.first).to_have_attribute('href', '#/career')
    field.press('Enter')
    expect(page.locator('#careerResults article')).to_be_focused()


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
            page.route('**/api/admin-data?section=career', lambda route: route.fulfill(
                json={'opportunities': [{'title': 'InternExample', 'company': 'Company'}]}))
            search(page)
            reader(page, direction)
            assert not errors, errors
            print(f'{width}px — {len(CASES)} queries, keyboard, career and {direction} reader OK')
            page.close()
        browser.close()
