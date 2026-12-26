"""Local end-to-end suite. Upstream adapter is hard-disabled in mock-gateway.mjs."""
from quick import *
from pathlib import Path
import re
out=Path(os.getenv('QA_DIR','../evidence'))
out.mkdir(exist_ok=True)
errors=[]
def report(code,detail):
 print(engine,code,detail,flush=True)
def button(p,n):
 return p.get_by_role('button',name=n,exact=True)
def dialogclose(p):
 p.locator('dialog button[aria-label="Đóng"]').click()
def new(p):
 button(p,'Cuộc trò chuyện mới').click()
def check_page(p):
 assert p.evaluate("()=>document.documentElement.scrollWidth <= innerWidth+1")
 assert p.locator('.composer textarea').evaluate("e=>parseFloat(getComputedStyle(e).fontSize)>=16")
 assert p.locator('button.send').evaluate("e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.bottom<=innerHeight+1&&r.right<=innerWidth}")
def layouts(b,link):
 p,req=view(b,link)
 luna(p)
 for w,h in [(320,568),(375,812),(390,844),(414,896),(844,390),(1366,900)]:
  p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(130)
  check_page(p)
  p.emulate_media(reduced_motion='reduce')
  p.locator('button.model').click()
  assert p.locator('.sheet').evaluate('e=>e.getBoundingClientRect().width<=innerWidth+1')
  dialogclose(p)
  p.locator('textarea').first.fill('Tôi đang gõ tiếng Việt.\nNội dung chưa gửi.')
  if w==390:
   p.set_viewport_size({'width':390,'height':400});p.wait_for_timeout(150);check_page(p)
   p.set_viewport_size({'width':390,'height':844});p.wait_for_timeout(100)
  p.locator('textarea').first.fill('')
  p.screenshot(path=out/(engine+'-'+str(w)+'.png'))
  report('U06',str(w)+'x'+str(h)+' input >=16 and send >=44, dialog usable')
 p.set_viewport_size({'width':390,'height':844})
 p.locator('.composer textarea').fill('đang soạn')
 p.locator('.composer textarea').dispatch_event('compositionstart')
 p.locator('button.send').click()
 assert len(req)==0
 p.locator('.composer textarea').dispatch_event('compositionend')
 p.locator('button.mobile').click()
 p.locator('button.user').click()
 p.locator('.segment button').filter(has_text='Tối').click()
 p.locator('.preferences').fill('Trả lời bằng tiếng Việt.')
 button(p,'Lưu ghi nhớ').click();p.locator('.feedback').get_by_text('Đã lưu theo yêu cầu.').wait_for()
 button(p,'Quên ghi nhớ').click();p.locator('.feedback').get_by_text('Đã quên.').wait_for()
 dialogclose(p)
 p.evaluate("document.documentElement.style.fontSize='19px'")
 check_page(p)
 p.screenshot(path=out/(engine+'-dark.png'))
 p.evaluate("document.documentElement.style.fontSize=''")
 send(p,'rich');finished(p)
 p.locator('.katex').first.wait_for()
 assert p.locator('.markdown .tablebox').count()==1 and p.locator('.codebox').count()==1
 assert p.locator('.markdown script,.markdown a[href^="javascript:"]').count()==0
 assert p.locator('.conversation').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
 check_page(p)
 report('U07','table, open code fence, KaTeX, raw HTML and unsafe link')
 send(p,'long')
 p.wait_for_function("()=>document.querySelector('.conversation').scrollHeight>1600")
 p.locator('.conversation').evaluate('e=>e.scrollTop=0')
 p.locator('button.toEnd').wait_for()
 p.wait_for_timeout(250)
 assert p.locator('.conversation').evaluate('e=>e.scrollTop')<50
 p.locator('.toEnd').click();finished(p)
 report('U06','dark, 19px, IME, resize and user scroll preserved')
 p.context.close()
