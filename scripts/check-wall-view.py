"""Run with Python Playwright and installed Chromium or CHROMIUM=/path/to/browser."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

public = Path(__file__).resolve().parents[1] / 'public'
source = (public / 'movement3d/app.js').read_text(encoding='utf8')
source += '\nwindow.wallState=()=>[wall.visible,wall.material.opacity,wall.material.depthWrite]'
handler = partial(SimpleHTTPRequestHandler, directory=str(public))
with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':360, 'height':545}, is_mobile=True, has_touch=True)
    page.route('**/app.js*', lambda r: r.fulfill(body=source, content_type='application/javascript'))
    page.goto(f'http://127.0.0.1:{server.server_port}/movement3d/index.html?exercise=wallsit&hud=0')
    page.locator('#loading').wait_for(state='hidden', timeout=90000)
    standard = page.locator('[data-angle="front"]')
    standard.click()
    assert page.evaluate('wallState()') == [True, 1, True]
    page.mouse.move(280, 250)
    page.mouse.down()
    page.mouse.move(190, 250, steps=5)
    page.mouse.up()
    assert page.evaluate('wallState()') == [False, 0, False]
    standard.click()
    assert page.evaluate('wallState()') == [True, 1, True]
    browser.close()
    server.shutdown()
    print('PASS wall visibility and depth after camera reset')
