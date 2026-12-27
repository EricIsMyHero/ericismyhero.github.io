"""Test the private annual recap against local Firestore fixtures."""
import runpy
from pathlib import Path

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']

with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320,'az'),(390,'en'),(1280,'az')]:
        page = browser.new_page(viewport={'width':width,'height':820}, service_workers='block')
        page.route('**/*',layout['serve'])
        page.route('**/api/ask', lambda route: route.fulfill(
            headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'},
            json={'enabled':False,'minutes':5}))
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto('http://localhost/?splash=off#/functions', timeout=20000)
        page.evaluate("""language=>{
          setLang(language);
          window.isLoggedIn=()=>true;
          window.getCurrentUser=()=>({uid:'fixture',displayName:'Student',getIdToken:async()=>'fixture'});
          window.getProfile=()=>({name:'Student',progress:{}});
          window.requests=0;
          const normal={collection:()=>normal,doc:()=>normal,orderBy:()=>normal,limit:()=>normal,
            get:async()=>({empty:true,exists:false}),where:()=>annual};
          const annual={where:()=>annual,orderBy:()=>annual,limit:()=>annual,startAfter:()=>annual,
            get:async()=>{
              requests++;
              if(requests===3||requests===5)return new Promise(resolve=>window.finish=()=>resolve({docs:[]}));
              if(requests===4)throw Error('Offline');
              const doc={data:()=>({subject:'Statistika <em>',percent:86,timestamp:{toMillis:()=>Date.now()}})};
              return {docs:Array(requests===1?20:1).fill(doc)};
            }};
          window.getDb=()=>normal;
        }""",language)
        page.locator('#functionsList [data-function-id=dashboard]').click()
        opener = page.locator('#wrapped-open')
        expect(opener).to_be_visible()
        assert page.evaluate('requests') == 0
        opener.click()
        dialog = page.locator('#wrapped')
        expect(dialog.locator('dd').first).to_have_text('21')
        expect(dialog.locator('em')).to_have_count(0)
        expect(dialog.locator('li')).to_have_count(12)
        assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth')
        with page.expect_download() as download:
            dialog.locator('[data-wrap=save]').click()
        assert download.value.path().read_bytes().startswith(b'\x89PNG')
        year = dialog.locator('select')
        year.select_option(index=1)
        year.select_option(index=2)
        expect(dialog.locator('[data-wrap=more]')).to_be_visible()
        page.evaluate('finish()')
        expect(dialog.locator('a')).to_have_count(0)
        dialog.locator('[data-wrap=more]').click()
        page.evaluate("dispatchEvent(new Event('unec:ownerchange'));finish()")
        expect(dialog).to_be_hidden()
        assert not dialog.inner_html()
        assert not errors, errors
        print(width,language,'OK')
        page.close()
    browser.close()
