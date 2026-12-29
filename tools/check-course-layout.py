"""Check the home, directory and course UI locally with Playwright and Chromium."""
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


def check_home(page, width):
    page.goto('http://localhost/?splash=off#/home')
    expect(page.locator('#homeAssistant')).to_be_visible()
    expect(page.locator('#studyDay, .home-day, #homeSearchForm, #homeSummary, .home-library, .home-focus')).to_have_count(0)
    expect(page.locator('#homeNews a').first).to_be_visible()
    for selector, expr in [('#stat-subjects', 'Object.keys(UNEC.getSubjectCatalog()).length'),
                           ('#stat-pdfs', 'UNEC.getIndex().length')]:
        expect(page.locator(selector)).to_have_text(str(page.evaluate(expr)))
    # Reduced-motion sessions start still, but allow manual navigation and explicit playback.
    animation = page.locator('.panorama img').last
    expect(page.locator('#togglePanorama use')).to_have_attribute('href', '#i-play')
    expect(animation).to_be_visible()
    assert animation.evaluate('img => img.getAnimations()[0].playState') == 'paused'
    for place in ['Şuşa', 'Qəbələ', 'Lənkəran', 'Naxçıvan', 'Qobustan', 'Göygöl', 'Şəki', 'Xınalıq', 'Bakı']:
        page.locator('#nextPanorama').click()
        expect(page.locator('#panoramaName')).to_have_text(place)
        expect(page.locator('.panorama picture')).to_have_count(1)
        assert animation.evaluate('img => img.naturalWidth') == (900 if width <= 740 else 1536)
    page.locator('#togglePanorama').click()
    page.wait_for_function("document.querySelector('.panorama img').getAnimations()[0].playState === 'running'")
    animation.evaluate('img => img.getAnimations()[0].finish()')
    expect(page.locator('#panoramaName')).to_have_text('Şuşa')
    page.locator('#togglePanorama').click()
    expect(page.locator('#togglePanorama use')).to_have_attribute('href', '#i-play')
    why = page.locator('#homeWhy')
    why.click()
    expect(page.get_by_role('dialog', name='Niyə məhz UNEC Students Hub?')).to_be_visible()
    page.locator('#sheet-why [data-sheet-close]').press('Escape')
    expect(why).to_be_focused()
    shortcuts = page.locator('#homeShortcuts')
    expect(shortcuts.locator('a[aria-label] svg')).to_have_count(4)
    if width < 700:
        assert shortcuts.inner_text().strip() == ''
    else:
        expect(shortcuts.locator('a span').first).to_be_visible()
    links = shortcuts.locator('a')
    first = links.first.get_attribute('href')
    links.first.press('Alt+ArrowRight')
    expect(links.nth(1)).to_have_attribute('href', first)
    expect(links.nth(1)).to_be_focused()
    links.nth(1).press('Alt+ArrowLeft')
    expect(links.first).to_have_attribute('href', first)
    edit = page.locator('#editShortcuts')
    edit.click()
    choice = page.locator('#shortcutOptions [data-choice=games]')
    expect(choice).to_be_disabled()
    remove = page.locator('#shortcutSlots [data-remove]').first
    remove.click()
    page.locator('#saveShortcuts').click()
    expect(shortcuts.locator('a')).to_have_count(3)
    shortcuts.locator('button').click()
    choice.click()
    page.locator('#saveShortcuts').click()
    page.reload()
    expect(shortcuts.locator('a')).to_have_count(4)
    games = shortcuts.locator('a').first
    expect(games).to_have_attribute('href', '#/games')
    edit.click()
    remove.click()
    page.locator('#sheet-shortcuts [data-sheet-close]').click()
    expect(games).to_have_attribute('href', '#/games')
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    if width in (390, 1440):
        # Holding a shortcut edits it without navigating. Its color follows the item.
        games.hover()
        page.mouse.down()
        expect(page.locator('#sheet-shortcuts')).to_be_visible()
        page.mouse.up()
        page.locator('[data-color="#995bff"]').click()
        page.locator('#shortcutRight').click()
        page.locator('#saveShortcuts').click()
        links = shortcuts.locator('a')
        expect(links.nth(1)).to_have_attribute('href', '#/games')
        links.nth(1).drag_to(links.first)
        page.reload()
        expect(games).to_have_attribute('href', '#/games')
        assert games.evaluate("el => el.style.getPropertyValue('--tone')") == '#995bff'
    games.click()
    expect(page.locator('#main-games')).to_be_visible()


def check_timer(page, width):
    page.goto('http://localhost/?splash=off#/timer')
    assistant = page.locator('#appHeader #homeAssistant')
    expect(assistant).to_be_in_viewport()
    expect(page.locator('#ai-button')).to_have_count(0)
    assistant.click()
    expect(assistant).to_have_attribute('aria-expanded', 'true')
    chat = page.locator('#ai-chat')
    expect(chat).to_be_in_viewport(ratio=0.99)
    box = chat.bounding_box()
    assert box['x'] + box['width'] > width * 0.8
    assert box['y'] >= assistant.bounding_box()['y'] + assistant.bounding_box()['height']
    chat.locator('#ai-header button').last.click()
    expect(assistant).to_have_attribute('aria-expanded', 'false')
    ring = page.locator('.pomodoro-circle-wrap').bounding_box()
    stats = page.locator('.pomodoro-stat')
    first, second = stats.first.bounding_box(), stats.last.bounding_box()
    assert first['x'] >= ring['x'] + ring['width']
    assert second['y'] >= first['y'] + first['height']
    expect(page.locator('.pomodoro-stats .pomodoro-dot')).to_have_count(4)
    assert page.locator('.pomodoro-controls').bounding_box()['y'] >= ring['y'] + ring['height']
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    page.locator('#pmode-short').click()
    expect(page.locator('#pmode-short')).to_have_attribute('aria-pressed', 'true')
    page.locator('#pmode-focus').click()
    expect(page.locator('#pomodoro-time')).to_have_text('25:00')


