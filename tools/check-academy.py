"""Local academy checks. No traffic to YouTube or student accounts."""
import runpy
from pathlib import Path

layout = runpy.run_path(str(Path(__file__).with_name('check-course-layout.py')))
expect = layout['expect']
with layout['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=layout['which']('chromium'))
    for width, language in [(320,'az'), (1280,'en')]:
        page = browser.new_page(viewport={'width':width,'height':840}, service_workers='block')
        page.set_default_timeout(12000)
        page.set_default_navigation_timeout(30000)
        page.on('pageerror', lambda error: print(error))
        page.route('**/*',layout['serve'])
        page.goto('http://localhost/?splash=off#/functions')
        page.evaluate('l=>setLang(l)',language)
        page.locator('#functionsList [data-function-id=academy]').click()
        root = page.locator('#academyRoot')
        expect(root.locator('h1')).to_have_text('Video Akademiya' if language=='az' else 'Video Academy')
        root.locator('input').fill('UNEC <test>')
        root.locator('form select').select_option(index=1)
        root.locator('textarea').fill('https://example.org/watch?v=abcdefghijk')
        root.locator('form button').click()
        expect(root.locator('[role=status]')).not_to_be_empty()
        root.locator('textarea').fill('https://youtu.be/abcdefghijk\nhttps://youtube.com/watch?v=12345678901')
        root.locator('form button').click()
        expect(root.locator('.va-count')).to_have_text('0 / 2')
        assert not page.locator('#va-api').count()
        root.locator('.va-mark').click()
        root.locator('.va-list button').last.click()
        root.locator('textarea').fill('Private notes')
        page.reload()
        expect(root.locator('textarea')).to_have_value('Private notes')
        expect(root.locator('.va-count')).to_have_text('1 / 2')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=f'/tmp/academy-{width}.png')
        page.evaluate("""window.YT={Player:class {
          constructor(host, opts){
            window.fixture=this
            this.options=opts
            setTimeout(()=>opts.events.onReady(),20)
          }
          getPlaylist(){return ['abcdefghijk','ABCDEFGHIJK','12345678901']}
          getCurrentTime(){return 96}
          getVideoData(){return {video_id:this.options.videoId,title:'Lecture'}}
          destroy(){this.destroyed=true}
        }}""")
        root.locator('.va-play').click()
        page.wait_for_function('window.fixture')
        page.evaluate('fixture.options.events.onStateChange({target:fixture,data:2})')
        page.evaluate("location.hash='/functions'")
        page.wait_for_function('fixture.destroyed')
        page.evaluate("location.hash='/academy'")
        expect(root.locator('.va-play')).to_contain_text('1:36')
        root.locator('.va-add').click()
        root.locator('input').fill('Playlist')
        root.locator('form select').select_option(index=1)
        root.locator('textarea').fill('https://youtube.com/playlist?list=PL12345678901')
        root.locator('form button').click()
        expect(root.locator('.va-count')).to_have_text('0 / 3')
        page.evaluate("window.getCurrentUser=()=>({uid:'fixture'});dispatchEvent(new Event('unec:ownerchange'))")
        expect(root.locator('form')).to_be_visible()
        expect(root.locator('.va-switch')).to_have_count(0)
        page.close()
        print(width,language,'OK')
    browser.close()
