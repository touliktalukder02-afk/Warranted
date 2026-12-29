"""Offline UI integration tests. No connection to a live account."""
import os, sys, json, threading, base64, time
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from serve import Local,ThreadingHTTPServer
srv=ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=srv.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(srv.server_port)+'/'
uid='00000000-0000-4000-8000-000000000001'
user=dict(id=uid,email='qa@example.invalid',role='authenticated',app_metadata={},user_metadata={})
def enc(d):return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
jwt=enc(dict(alg='HS256'))+'.'+enc(dict(sub=uid,role='authenticated',exp=int(time.time())+3600,session_id=uid))+'.YWJj'
cards=[];docs=[];offline=False
png=root/'tests/synthetic-invoice.png'
pdf=root/'tests/synthetic-invoice.pdf'
def mock(route):
    r=route.request
    if r.url.startswith(url):return route.continue_()
    assert r.url.startswith('https://gvtgdaijmzufpqtlrzjx.supabase.co/')
    path=r.url.split('?')[0]
    if offline:return route.abort()
    obj={}
    if '/token' in path:obj=dict(user=user,access_token=jwt,refresh_token='test',expires_in=3600,token_type='bearer')
    elif '/user' in path:obj=user
    elif '/warranted_admins' in path:obj=[dict(user_id=uid)]
    elif '/warranted-access' in path:obj=dict(products=0,documents=0,bytes=100,code=uid)
    elif '/products' in path:obj=cards[0] if 'object+' in r.headers.get('accept','') else cards
    elif '/documents' in path:obj=docs
    elif '/warranted_save' in path:
        q=r.post_data_json
        if q['card']:cards[:]=[dict(q['card'],updated_at='2026-12-01T00:00:00Z')]
        if q['proof']:docs.insert(0,q['proof'])
        obj=cards[0]['id']
    elif '/storage/' in path:
        if r.method=='GET':return route.fulfill(body=png.read_bytes(),content_type='image/png',headers={'Access-Control-Allow-Origin':'*'})
        obj={'Key':'x','Id':uid}
    elif '/logout' not in path:raise ValueError(path)
    route.fulfill(body=json.dumps(obj),content_type='application/json',headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--no-sandbox'])
    p=b.new_page(permissions=['clipboard-read','clipboard-write'])
    p.route('**/*',mock)
    p.on('pageerror',lambda e:print('JS error',e))
    p.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None)
    p.set_default_timeout(5000)
    p.goto(url)
    click=p.click;fill=p.fill;val=p.input_value
    def ready():p.wait_for_selector('#view:not([inert])',timeout=110000)
    def save():
        p.check('#review');click('#save');ready()
        assert not p.query_selector('#save'),p.inner_text('main')[-240:]
    fill('#email',user['email']);fill('#pw','test-password')
    click('.eye button');assert p.locator('#pw').get_attribute('type')=='text'
    click('#auth button.full');ready()
    click('#account');fill('#pw','new-test-password');fill('#again','mismatch-here');click('#change .full')
    assert 'differ' in p.inner_text('#error')
    fill('#again','new-test-password');click('#change .full');ready();assert val('#pw')==''
    click('#admin');ready();assert '800 MB' in p.inner_text('#stats')
    click('#home');ready()
    print('Account and admin passed')
    p.evaluate("""async s=>navigator.clipboard.write([new ClipboardItem({'image/png':new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type:'image/png'})})])""",base64.b64encode(png.read_bytes()).decode())
    p.keyboard.press('Control+v');p.wait_for_selector('#thumbs img');ready()
    print('Clipboard OCR',val('#raw'),p.inner_text('#progress'))
    assert val('#bill_number')=='B12345' and val('#purchase_date')=='2026-05-11'
    p.set_viewport_size({'width':360,'height':760})
    assert p.evaluate('document.documentElement.scrollWidth<=360')
    p.evaluate('scrollTo(0,document.body.scrollHeight)');assert p.locator('#out').bounding_box()['y']<130
    fill('#name','Corrected TV');click('#save');assert not cards
    save();click('[data-view]');p.wait_for_selector('#media img');click('#done')
    click('#repair');p.set_input_files('#file',pdf);ready()
    print('PDF',val('#raw'),p.inner_text('#progress'))
    assert val('#repairDate')=='2026-05-11'
    fill('#repairDate','2026-07-02');save()
    assert cards[0]['name']=='Corrected TV' and len(docs)==2
    click('#edit');fill('#name','New TV');save()
    assert cards[0]['name']=='New TV'
    click('#warranty');click('#paste');ready();assert p.query_selector('#thumbs img')
    p.set_input_files('#file',[png]*3);ready();assert 'three photos' in p.inner_text('#error')
    if os.getenv('BILL'):
        click('#thumbs button:last-child');p.set_input_files('#cam',os.getenv('BILL'));ready();print('Photo',p.inner_text('#progress')); click('#boost');ready();print('Enhanced',p.inner_text('#progress'))
    p.on('dialog',lambda d:d.accept())
    click('#cancel');ready()
    offline=True;click('#home');p.wait_for_selector('#down',timeout=30000);offline=False;click('#retry');ready()
    click('#out');p.wait_for_selector('#auth')
    p.reload();p.wait_for_selector('#auth');click('#switch');p.wait_for_selector('#code')
    fill('#code',uid);fill('#email',user['email']);fill('#pw','test-password');fill('#again','test-password')
    click('#auth .full');ready();p.wait_for_selector('#add')
    assert not p.query_selector('#auth')
    click('#add');p.set_input_files('#file',[png]*3);ready()
    assert p.locator('#thumbs img').count()==3
    assert p.evaluate('pack(items,false).then(x=>x.type)')=='image/jpeg'
    click('#thumbs .thumb:first-child button:first-of-type');p.wait_for_selector('#media img');click('#done')
    click('#out');p.wait_for_selector('#auth')
    if os.getenv('RECEIPT_TEST'):
        fill('#email',user['email']);fill('#pw','test-password');click('#auth .full');ready()
        click('#add');p.set_input_files('#file',os.getenv('RECEIPT_TEST'));ready()
        print('Receipt',val('#name'),val('#bill_number'),val('#purchase_date'),val('#amount'))
        assert val('#name')=='Chilli Chicken Dry' and val('#bill_number')=='T1--432'
        assert val('#amount')=='491' and val('#purchase_date')=='2026-12-29'
        assert val('#customer_name') and p.query_selector('#seller.verify')
        assert p.evaluate('document.documentElement.scrollWidth<=360')
        p.set_viewport_size({'width':1200,'height':850})
        click('.paper');p.wait_for_selector('#media img');click('#done')
        fill('#seller','Corrected merchant');click('#scan');ready()
        assert val('#seller')=='Corrected merchant'
        click('#out');p.wait_for_selector('#auth')
        p.set_viewport_size({'width':360,'height':760})
    if os.getenv('TABLE_TEST'):
        fill('#email',user['email']);fill('#pw','test-password');click('#auth .full');ready()
        click('#add');p.set_input_files('#file',os.getenv('TABLE_TEST'));ready()
        assert val('#name')=='Lab tests (4)' and val('#amount')=='1400.00'
        assert val('#customer_name') and not val('#purchase_date') and not val('#bill_number')
        assert 'Paid ₹1000' in val('#notes') and 'Due ₹400' in val('#notes')
        click('#boost');ready();assert val('#amount')=='1400.00'
        click('#hints button:last-child');assert val('#bill_number')=='INV 100 / INV 101'
        assert p.evaluate('document.documentElement.scrollWidth<=360')
        print('Table OCR and selection passed')
    print('PASS')
    b.close()
srv.shutdown()
