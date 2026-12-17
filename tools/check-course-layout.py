"""Check the directory and course UI locally with Playwright and Chromium."""
from pathlib import Path
from shutil import which
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def serve(route):
    url = urlsplit(route.request.url)
    path = (ROOT / (unquote(url.path).lstrip('/') or 'index.html')).resolve()
    if url.hostname != 'localhost' or ROOT not in path.parents or not path.is_file():
        return route.abort()
    route.fulfill(path=path)


def check(browser, width):
    desktop = width >= 1024
    page = browser.new_page(viewport={'width': width, 'height': 768},
                            is_mobile=not desktop, has_touch=not desktop,
                            service_workers='block', reduced_motion='reduce')
    page.route('**/*', serve)
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.goto('http://localhost/?splash=off#/functions')
    expect(page.locator('#functionsList .function-card')).to_have_count(13)
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    side = page.locator('#sideNav')
    if desktop:
        expect(side.locator('a')).to_have_text(['Ana Səhifə', 'Funksiyalar', 'Kurslar', 'Daha Çox', 'Dəstək'])
        expect(page.locator('#functionsList a').last).to_be_in_viewport()
        page.locator('#functionsList [data-function-id=gpa]').click()
        expect(side.locator('[aria-current=page]')).to_have_text('Funksiyalar')
        side.locator('[data-nav=support]').click()
        expect(side.locator('[aria-current=page]')).to_have_text('Dəstək')
        side.locator('[data-nav=courses]').click()
    else:
        expect(page.locator('.bn-item')).to_have_count(4)
        page.locator('.bn-item[data-route=courses]').click()

    track = page.locator('#major-chips')
    expect(track).to_be_visible()
    expect(page.locator('.subject-card').first).to_be_in_viewport()
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    assert track.evaluate('''el => el.scrollWidth > el.clientWidth &&
        new Set(Array.from(el.children, chip => chip.offsetTop)).size === 1''')
    if desktop:
        prev, following = page.locator('[aria-controls=major-chips]').all()
        expect(prev).to_be_disabled()
        following.click()
        expect(prev).to_be_enabled()
        expect(track.locator('[aria-pressed=true]')).to_have_attribute('data-major', 'all')
        prev.click()
        expect(prev).to_be_disabled()

    first = track.locator('button').first
    last = track.locator('button').last
    first.press('End')
    expect(last).to_be_focused()
    last.press('Enter')
    expect(last).to_have_attribute('aria-pressed', 'true')
    expect(last).to_be_focused()
    page.locator('.material-year-options button').nth(1).click()
    expect(last).to_have_attribute('aria-pressed', 'true')
    expect(last).to_be_in_viewport(ratio=0.98)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=which('chromium'))
        for size in (320, 390, 768, 1024, 1440):
            check(chromium, size)
            print(f'{size}px OK')
        chromium.close()
