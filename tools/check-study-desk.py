"""Exercise the installed offline shell, downloaded PDF, bookmarks, and cards locally."""
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from playwright.sync_api import expect, sync_playwright


class Site(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).resolve().parents[1]), **kwargs)

    def log_message(self, *args):
        pass


def check(browser, origin):
    context = browser.new_context(viewport={'width': 360, 'height': 760})
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(e))
    page.set_default_timeout(7000)
    page.set_content('<p>Page one</p><p style="break-before:page">Sample second page</p>')
    sample = page.pdf()

    def serve(route):
        url = route.request.url
        if url.startswith(origin):
            return route.continue_()
        if url.endswith('.pdf'):
            return route.fulfill(body=sample, content_type='application/pdf',
                                 headers={'Access-Control-Allow-Origin': '*'})
        return route.abort()

    context.route('**/*', serve)
    page.goto(origin + '/?splash=off#/functions')
    page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=45000)
    page.evaluate("UNEC.go(UNEC.matHref(UNEC.getIndex()[0]).slice(1))")
    actions = page.locator('.md-reader-actions')
    offline = actions.locator('#mdOffline button')
    expect(offline).to_be_visible()
    icons = actions.locator('[data-action], .fav-btn')
    expect(icons).to_have_count(3)
    for icon in icons.all():
        assert icon.get_attribute('aria-label') and not icon.inner_text().strip()
    assert actions.evaluate('''row => {
        const controls = [...row.querySelectorAll('#mdOffline button, [data-action], .fav-btn')];
        const rects = controls.map(button => button.getBoundingClientRect());
        return row.scrollWidth <= row.clientWidth && rects.every((box, i) =>
            box.top === rects[0].top && (!i || rects[i-1].right <= box.left));
    }''')
    offline.click()
    expect(page.locator('#mdOffline span')).to_contain_text('KB')
    context.set_offline(True)
    page.reload()
    page.locator('#mdRead').click()
    number = page.locator('.reader-bar input')
    expect(number).to_be_enabled()
    number.fill('2')
    number.press('Enter')
    page.locator('.reader-mark').click()
    desk = page.locator('.study-desk')
    desk.locator('[data-desk=add]').click()
    desk.locator('[name=a]').fill('My title')
    desk.locator('[name=b]').fill('Sample answer')
    desk.locator('[type=submit]').click()
    expect(desk.locator('strong')).to_have_text('My title')
    desk.locator('[data-desk=card]').click()
    desk.locator('[name=subject]').fill('Statistika')
    desk.locator('[type=submit]').click()
    expect(desk.locator('.deck-filter select')).to_have_value('1')
    desk.locator('[data-desk=practice]').click()
    desk.locator('[data-desk=flip]').click()
    expect(desk.locator('section p')).to_have_text('Sample answer')
    desk.locator('[data-desk=front]').click()
    expect(desk.locator('section p')).to_be_hidden()
    desk.locator('[data-desk=flip]').click()
    desk.locator('[data-desk=known]').click()
    expect(desk.locator('.deck-goal')).to_contain_text('1 / 5')
    expect(desk.locator('[data-desk=practice]')).to_have_count(0)
    desk.locator('header button').click()
    number.fill('1')
    number.press('Enter')
    page.locator('[data-control=close]').click()
    page.evaluate("UNEC.go('/functions')")
    page.locator('[data-open=bookmarks]').click()
    desk.locator('[data-desk=go]').click()
    expect(number).to_have_value('2')
    page.locator('[data-control=close]').click()
    page.locator('[data-open=offline]').click()
    expect(desk.locator('article')).to_have_count(1)
    desk.locator('.library-controls button').click()
    expect(desk.locator('article')).to_have_count(0)
    desk.locator('header button').click()
    page.evaluate("UNEC.go('/timer?section=planner')")
    page.locator('#planner [data-do=new]').click()
    page.locator('#lesson-form [name=name]').fill('Offline timetable')
    page.locator('#lesson-form [name=repeat]').select_option('lower')
    page.locator('#lesson-form button.btn--primary').click()
    page.reload()
    expect(page.locator('#planner [data-lesson]')).to_contain_text('Offline timetable')
    page.evaluate("UNEC.go('/home')")
    expect(page.locator('#home-agenda')).to_contain_text('Offline timetable')
    assert not errors, errors
    print('Offline reload, PDF, saved page, notes, cards and removal OK')
    context.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Site) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser, f'http://127.0.0.1:{server.server_port}')
        browser.close()
        server.shutdown()
