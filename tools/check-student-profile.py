"""Local student profile flows. No live Firebase or public writes."""
from pathlib import Path
import runpy

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']
headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'}
views, saved = [], []

def api(route):
    if route.request.method == 'OPTIONS':
        return route.fulfill(headers=headers)
    body = route.request.post_data_json
    assert body['idToken'] == 'fixture'
    action = body['action']
    if action == 'student-profile-view':
        assert 'uid' not in body and body['room']
        views.append(body['kind'])
        data = dict(name='Aysel',bio='UNEC <b>student</b>',major='Maliyyə',year='2',rank='Expert')
    elif action == 'student-profile-settings':
        data = dict(bio='',faculty=False,major=False,year=False,rank=False)
    elif action == 'student-profile-save':
        saved.append(body['settings'])
        data = body['settings']
    elif action == 'dashboard-status':
        data = dict(enabled=False,minutes=5)
    else:
        return route.abort()
    route.fulfill(json=data,headers=headers)

with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320,'az'),(390,'en'),(1280,'az')]:
        page = browser.new_page(viewport={'width':width,'height':830}, service_workers='block')
        page.route('**/*',layout['serve'])
        page.route('**/api/ask',api)
        page.set_default_timeout(5500)
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto('http://localhost/?splash=off#/functions',timeout=20000)
        page.evaluate(r"""language=>{
          setLang(language);
          window.isLoggedIn=()=>true;
          window.getCurrentUser=()=>({uid:'viewer',displayName:'Student',getIdToken:async()=>'fixture'});
          window.getProfile=()=>({name:'Student',progress:{}});
          const doc={exists:true,id:'post1234567',data:()=>({uid:'student',name:'Aysel',text:'Salam',status:'open'})};
          function db(path=''){
            const ref={collection:k=>db(path+'/'+k),doc:k=>db(path+'/'+k),
              orderBy:()=>ref,where:()=>ref,limit:()=>ref,
              get:async()=>({empty:true,exists:false,forEach:()=>{}}),
              onSnapshot:cb=>{
                if (/^\/(subject_chats|material_requests)/.test(path)) {
                  cb(path.endsWith('/post1234567')?doc:{forEach:fn=>fn(doc)});
                }
                return ()=>{};
              }};
            return ref;
          }
          window.getDb=()=>db();
          location.hash=UNEC.subjectHref(UNEC.getIndex().find(m=>m.kind==='pdf').subject);
        }""",language)
        dialog = page.locator('#student-profile')
        for selector, kind in [('.chat-avatar','subject'),('.chat-msg-name','subject'),
                               ('.req-item .req-name','request'),('.req-msg .req-avatar','reply')]:
            if kind == 'request':
                page.evaluate("location.hash='/requests'")
            if kind == 'reply':
                page.locator('.req-replies-btn').first.click()
            button = page.locator(selector).first
            if selector == '.chat-msg-name':
                button.press('Enter')
            else:
                button.click()
            expect(dialog.locator('h3')).to_have_text('Aysel')
            assert views[-1] == kind
            expect(dialog.locator('dd')).to_have_count(3)
            expect(dialog.locator('.sp-bio')).to_have_text('UNEC <b>student</b>')
            expect(dialog.locator('.sp-bio b')).to_have_count(0)
            assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth')
            page.keyboard.press('Escape')
            expect(dialog).to_be_hidden()
        page.evaluate("location.hash='/dashboard'")
        page.locator('#student-settings').click()
        dialog.locator('textarea').fill('Salam')
        dialog.locator('[name=major]').check()
        dialog.locator('[type=submit]').click()
        expect(dialog).to_be_hidden()
        assert saved[-1] == dict(bio='Salam',faculty=False,major=True,year=False,rank=False)
        page.locator('#student-settings').click()
        expect(dialog.locator('textarea')).to_be_visible()
        page.evaluate("dispatchEvent(new Event('unec:ownerchange'))")
        expect(dialog).to_be_hidden()
        assert dialog.inner_html() == ''
        assert not errors,errors
        print(width,language,'OK')
        page.close()
    browser.close()