def check(browser, width):
    desktop = width >= 1024
    page = browser.new_page(viewport={'width': width, 'height': 768},
                            is_mobile=not desktop, has_touch=not desktop,
                            service_workers='block', reduced_motion='reduce')
    page.route('**/*', serve)
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.add_init_script("localStorage.setItem('unec_speed','full');localStorage.setItem('unec_scene_mode','day')")
    check_home(page, width)
    check_timer(page, width)
    page.goto('http://localhost/?splash=off#/more')
    general = page.locator('#moreGroupMain')
    expect(general.locator('a[href="#/compass"], #rowNews')).to_have_count(0)
    expect(page.locator('#androidInstallNote')).to_have_count(0)
    expect(page.locator('#notifBtn')).to_be_visible()
    expect(general.locator('a[href="#/support"]:visible')).to_have_count(0 if desktop else 1)
    page.goto('http://localhost/?splash=off#/functions')
    expect(page.locator('#functionsList .function-card')).to_have_count(18 if desktop else 19)
    groups = page.locator('#functionsList .functions-group')
    expect(groups.locator('h3')).to_have_text([
        'Tədris və akademik', 'Faydalı alətlər və karyera', 'İnteraktiv öyrənmə', 'Dərsdənkənar', 'Digər'])
    assert groups.evaluate_all('''els => els.map(el =>
        Array.from(el.querySelectorAll('a'), a => a.dataset.functionId))''') == [
        ['tests', 'gpa', 'requests', 'academy', 'curriculum'], ['compass', 'career', 'student-plus', 'timer'],
        ['missions', 'forest', 'aquarium', 'atlas'], ['games', 'arena-records'],
        ['courses', 'favorites'] + ([] if desktop else ['support']) + ['dashboard']]
    expect(page.locator('#functionsQuick')).to_be_hidden()
    page.evaluate('''() => {
        localStorage.setItem('unec_function_usage', JSON.stringify({timer: 2, tests: 1}))
        UNEC.renderFunctionDirectory()
    }''')
    expect(page.locator('#functionsQuickList a')).to_have_count(1)
    expect(page.locator('#functionsQuickList a')).to_have_attribute('href', '#/timer')
    expect(page.locator('#studyDesk button').first).to_be_visible()
    for count in (3, 4):
        page.evaluate('''n => {
            const ids = ['timer', 'academy', 'requests', 'student-plus'].slice(0, n)
            localStorage.setItem('unec_function_usage', JSON.stringify(Object.fromEntries(ids.map(id => [id, 2]))))
            UNEC.renderFunctionDirectory()
        }''', count)
        icons = page.locator('#functionsQuickList .function-icon')
        expect(icons).to_have_count(count)
        assert icons.evaluate_all('''icons => icons.every(icon => {
            const box = icon.getBoundingClientRect()
            const card = icon.parentElement.getBoundingClientRect()
            const first = icons.find(i => i.parentElement.getBoundingClientRect().top === card.top)
            return box.width === box.height && box.width >= 32 && box.top === first.getBoundingClientRect().top
        })''')
    assert page.locator('.functions-screen .function-card, #studyDesk button').evaluate_all(
        "cards => cards.every(c => getComputedStyle(c).borderTopWidth === '1px' && c.scrollWidth <= c.clientWidth + 1)")
    filters = page.locator('.functions-filters button')
    picker = page.locator('#functionCategory')
    def choose(index):
        if width < 768:
            picker.select_option(index=index)
        else:
            filters.nth(index).click()

    expect(filters).to_have_text(['Hamısı', 'Akademik', 'Karyera', 'Alətlər', 'Planlaşdırma', 'İnteraktiv', 'Dərsdənkənar'])
    assert groups.nth(2).locator('.function-icon').evaluate_all(
        'els => new Set(els.map(el => getComputedStyle(el).backgroundColor)).size') == 4
    choose(5)
    expect(page.locator('#functionsQuick')).to_be_hidden()
    expect(groups.locator('.function-name')).to_have_text(['Dərs missiyaları', 'Dərs meşəsi', 'Dərs akvariumu', 'Təhsil xəritəsi'])
    choose(6)
    expect(groups.locator('.function-name')).to_have_text(['Oyunlar', 'Arena rekordları'])
    choose(0)
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    side = page.locator('#sideNav')
    if desktop:
        expect(side.locator('a')).to_have_text(['Ana Səhifə', 'Funksiyalar', 'Kurslar', 'Daha Çox'])
        expect(page.locator('#functionsList a').last).to_be_in_viewport()
        page.locator('#functionsList [data-function-id=gpa]').click()
        expect(side.locator('[aria-current=page]')).to_have_text('Funksiyalar')
        side.locator('[data-nav=courses]').click()
    else:
        expect(page.locator('.bn-item')).to_have_count(4)
        page.locator('.bn-item[data-route=courses]').click()

    expect(page.locator('#appHeader #homeAssistant')).to_be_in_viewport()
    track = page.locator('#major-chips')
    if width < 768:
        major = page.locator('#majorSelect')
        expect(major).to_be_visible()
        expect(track).to_be_hidden()
        expect(page.locator('.subject-card').first).to_be_in_viewport()
        assert page.evaluate('document.documentElement.scrollWidth') <= width
        key = track.locator('button').last.get_attribute('data-major')
        major.select_option(key)
        page.locator('.material-year-options button').nth(1).click()
        expect(major).to_have_value(key)
        expect(track.locator('[aria-pressed=true]')).to_have_attribute('data-major',key)
        assert not errors, errors
        page.close()
        return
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
