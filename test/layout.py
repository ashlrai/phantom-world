"""Verify control centers at common sizes in the low-power map."""
from pathlib import Path
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright

SIZES = [
    (1920,1080), (1366,768), (1024,600), (800,600), (820,380),
    (768,1024), (390,844), (375,667), (320,568), (667,375)
]
OCCLUDED = """() => {
  const issues = [];
  for (const b of document.querySelectorAll("button")) {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const top = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if (!top || !b.contains(top)) issues.push(b.ariaLabel || b.textContent);
  }
  return issues;
}"""


def main():
    server = subprocess.Popen(["node","--input-type=module","-e","""
      import {makeServer} from './server/http.js';
      const {server}=makeServer();
      server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
    """], stdout=subprocess.PIPE, text=True, cwd=Path(__file__).resolve().parents[1])
    try:
        url = "http://127.0.0.1:" + str(int(server.stdout.readline())) + "/"
        with sync_playwright() as driver:
            browser = driver.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
            tab = browser.new_page()
            tab.add_init_script("localStorage.setItem('yard:render','atlas')")
            tab.goto(url)
            tab.wait_for_selector("#paint button")
            for mode in ("lobby","solo"):
                if mode=="solo":
                    tab.click('[data-mode="solo"]')
                    tab.click("#enter")
                    tab.wait_for_selector("#mission h2")
                for width,height in SIZES:
                    tab.set_viewport_size(dict(width=width,height=height))
                    tab.evaluate("() => new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))")
                    issues=tab.evaluate(OCCLUDED)
                    assert not issues,(mode,width,height,issues)
            browser.close()
            print("PASS · map lobby and solo controls at",len(SIZES),"viewport sizes")
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()
