"""Attach a scoped synthetic file to one room and observe stale/recovery states."""
from pathlib import Path
import json
import os
import re
import shutil
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    with tempfile.TemporaryDirectory(prefix="world-demo-") as work:
        source = Path(work) / "observer.json"

        def replace(revision, phase):
            command = ["node","--input-type=module","-e",
                       "import {example} from './fixtures/observation.js';"
                       f"console.log(JSON.stringify(example(Date.now(),{revision},{phase})))"]
            value = json.loads(subprocess.check_output(command,cwd=ROOT))
            value["claimExecution"]["rows"][0]["worker"] and value["claimExecution"]["rows"][0]["worker"].update(
                {"lane":"SYNTHETIC_INTERNAL_LANE"})
            value["nodes"][0]["snapshot"]["node"]["hostname"]="SYNTHETIC_INTERNAL_HOST"
            tmp=source.with_suffix(".tmp")
            tmp.write_text(json.dumps(value))
            tmp.replace(source)

        replace(1,0)
        server=subprocess.Popen(["node","--input-type=module","-e","""
          import {fileObserver} from './server/observer.js';
          import {makeServer} from './server/http.js';
          const mirror=await fileObserver(process.argv[1]);
          await mirror.refresh();
          setInterval(()=>mirror.refresh(),500);
          const {server}=makeServer({mirror});
          server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/#observe='+mirror.pin));
        """,str(source)],cwd=ROOT,stdout=subprocess.PIPE,text=True)
        try:
            host_url=server.stdout.readline().strip()
            plain_url=host_url.split("#")[0]
            assert re.match(r"http://127\.0\.0\.1:\d+/#observe=",host_url)
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"),
                                               args=["--enable-unsafe-swiftshader"])
                errors=[]

                def page(url,kind):
                    context=browser.new_context(viewport={"width":1180,"height":800})
                    context.add_init_script(f"localStorage.setItem('yard:render','{kind}')")
                    p=context.new_page()
                    p.on("pageerror",lambda e:errors.append(str(e)))
                    p.set_default_timeout(15000)
                    p.goto(url)
                    p.wait_for_selector("#paint button")
                    return p

                owner=page(host_url,"economy")
                assert "#" not in owner.url
                owner.click("#enter")
                expect(owner.locator("#feed")).to_have_text("Exercise · claimed")
                owner.click("#showKey")
                key=owner.locator("#content .key").inner_text()
                owner.click("#dismiss")
                guest=page(plain_url,"atlas")
                guest.click('[data-mode="join"]')
                guest.fill("#key",key)
                guest.click("#enter")
                expect(guest.locator("#feed")).to_have_text("Exercise · claimed")
                isolated=page(plain_url,"atlas")
                isolated.click('[data-mode="solo"]')
                isolated.click("#enter")
                expect(isolated.locator("#mission")).to_be_visible()
                expect(isolated.locator("#feed")).not_to_be_visible()
                guest.click("#feed")
                expect(guest.locator("#content")).to_contain_text("4 observed lanes")
                expect(guest.locator("#content")).not_to_contain_text("SYNTHETIC_INTERNAL")
                replace(2,1)
                for p in [guest,owner]:
                    expect(p.locator("#feed")).to_have_text("Exercise · running",timeout=7500)
                replace(3,2)
                expect(guest.locator("#feed")).to_have_text("Exercise · unknown",timeout=7500)
                expect(guest.locator("#content")).not_to_contain_text("2 observed lanes")
                source.unlink()
                expect(owner.locator("#feed")).to_have_text("Feed · unknown",timeout=7500)
                replace(4,1)
                expect(owner.locator("#feed")).to_have_text("Exercise · running",timeout=7500)
                expect(owner.locator("#mission h2")).to_have_text("Claim the signal")
                expect(isolated.locator("#feed")).not_to_be_visible()
                assert not errors,errors
                browser.close()
                print("PASS · two authorized profiles · third isolated · claimed → running → stale → unavailable → recovered")
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__=="__main__":
    main()
