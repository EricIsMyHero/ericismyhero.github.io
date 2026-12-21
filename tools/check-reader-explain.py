"""Exercise the private pilot UI with synthetic page text and a local model stub."""
import runpy
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

serve = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))['serve']


def check(browser):
    page = browser.new_page(viewport={'width': 360, 'height': 760}, service_workers='block')
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(error))
    page.route('**/*', serve)
    page.set_default_timeout(3500)

    def answer(route):
        data = route.request.post_data_json
        requests.append(data)
        assert set(data) == {'action', 'idToken', 'file', 'page', 'excerpt', 'lang'}
        assert data['action'] == 'reader-explain'
        result = {'source': {'file': data['file'], 'page': data['page']},
                  'reply': 'Example explanation', 'quote': data['excerpt']}
        if len(requests) == 31:
            result = {'unsupported': True}
        if len(requests) == 32:
            result = {'error': 'quota_exceeded', 'usage': {'dailyLimit': 5}}
        route.fulfill(status=429 if len(requests) == 32 else 200, json=result,
                      headers={'Access-Control-Allow-Origin': '*'})

    page.goto('http://localhost/?splash=off#/home')
    page.route('**/api/ask', answer)
    page.evaluate("""() => {
      window.getCurrentUser = () => ({uid:'demo',getIdToken:async ()=>'demo'});
      window.docs = UNEC.getIndex().filter(m=>m.kind === 'pdf').slice(0,4);
      window.UNEC_READER_PILOT = docs.slice(0,3).map(m=>m.file);
      localStorage.setItem('unec-reader-direction','horizontal');
      const pdf = {numPages:10, fingerprints:['example'],getPage: async n=>({
        rotate:0, getViewport:({scale})=>({width:600*scale,height:850*scale}),
        cleanup(){},render:()=>({promise:Promise.resolve()}),
        getTextContent: async()=>({items:[{str:'Sample passage '+n,width:80,height:12,transform:[12,0,0,12,10,30]}]})
      })};
      _loadPdfLibrary=async()=>({getDocument:()=>({promise:Promise.resolve(pdf),destroy(){}})});
    }""")
    action = page.locator('.reader-explain-action')
    panel = page.locator('.reader-explanation')
    number = page.locator('.reader-bar input')

    def go(n):
        number.fill(str(n))
        number.press('Enter')
        expect(page.locator(f'[data-page="{n}"] .reader-text')).to_be_visible()

    for doc in [3, 0, 1, 2]:
        page.evaluate('i=>UNEC.reader.open(docs[i],true)', doc)
        page.locator('[data-control=text]').click()
        if doc == 3:
            expect(action).to_have_count(0)
        else:
            for n in range(1, 13 if doc == 2 else 11):
                target = min(n, 10)
                go(target)
                page.locator(f'[data-page="{target}"] .reader-text').evaluate(
                    'e => getSelection().selectAllChildren(e)')
                expect(action).to_be_enabled()
                before = len(requests)
                action.click()
                expect(panel.locator('blockquote')).to_have_text(f'Sample passage {target}')
                assert len(requests) == before
                panel.locator('.explain-submit').click()
                if n > 10:
                    expect(panel.locator('.explain-submit')).to_be_hidden()
                    expect(panel.locator('.explain-source')).to_have_count(0)
                    panel.locator('header button').click()
                else:
                    expect(panel.locator('.explain-source')).to_be_visible()
                    assert requests[-1]['page'] == target
                    assert requests[-1]['file'] == page.evaluate('i=>docs[i].file',doc)
                    page.evaluate("""() => {
                      const input=document.querySelector('.reader-bar input');
                      input.value = input.value === '1' ? 2 : 1;
                      input.dispatchEvent(new Event('change'));
                    }""")
                    panel.locator('.explain-source').click()
                    expect(number).to_have_value(str(target))
                expect(panel).to_have_count(0)
        page.locator('[data-control=close]').click()
        expect(page.locator('.pdf-reader')).to_have_count(0)
    assert not errors, errors
    assert len(requests) == 32
    print('30 synthetic page links, disabled document, unsupported answer and quota OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser)
        browser.close()
