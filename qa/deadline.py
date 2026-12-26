from quick import *
# Real monotonic clock, local WebKit and a provider fixture that only sends pings.
with server(port=4450) as link,sync_playwright() as pw:
 b=start(pw,'webkit')
 p,events=view(b,link)
 luna(p)
 t=time.monotonic()
 send(p,'silent')
 p.locator('.wait-label').filter(has_text='Fosta đang phản hồi chậm').wait_for(timeout=13500)
 slow=time.monotonic()-t
 assert p.get_by_role('button',name='Dừng trả lời',exact=True).is_visible()
 p.locator('.error').filter(has_text='Fosta chưa trả lời sau 30 giây.').wait_for(timeout=24000)
 total=time.monotonic()-t
 assert len(events)==1
 for caption in ['Thử lại','Đổi model','Kiểm tra kết nối']:
  assert p.locator('.actions button').filter(has_text=caption).count()==1
 assert p.locator('button[aria-label="Dừng trả lời"]').count()==0
 report=result(p)['metrics']
 report.pop('requestId',None)
 print('WebKit realtime F10',json.dumps({'warning':round(slow,3),'timeout':round(total,3),'server':report}))
 p.screenshot(path=os.path.join(os.getenv('QA_DIR','../evidence'),'webkit-timeout.png'))
 p.get_by_role('button',name='Tạo lại',exact=True).click()
 p.locator('.wait-label').filter(has_text='Đang gọi Fosta').wait_for()
 p.get_by_role('button',name='Dừng trả lời',exact=True).click()
 p.locator('.error').filter(has_text='Đã dừng').wait_for()
 assert [e['action'] for e in events]==['start','start','stop']
 assert p.locator('.outgoing').count()==1
 print('F10 J06 one manual retry, one question, stop acknowledged')
 b.close()
