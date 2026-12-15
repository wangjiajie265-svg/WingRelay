from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/WingRelay.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    assert loc("#tasks tr").count()==7
    assert loc('[data-t="5"]').evaluate("b=>b.classList.contains('critical')")
    loc('[data-t="5"]').click()
    assert page.evaluate("plan.minimum===6 && !plan.feasible")
    loc("#clear").click()
    assert page.evaluate("plan.feasible && plan.minimum===5")
    loc("#packs").select_option("4")
    assert loc("#status.short").is_visible()
    loc("#crew").select_option("2")
    assert page.evaluate("plan.feasible && plan.minimum===4")
    loc("#reset").click()
    loc('[data-budget="6"]').click()
    assert loc("#tasks tr").count()==4
    loc(".swap").first.click()
    assert loc("#tasks .active").count()==1
    loc("#rules").click()
    page.keyboard.press("Escape")
    with page.expect_download() as evt:
        loc("#json").click()
    doc=evt.value.path().read_bytes()
    assert json.loads(doc)["chosen"]["count"]==4
    loc("#open").click()
    loc("#lines").fill("Alex,0,3\nAlex,1,2")
    loc("#apply").click()
    assert loc("#problem").text_content()
    loc("#lines").fill("=55,0,3\nB,5,7")
    loc("#apply").click()
    with page.expect_download() as evt:
        loc("#csv").click()
    assert "'=55" in evt.value.path().read_text(encoding="utf-8-sig")
    loc("#open").click()
    loc("#file").set_input_files({"name":"plan.json","mimeType":"application/json","buffer":doc})
    loc("#editor").wait_for(state="hidden")
    assert page.evaluate("plan.packs===6 && plan.chosen.count===4")
    page.set_viewport_size({"width":1320,"height":900})
    page.emulate_media(media="print")
    assert loc("#tasks").is_visible()
    assert not loc("#open").is_visible()
    assert page.pdf(prefer_css_page_size=True,print_background=True).startswith(b"%PDF-")
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