def history(b,link):
 p,records=view(b,link)
 luna(p)
 send(p,'17 × 24 bằng bao nhiêu?');finished(p)
 assert p.locator('.markdown').last.inner_text()=='408'
 send(p,'chia kết quả đó cho 6');finished(p)
 assert p.locator('.markdown').last.inner_text()=='68'
 button(p,'Sửa tin').first.click()
 p.locator('.composer textarea').fill('Sửa câu đầu')
 button(p,'Gửi tin nhắn').click();finished(p)
 assert p.locator('.outgoing').count()==1 and result(p)['metrics']['attempts'][0]['status']==200
 button(p,'Tạo lại').click();finished(p)
 assert p.locator('.outgoing').count()==1
 button(p,'Lưu câu trả lời').click()
 button(p,'Mở thanh bên').click()
 p.locator('nav button').filter(has_text='Đã lưu').click();assert p.locator('.results button').count()==1
 dialogclose(p)
 button(p,'Mở thanh bên').click()
 assert p.locator('aside .chatrow').count()==2
 p.locator('aside .chatrow').first.locator('button').last.click()
 button(p,'Đổi tên').click()
 p.get_by_label('Tên mới').fill('Nhánh đã sửa')
 button(p,'Lưu tên').click()
 button(p,'Mở thanh bên').click()
 p.locator('nav button').filter(has_text='Tìm kiếm').click()
 p.get_by_label('Tìm tin nhắn').fill('Nhánh đã sửa')
 p.locator('dialog .chatrow button').last.click()
 button(p,'Xóa cuộc trò chuyện').click();button(p,'Xác nhận xóa').click()
 button(p,'Mở thanh bên').click()
 assert p.locator('aside .chatrow').count()==1
 p.locator('aside .chatrow button').first.click()
 assert p.locator('.markdown').last.inner_text()=='68'
 report('U04','edit branch, regenerate once, bookmark, rename, find and delete; original 2 turns retained')
 new(p)
 send(p,'chia kết quả đó cho 6');finished(p)
 assert p.locator('.markdown').last.inner_text()=='Thiếu ngữ cảnh'
 report('U01','408 -> 68; new thread excludes 408')
 new(p)
 p.locator('input[type=file]').set_input_files({'name':'sample.js','mimeType':'text/plain','buffer':b'function add(a,b){return a-b}'})
 p.locator('.composer .file').wait_for()
 send(p,'b sửa đoạn này giúp mình, giữ API cũ nha');finished(p)
 assert 'chưa chạy' in p.locator('.markdown').last.inner_text()
 report('U02','mock response reports code unexecuted; text file reaches adapter')
 p.evaluate("""()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s},configurable:true})""")
 send(p,'Viết hàm JS loại số trùng, giữ thứ tự, có test cho mảng rỗng');finished(p)
 p.locator('.codebox .copy').last.click()
 code=p.evaluate('window.copied')
 assert code=='function unique(xs) {\n  return [...new Set(xs)]\n}\nconsole.assert(unique([]).length === 0)'
 # Only the known, fixed fixture can reach Node, never arbitrary model output.
 subprocess.run(['node','--input-type=module','-e',code+'\nimport assert from "node:assert/strict";assert.deepEqual(unique([]),[]);assert.deepEqual(unique([3,1,3,2]),[3,1,2])'],check=True)
 report('U03','copied JS byte-for-byte; empty and ordered fixture executed in Node')
 assert not p.evaluate("""()=>JSON.stringify(localStorage).includes('unit-sentinel')||JSON.stringify(localStorage).includes('function unique')""")
 report('U09','no sentinel or plaintext owner answer in localStorage')
 p.context.close()
def files(b,link):
 p,events=view(b,link)
 def file(name,data):
  p.locator('input[type=file]').set_input_files({'name':name,'mimeType':'text/plain','buffer':data})
  p.wait_for_timeout(180)
 for name,data in [('a.md',b'hello'),('b.txt',b'x'*32000)]:
  file(name,data);p.locator('.composer .file').wait_for()
  assert str(len(data)) in p.locator('.composer .file span').inner_text()
  button(p,'Gỡ tệp').click()
 for i,(name,data) in enumerate([('a.txt',b'x'*32001),('b.txt',b''),('c.txt',b'\xc3\x28'),('d.txt',b'a\0b'),('e.txt',b'FOSTA_API_KEY=not_a_real_api_key'),('g.pdf',b'abc')]):
  file(name,data)
  assert p.locator('.composer .file').count()==0 and not events and p.locator('.notice').is_visible(),i
 report('U05','5 and 32000 bytes accepted; 32001, empty, invalid UTF-8, NUL, key and bad type rejected')
 p.context.close()
def public(b,link):
 for url,mode in [('/?council=1','council'),('/?free=1','fast'),('/?team=1','council')]:
  p,events=view(b,link,route=url)
  assert ('Phản biện' if mode=='council' else 'Nhanh') in p.locator('.preset').inner_text()
  assert not p.locator('input[type=file]').count()
  p.evaluate("()=>Object.defineProperty(navigator,'share',{value:async o=>window.shared=o.url,configurable:true})")
  button(p,'Chia sẻ XOAN AI').click()
  assert p.evaluate('window.shared')==link+('/?council=1' if mode=='council' else '/?free=1')
  if url!='/?team=1':
   send(p,'hi');finished(p)
   assert events[0]['provider']=='kilo' and events[0]['style']==mode
   assert events[0]['model']=='kilo-auto/free'
  p.context.close()
 report('U10 C01','public paths, share URL, fast and council payloads')
