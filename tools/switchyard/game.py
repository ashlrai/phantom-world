"""Run the branch's original browser scenarios with only a graphics preference."""
from pathlib import Path
import runpy
import sys
from urllib.parse import urlsplit

from playwright.sync_api import Browser, BrowserType, Page

root = Path(__file__).resolve().parents[2] / 'test'
scenario = sys.argv[1]
assert scenario in ('browser', 'durable_browser')
sys.argv = [str(root / (scenario + '.py')), *sys.argv[2:]]
launch, new_page, new_context = BrowserType.launch, Browser.new_page, Browser.new_context
goto = Page.goto
visited = []
external = []


def software(self, **kw):
    return launch(self, args=[*kw.pop('args', []), '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                             '--disable-background-networking'], **kw)


def opt_in(page):
    page.add_init_script("localStorage.setItem('yard:render', 'switchyard')")
    page.on('request', lambda r: external.append(urlsplit(r.url).hostname)
            if urlsplit(r.url).hostname != '127.0.0.1' else None)
    return page


def player(self, **kw):
    return opt_in(new_page(self, **kw))


def context(self, **kw):
    ctx = new_context(self, **kw)
    ctx.on('page', opt_in)
    return ctx


def enter(self, url, **kw):
    assert urlsplit(url).hostname == '127.0.0.1'
    response = goto(self, url, **kw)
    self.locator('#yard[data-switchyard]').wait_for(timeout=15000)
    visited.append(True)
    return response


BrowserType.launch = software
Browser.new_context, Browser.new_page, Page.goto = context, player, enter
sys.path.insert(0, str(root))
runpy.run_path(sys.argv[0], run_name='__main__')
assert len(visited) >= 2 and not external
print('PASS · Switchyard active on both loopback clients')
