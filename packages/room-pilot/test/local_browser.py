"""Trust just this fixture's server leaf in a disposable Linux Chromium home."""
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


def open_page(driver, stack, certificate, origin, width, *, headless=True):
    if sys.platform != "linux":
        raise RuntimeError("The profile-local NSS helper requires Linux Chromium")
    home = Path(stack.enter_context(TemporaryDirectory(prefix="room-browser-")))
    db = home / ".pki/nssdb"
    db.mkdir(parents=True)
    tool = ["certutil", "-d", "sql:" + str(db)]
    subprocess.run([*tool, "-N", "--empty-password"], check=True)
    # P trusts this peer directly. It grants no certificate-signing trust.
    subprocess.run([*tool, "-A", "-n", "Local pilot", "-t", "P,,", "-i", certificate], check=True)
    browser = driver.chromium.launch(
        executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"),
        headless=headless,
        env={**os.environ, "HOME": str(home), "XDG_CONFIG_HOME": str(home / ".config"),
             "XDG_DATA_HOME": str(home / ".local/share")},
    )
    stack.callback(browser.close)
    tab = browser.new_page(viewport={"width": width, "height": 850})
    tab.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
    return tab


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    ports = json.loads((folder / "ports.json").read_text())
    with sync_playwright() as driver, ExitStack() as stack:
        for subject, port in ports.items():
            origin = f"https://127.0.0.1:{int(port)}"
            tab = open_page(driver, stack, folder / "loopback.pem", origin, 1150, headless=False)
            tab.goto(origin)
            print(subject, origin)
        input("Press Enter when finished to close the disposable browsers. ")
