from quick import *
def check(b,link,engine):
 p,events=view(b,link)
 luna(p)
 p.evaluate("""()=>{
   const orig=window.fetch
   window.outage=true
   window.viewers=0;window.activeMax=0
   window.fetch=async(u,o)=>{
     if(u!='/api/work')return orig(u,o)
     const {action}=JSON.parse(o.body)
     if(action==='start'&&window.outage){
       const response=await orig(u,o)
       await response.body.cancel()
       throw Error('before watch')
     }
     if(action==='watch'&&window.outage){window.viewers++;throw Error('temporary loss')}
     return orig(u,o)
   }
 }""")
 send(p,'hi')
 p.get_by_role('button',name='Nối lại',exact=True).wait_for(timeout=11500)
 assert p.evaluate('window.viewers')==4
 p.wait_for_timeout(1000)
 assert p.evaluate('window.viewers')==4
 p.evaluate('window.outage=false')
 p.get_by_role('button',name='Nối lại',exact=True).click()
 p.locator('.markdown').get_by_text('Chào bạn!',exact=True).wait_for()
 finished(p)
 assert [x['action'] for x in events]==['start','watch']
 assert result(p).get('firstMs')==None
 print(engine,'J04 J10 connection lost before acceptance, 4 failed watch attempts then manual watch, no extra start',flush=True)
 p.evaluate("""()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}}""")
 send(p,'hi');finished(p)
 p.locator('.notice').filter(has_text='Chưa lưu được trên thiết bị').wait_for()
 assert p.locator('.markdown').count()==2
 print(engine,'J09 quota exceeded warning; chat still delivered')
 p.context.close()
def slow(b,link,engine):
 p,events=view(b,link)
 luna(p)
 p.locator('button.model').click()
 p.locator('button.modelRow').filter(has_text='qa/saved-model').wait_for()
 p.evaluate("""()=>{
   const orig=fetch
   window.fetch=(u,o)=>u==='/api/xoan'&&JSON.parse(o.body).action==='refresh'?Promise.resolve(new Response('{"connected":true,"models":[],"listed":false}',{headers:{'content-type':'application/json'}})):orig(u,o)
 }""")
 p.locator('.syncLink').click()
 p.locator('.feedback').wait_for()
 assert p.locator('button.modelRow').filter(has_text='qa/saved-model').count()==1
 assert p.locator('button.modelRow.chosen').filter(has_text='GPT 6 Luna').count()==1
 print(engine,'S08 failed refresh preserved list and selection')
 p.context.close()
 p,events=view(b,link)
 p.locator('.signature .online').click()
 p.locator('dialog button.scopeBtn').click()
 p.locator('.provRow[aria-label="SakaRouter"]').click()
 p.wait_for_timeout(2300)
 assert 'SakaRouter' in p.locator('button.model').inner_text()
 send(p,'hi');finished(p)
 assert events[0]['provider']=='sakarouter' and events[0]['model']=='sh/deepseek-v4.1-flash-1214-free'
 print(engine,'S08 delayed Fosta catalog ignored after switching to SakaRouter')
 p.context.close()
if __name__=='__main__':
 with server(port=4250,QA_CATALOG_MS='2000') as link,sync_playwright() as pw:
  for engine in os.getenv('ENGINES','chromium webkit').split():
   b=start(pw,engine)
   if 'slow' not in sys.argv:check(b,link,engine)
   slow(b,link,engine)
   b.close()