def private(b,link):
 p,events=view(b,link)
 p.locator('button.preset').click()
 p.locator('dialog button.entry').filter(has_text='Hội đồng riêng').click()
 p.locator('.privatePanel').wait_for()
 for i,r in enumerate(p.locator('fieldset').all()):
  r.locator('select').first.select_option('sakarouter' if i in [1,2] else 'fosta')
  if i not in [1,2]:r.locator('select').nth(1).select_option('gpt-6-luna')
 assert p.locator('.privatePanel .primary').is_disabled()
 p.locator('input[type="checkbox"]').check()
 p.locator('.privatePanel .primary').click()
 p.locator('.summaryPlan').wait_for()
 send(p,'17 × 24 bằng bao nhiêu?');finished(p)
 assert p.locator('.markdown').last.inner_text()=='408'
 assert '2 mô hình' in p.locator('button.meetingHead').inner_text()
 assert '2 model đã xác nhận' in p.locator('.measurement').inner_text()
 assert len(result(p)['metrics']['attempts'])==7
 p.locator('button.meetingHead').click()
 p.screenshot(path=out/(engine+'-meeting.png'))
 assert p.locator('.meetingInside .member').count()==5
 p.locator('button.meetingHead').click()
 p.evaluate("()=>Object.defineProperty(navigator,'share',{value:async o=>window.shared=o.url,configurable:true})")
 button(p,'Chia sẻ XOAN AI').click()
 assert p.evaluate('window.shared')==link+'/?council=1'
 report('C10 U10','5 roles assigned through UI, 7 calls, 2 models, share stripped')
 p.context.close()
def control(b,link):
 p,events=view(b,link)
 luna(p)
 send(p,'switch');finished(p)
 assert len(result(p)['metrics']['attempts'])==2
 send(p,'hi');finished(p)
 assert events[-1]['preferChat'] and result(p)['protocol']=='chat'
 report('F06','auto caches successful chat for the next turn')
 p.locator('.signature .online').click()
 button(p,'Thử mô hình').click()
 p.locator('.feedback').filter(has_text='Hoàn tất sau').wait_for()
 assert 'Chữ đầu tại máy chủ' in p.locator('.feedback').inner_text()
 report('F14',p.locator('.feedback').inner_text())
 dialogclose(p)
 new(p)
 p.locator('.composer textarea').fill('stop')
 p.locator('button.send').evaluate("e=>{e.click();e.click()}")
 p.locator('.markdown').last.get_by_text('Chào',exact=True).wait_for()
 assert len([x for x in events if x['action']=='start'])==3
 p.evaluate("""()=>{ for(const type of ['online','pageshow'])window.dispatchEvent(new Event(type));document.dispatchEvent(new Event('visibilitychange'))}""")
 p.wait_for_timeout(150);assert len(events)==3
 button(p,'Dừng trả lời').click()
 p.locator('.error').filter(has_text='Đã dừng').wait_for()
 p.wait_for_timeout(1450)
 assert p.locator('article .markdown').inner_text()=='Chào'
 report('J01 J05 J06','double tap, simultaneous events and partial stop')
 new(p)
 send(p,'resume');p.locator('.markdown').get_by_text('Chào',exact=True).wait_for()
 new(p)
 send(p,'17 × 24 bằng bao nhiêu?');finished(p)
 assert p.locator('.markdown').inner_text()=='408'
 button(p,'Mở thanh bên').click()
 p.locator('aside .chatrow').filter(has_text='resume').first.locator('button').first.click()
 p.locator('article .markdown').last.get_by_text('Chào bạn!',exact=True).wait_for()
 finished(p)
 assert events[-1]['action']=='watch'
 report('J07','switch A to B and back without cross-contamination')
 p.context.close()
def guest(b,link):
 p,events=view(b,link)
 p.locator('dialog .scopeBtn').wait_for()
 assert 'Fosta' in p.locator('dialog .scopeBtn').inner_text()
 assert not events and p.locator('dialog input[type=password]').count()==1
 assert p.locator('aside').get_by_text('Hội đồng riêng').count()==0
 report('F01','guest sees Fosta connection, no chat')
 p.context.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  for engine in os.getenv('ENGINES','chromium webkit').split():
   b=start(pw,engine)
   for i,fn in enumerate([layouts,files,history,control,public,private,guest]):
    if sys.argv[1:] and fn.__name__ not in sys.argv[1:]:continue
    try:
     with server(port=4300+i,**({'QA_GUEST':'1'} if fn==guest else {})) as link:fn(b,link)
    except Exception as err:
     import traceback
     errors.append((engine,fn.__name__));traceback.print_exc()
     for ctx in b.contexts:
      for p in ctx.pages:p.screenshot(path=out/(engine+'-error-'+fn.__name__+'.png'))
      ctx.close()
   b.close()
 if errors:sys.exit(str(errors))
