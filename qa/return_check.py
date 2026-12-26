"""From source/, run python3 qa/return_check.py. No network outside localhost."""
from quick import *
from http.client import HTTPConnection
from urllib.parse import urlsplit
def handshake(port,path,previous=''):
    connection=HTTPConnection("127.0.0.1",port,timeout=5)
    connection.request('GET',path,headers={'host':'xoan-ai.onrender.com','x-forwarded-proto':'https','cookie':previous})
    response=connection.getresponse()
    assert response.status==303
    data=[v.split(';')[0] for k,v in response.getheaders() if k.lower()=='set-cookie']
    location=response.getheader('location')
    response.read()
    connection.close()
    return location,data
def oauth(engine,b):
    port=4765
    with server(port=port,QA_IDENTITY='1',QA_GUEST='1') as link:
        location,cookies=handshake(port,'/openrouter/start')
        assert urlsplit(location).hostname=='openrouter.ai' and 'S256' in location
        failed,_=handshake(port,'/openrouter/finish?error=access_denied',cookies[0])
        ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        cancelled,requests=view(b,link,ctx,failed)
        cancelled.get_by_text("Chưa kết nối OpenRouter. Bạn có thể thử lại.",exact=True).wait_for()
        assert not requests and cancelled.url==link+'/'
        cancelled.close()
        location,cookies=handshake(port,'/openrouter/start')
        ok,session=handshake(port,'/openrouter/finish?code=synthetic',cookies[0])
        assert ok=='/?connected=openrouter'
        # Copy only the synthetic application cookie to the HTTP loopback test context.
        name,value=session[-1].split('=',1)
        assert name=='xoan_key_openrouter'
        ctx.add_cookies([{'name':name,'value':value,'httpOnly':True,'domain':'127.0.0.1','path':'/api','sameSite':'Strict'}])
        page,reqs=view(b,link,ctx,ok)
        page.get_by_text("Đã kết nối OpenRouter · Mô hình miễn phí",exact=True).wait_for()
        assert page.url==link+'/'
        send(page,'hi');finished(page)
        assert page.locator('article .markdown').inner_text()=='Chào bạn!'
        assert len(reqs)==1
        assert (reqs[0]['provider'],reqs[0]['model'],reqs[0]['style'])==('openrouter','openrouter/free','fast')
        assert not page.evaluate("()=>document.cookie.includes('xoan_key_openrouter')")
        ctx.close()
        print(engine,'S09 · mock PKCE browser return and denial, query cleared, one openrouter/free fast chat via local mock')
def restart(engine,b):
    port=4766
    with server(port=port) as link:
        page,reqs=view(b,link)
        ctx=page.context
        luna(page);send(page,'hang')
        page.locator('article .markdown').last.get_by_text('Chào',exact=True).wait_for()
        # Wait for the asynchronous encryption checkpoint to finish before closing the page.
        page.wait_for_timeout(180)
        page.close()
        assert len(reqs)==1
    with server(port=port) as link:
        page,reqs=view(b,link,ctx,'/')
        page.get_by_text('Chưa tìm thấy bản tạm.',exact=False).first.wait_for(timeout=12000)
        assert reqs and all(req['action']=='watch' for req in reqs)
        assert page.locator('article .markdown').last.inner_text()=='Chào'
        assert 'Chưa hoàn tất' in page.locator('.error').last.inner_text()
        print(engine,'J09 · stopped server during output, new process returned missing job, retained partial answer,',len(reqs),'watch, no new start')
        ctx.close()
with sync_playwright() as pw:
    for engine in ['chromium','webkit']:
        b=start(pw,engine)
        oauth(engine,b)
        restart(engine,b)
        b.close()
