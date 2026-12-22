"""Verify map navigation and live progress with a local catalogue and simulated accounts."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']


def check(page):
    page.route('**/*', layout['serve'])
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto('http://localhost/?splash=off#/functions')
    page.locator('#functionsList [data-function-id=atlas]').click()
    islands = page.locator('.ta-island')
    expect(islands).to_have_count(5)
    expect(page.locator('#atlasRoot [data-login]')).to_be_visible()
    assert page.evaluate("document.querySelector('#ta-subject').length===Object.keys(UNEC.getSubjectCatalog()).length")
    page.locator('.ta-pages button').last.click()
    expect(islands.first).to_have_attribute('data-island', '5')
    page.locator('#ta-subject').select_option(index=1)
    expect(page.locator('.ta-selection h2')).to_have_text('Mikroiqtisadiyyat')
    page.locator('.ta-actions a').last.click()
    page.wait_for_function("UNEC.route.subject==='Mikroiqtisadiyyat'")
    page.go_back()
    expect(page.locator('.ta-selection h2')).to_have_text('Mikroiqtisadiyyat')
    expect(islands).to_have_count(5)
    page.evaluate("""() => {
      window.getCurrentUser=()=>({uid:'fixture',getIdToken:async()=>'fixture'});
      window.stops=0;
      const db={collection:()=>db,doc:()=>db,onSnapshot(next,fail){
        window.sendRows=rows=>next({docs:rows.map(row=>({data:()=>row}))});
        window.rejectRows=fail;
        window.sendRows([]);
        return ()=>window.stops++;
      }};
      window.getDb=()=>db;
      dispatchEvent(new Event('unec:ownerchange'));
    }""")
    expect(page.locator('.ta-locked')).to_have_count(4)
    page.evaluate("""sendRows([{subject:'Statistika',score:9,total:10},
        {subject:'Statistika',score:7,total:10,format:'written'}])""")
    expect(page.locator('.ta-locked')).to_have_count(2)
    islands.nth(3).click()
    expect(page.locator('.ta-selection')).to_contain_text('90%')
    page.evaluate("applyTheme('arctic');setLang('en')")
    expect(page.locator('.ta-selection')).to_contain_text('Attempts · 2')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.evaluate("""() => {
        window.getCurrentUser=()=>null;
        dispatchEvent(new Event('unec:ownerchange'));
        sendRows([{subject:'Statistika',score:10,total:10}]);
    }""")
    expect(page.locator('.ta-locked')).to_have_count(4)
    assert page.evaluate('stops===1')
    page.evaluate("""() => {
      window.getCurrentUser=()=>({uid:'new',getIdToken:async()=>'fixture'});
      dispatchEvent(new Event('unec:ownerchange'));
      rejectRows();
      UNECTests.load=async()=>new Promise(()=>{});
    }""")
    page.locator('#atlasRoot [data-retry]').click()
    islands.nth(3).click()
    page.locator('.ta-actions a').first.click()
    expect(page.locator('#testSubjectSelect')).to_have_value('Statistika')
    assert page.evaluate("decodeURIComponent(testState.selectedFile.split('/').pop())===UNEC.route.query.practice")
    assert not errors, errors


with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width in (320, 390, 1024, 1440):
        page = browser.new_page(viewport=dict(width=width, height=840), service_workers='block',
                                reduced_motion='reduce')
        check(page)
        page.close()
        print(width, 'OK')
    browser.close()
