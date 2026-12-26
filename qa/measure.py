"""Use the same fixture delays on base and patched trees. Log timings only."""
from quick import *
import pathlib
phase=sys.argv[1] if len(sys.argv)>1 else 'after'
rows=[]
with sync_playwright() as pw:
 for engine in ['chromium','webkit']:
  b=start(pw,engine)
  for requested in ['responses','chat']:
   with server(port=4270) as link:
    page,events=view(b,link)
    luna(page)
    page.locator('button.mobile').click()
    page.locator('button.user').click()
    page.locator('dialog .entry').filter(has_text=('Responses' if requested=='responses' else 'Chat Completions')).last.click()
    page.locator('dialog button[aria-label="Đóng"]').click()
    page.evaluate("""()=>{
     window.ux={}
     document.addEventListener('click',e=>{
       if(!e.target.closest('button.send'))return
       const base=performance.now(),clock=window.ux={C0:0}
       const watcher=new MutationObserver(()=>{
         if(document.querySelector('.outgoing')&&clock.C1===undefined)clock.C1=Math.round(performance.now()-base)
         const text=document.querySelector('article .markdown')
         if(!text?.textContent.trim())return
         watcher.disconnect()
         clock.DOM=Math.round(performance.now()-base)
         requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!document.hidden)clock.C4=Math.round(performance.now()-base)}))
         const stop=new MutationObserver(()=>{
           if(document.querySelector('.send')?.getAttribute('aria-label')==='Gửi tin nhắn'){
              clock.C5=Math.round(performance.now()-base);stop.disconnect()
           }
         })
         if(document.querySelector('.send')?.getAttribute('aria-label')==='Gửi tin nhắn')clock.C5=clock.DOM
         else stop.observe(document.body,{childList:true,subtree:true,attributes:true})
       })
       watcher.observe(document.body,{subtree:true,childList:true,characterData:true})
     },true)
    }""")
    for i in [1,2]:
     if i==2:page.get_by_role('button',name='Cuộc trò chuyện mới',exact=True).click()
     send(page,'hi');finished(page);page.wait_for_timeout(150)
     external=page.evaluate('window.ux')
     assert page.locator('article .markdown').last.inner_text()=='Chào bạn!'
     assert events[-1]['style']=='fast' and events[-1]['protocol']==requested
     report=page.evaluate("()=>window.latestTiming||{}")
     metric=report.get('metrics',{})
     metric.pop('requestId',None)
     rows.append({'phase':phase,'browser':engine,'protocol':requested,'sample':i,'external':external,'client':report.get('clock'),'server':metric,'ok':True})
     print('MEASURE',json.dumps(rows[-1]))
    page.context.close()
  b.close()
pathlib.Path(os.getenv('QA_DIR','../evidence'),phase+'-timing.json').write_text(json.dumps(rows,indent=2)+'\n')
