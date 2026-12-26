"""Run after npm run build. Requires Python Playwright and the two browsers, never a real API key."""
import json,os,sys,subprocess,time,urllib.request,shutil
from playwright.sync_api import sync_playwright
from contextlib import contextmanager
@contextmanager
def server(port=4210,**opts):
    link='http://127.0.0.1:'+str(port)
    proc=subprocess.Popen(['node','--import','./qa/mock-gateway.mjs','server.mjs'],env={**os.environ,'PORT':str(port),**opts},stdout=subprocess.PIPE,text=True)
    try:
        for i in range(80):
            try:
                if urllib.request.urlopen(link+'/healthz',timeout=1).read()==b'ok':break
            except Exception:time.sleep(.1)
        else:raise Exception('no health check')
        yield link
    finally:
        proc.terminate();proc.wait(timeout=5)
        for line in proc.stdout:
            if line.startswith('{'):print('adapter',line.strip())
def start(p,engine):
    binary=os.getenv('CHROMIUM_BIN') or (shutil.which('chromium') if os.path.exists('/usr/lib/chromium/chromium') else None)
    return getattr(p,engine).launch(executable_path=binary if engine=='chromium' else None)
def view(browser,link,session=None,route='/?provider=fosta',width=390,height=844):
    context=session or browser.new_context(viewport={'width':width,'height':height},has_touch=True,is_mobile=True)
    page=context.new_page()
    page.add_init_script("window.addEventListener('xoan-timing',e=>window.latestTiming=e.detail)")
    page.on('pageerror',lambda e: print('PAGE ERROR',str(e)[:120]))
    page.set_default_timeout(6500)
    calls=[]
    def capture(req):
        if req.method=='POST' and req.url.endswith('/api/work'):
            b=req.post_data_json
            calls.append({k:b.get(k) for k in ['action','provider','style','model','protocol','preferChat']})
    page.on('request',capture)
    page.goto(link+route)
    page.locator('button.send:enabled').wait_for()
    return page,calls
def send(page,prompt):
    page.locator('.composer textarea').fill(prompt)
    page.get_by_role('button',name='Gửi tin nhắn',exact=True).click()
def finished(page):
    page.get_by_role('button',name='Gửi tin nhắn',exact=True).wait_for()
def luna(page):
    page.locator('button.model').click()
    page.locator('button.modelRow').filter(has_text='GPT 6 Luna').first.click()
def result(page):
    return page.evaluate("()=>window.latestTiming||{}")
def check(engine,browser,link):
    page,reqs=view(browser,link)
    luna(page)
    t=time.monotonic()
    send(page,'hi')
    page.locator('article .markdown').first.wait_for()
    print('first visible', round(time.monotonic()-t,3),page.locator('article .markdown').inner_text()[:30],page.locator('button.send').get_attribute('aria-label'),flush=True)
    assert page.locator('button.send').get_attribute('aria-label')=='Dừng trả lời'
    finished(page);page.wait_for_timeout(90)
    assert page.locator('article .markdown').inner_text().strip()=='Chào bạn!'
    assert len(reqs)==1 and reqs[0]['style']=='fast' and reqs[0]['model']=='gpt-6-luna'
    assert time.monotonic()-t<5
    record=result(page)
    print(engine,'F02 F03 F15',json.dumps({k:record.get(k) for k in ['clock','metrics','protocol']}))
    send(page,'resume')
    page.locator('article .markdown').last.get_by_text('Chào',exact=True).wait_for()
    before=page.context
    page.close()
    new,more=view(browser,link,before,'/')
    new.locator('article .markdown').last.get_by_text('Chào bạn!',exact=True).wait_for()
    finished(new)
    assert len(new.locator('article .markdown').all())==2
    assert [x['action'] for x in more]==['watch'],more
    assert result(new).get('firstMs') is None
    print(engine,'J02 one watch, no new start, no fake timing',flush=True)
    before.close()
if __name__=='__main__':
 with server(QA_CATALOG_MS='5000') as link,sync_playwright() as p:
    for engine in sys.argv[1:] or ['chromium','webkit']:
        b=start(p,engine);check(engine,b,link);b.close()
