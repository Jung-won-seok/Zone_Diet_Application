const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { readPublicAsset } = require('./support/public-assets');

function fixture() {
  let shift = null, focused = false;
  const win = new EventTarget();
  win.scrollBy = ({top}) => { shift = top; };
  const link = {getAttribute:()=>'#wod/2026-11-10', getBoundingClientRect:()=>({top:125}),
    focus({preventScroll}) { assert.equal(preventScroll,true); focused=true; }};
  const history = {state:{unrelated:1},replaceState(value){this.state=value;}};
  const ui = vm.createContext({window:win,history,crypto:webcrypto,AbortController,URLSearchParams,
    session:{id:'member'},csrfToken:'session1',location:{hash:'#wod'},escapeHTML:String});
  vm.runInContext(readPublicAsset('wod.js'),ui);
  return {ui,win,history,link,shift:()=>shift,focused:()=>focused};
}

test('WOD history markers keep no workout data in history.state and only restore recent visits in the same session', () => {
  const {ui,history,link} = fixture();
  ui.rememberWodHistory(link,3);
  assert.deepEqual(Object.keys(history.state).sort(),['unrelated','wodHistoryVisit']);
  const back=ui.returningWodHistory();
  assert.equal(back.visit.pages,3);back.cancel();
  ui.session={id:'other'};assert.equal(ui.returningWodHistory(),null);
  ui.session={id:'member'};ui.csrfToken='session2';assert.equal(ui.returningWodHistory(),null);
  ui.csrfToken='session1';ui.location.hash='#guide';assert.equal(ui.returningWodHistory(),null);
  ui.location.hash='#wod';
  const firstMarker = history.state;
  for(let i=0;i<12;i++) ui.rememberWodHistory(link,1);
  history.state=firstMarker;
  assert.equal(ui.returningWodHistory(),null);
});

test('Back refetches the former page depth and restores its row in one batch without stealing new focus', async () => {
  for(const interrupted of [false,true]) {
    const f=fixture(), {ui,win,link}=f;
    ui.rememberWodHistory(link,2);
    const returning=ui.returningWodHistory(), calls=[], batches=[];
    const list={children:[{}],querySelectorAll:()=>[link],insertAdjacentHTML:(_pos,html)=>batches.push(html)};
    const more={}, status={};
    const panel={open:false,isConnected:true,querySelector:sel=>sel==='ul'?list:sel==='button'?more:status};
    ui.api=async url=>{
      calls.push(url);
      return {items:[{date:'2026-11-10',title:'fresh '+calls.length,time:'5:00'}],
        nextBefore:calls.length===1?'2026-11-15':'2026-11-05'};
    };
    link.getBoundingClientRect=()=>({top:975});
    ui.bindWodHistory(panel,'',returning);
    if(interrupted)win.dispatchEvent(new Event('wheel'));
    await new Promise(setImmediate);
    assert.equal(panel.open,true);
    assert.deepEqual(calls,interrupted ? ['/api/wod/history'] : ['/api/wod/history','/api/wod/history?before=2026-11-15']);
    assert.equal(batches.length,1);assert.match(batches[0],/fresh 1/);
    if (!interrupted) assert.match(batches[0],/fresh 2/);
    assert.equal(more.hidden,false);
    assert.equal(f.shift(),interrupted?null:850);
    assert.equal(f.focused(),!interrupted);
    if(interrupted){await more.onclick();assert.equal(calls[1],'/api/wod/history?before=2026-11-15');}
  }
});


test('restoration stops at a removed history date and keeps older records available on demand', async () => {
  const f=fixture(), {ui,link}=f;
  ui.rememberWodHistory(link,6);
  const calls=[], more={};
  const list={children:[{}],insertAdjacentHTML(){},querySelectorAll:()=>[]};
  const panel={open:false,isConnected:true,querySelector:key=>key==='ul'?list:key==='button'?more:{}};
  ui.api=async url=>{calls.push(url);return {items:[{date:'2026-11-09',title:'latest'}],nextBefore:'2026-11-09'};};
  ui.bindWodHistory(panel,'',ui.returningWodHistory());
  await new Promise(setImmediate);
  assert.equal(calls.length,1);assert.equal(f.focused(),false);assert.equal(more.hidden,false);
  await more.onclick();assert.equal(calls[1],'/api/wod/history?before=2026-11-09');
});
