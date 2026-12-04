const test = require('node:test');
const assert = require('node:assert/strict');
const { readPublicAsset } = require('./support/public-assets');
const vm = require('node:vm');

const source = readPublicAsset('app.js');
const decode = value => String(value || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attributes = html => Object.fromEntries([...html.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)]));
const shell = readPublicAsset('index.html');
const boxReturnAttributes = [...shell.matchAll(/<a\s+([^>]*)>/g)]
  .map(match => attributes(match[1])).find(link => link.class?.split(/\s+/).includes('box-return'));
class Element {
  constructor(attrs = {}) {
    this.attrs = attrs; this.value = attrs.value || ''; this.type = attrs.type || ''; this.name = attrs.name || ''; this.dataset = {page:attrs['data-page']}; this.listeners = {}; this.style = {}; this.disabled = false;
    const classes = new Set();
    this.classList = {add:(...items)=>items.forEach(item=>classes.add(item)),remove:(...items)=>items.forEach(item=>classes.delete(item)),contains:item=>classes.has(item),toggle:(item,force)=>{const on=force??!classes.has(item);on?classes.add(item):classes.delete(item);return on;}};
  }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  querySelector() { return this.button; }
  insertAdjacentHTML() {}
  checkValidity() { return true; }
}
class FormValues {
  constructor(form) { this.rows=form.controls.filter(e=>e.name && (e.type!=='checkbox'||e.checked)).map(e=>[e.name,e.value]); }
  get(name) { return this.rows.find(([key])=>key===name)?.[1] ?? null; }
  [Symbol.iterator]() { return this.rows[Symbol.iterator](); }
}
function deferred() { let resolve; const promise=new Promise(done=>{resolve=done;});return {promise,resolve}; }
function fixture(hash = '#record/2026-11-10', {isAdmin = false, zondaParticipant = true, pendingApproval = false, mobile = false} = {}) {
  const listeners={}, nodes=new Map(), links=[], localLinks=[], prompts=[], messages=[], calls=[];
  const flags={meal:false,naver:false,admin:false,boxMember:false,wod:false,answer:false};
  const location={hash,pathname:'/',search:''};
  const user = {id: isAdmin ? 'admin' : 'u01', username: pendingApproval ? '' : isAdmin ? 'admin' : 'member01', name: '김민준', isAdmin, pendingApproval};
  const personal = {settings:{name:'김민준',startWeight:'',goalWeight:''},records:{}};
  const account = {user,zondaParticipant,personal,personalRevision:0,program:{name:'존다'},photoMealCounts:{}};
  let form=null, initial=true, response=async()=>account;
  const body=new Element(), app=new Element(), nav=new Element(), profile=new Element(), settings=new Element({'data-page':'settings'});
  nodes.set('#app',app);nodes.set('.sidebar',new Element());nodes.set('.sidebar nav',nav);nodes.set('.settings-link',settings);nodes.set('.profile',profile);nodes.set('.program-label',new Element());nodes.set('#login-root',new Element());nodes.set('#page-label',new Element());nodes.set('#toast',new Element());
  nodes.set('.topbar > span:first-child',{firstChild:{textContent:''}});
  const boxReturn = new Element({...boxReturnAttributes});
  nodes.set('.box-return', boxReturn);
  const subnav = new Element();
  nodes.set('.zonda-subnav', subnav);
  for (const [menu, anchors] of [[nav, links], [subnav, localLinks]]) {
    Object.defineProperty(menu, 'innerHTML', {set(html) {
      anchors.length = 0;
      for (const [,attrs] of html.matchAll(/<(?:a|button)\s+([^>]*)>/g)) anchors.push(new Element(attributes(attrs)));
      if (menu === nav) nodes.set('.zonda-toggle', anchors.find(link => link.getAttribute('class') === 'zonda-toggle'));
    }});
  }
  Object.defineProperty(app,'innerHTML',{set(html){
    app.markup = html;
    for (const id of ['logout-button', 'profile-membership']) {
      const key = '#' + id;
      if (nodes.has(key)) nodes.get(key).isConnected = false;
      nodes.delete(key);
      if (html.includes('id="' + id + '"')) {
        const element = new Element();
        element.isConnected = true;
        nodes.set(key, element);
      }
    }
    for(const key of [...nodes.keys()])if(key.startsWith('#form-')||['#record-form','#settings-form','#record-date'].includes(key))nodes.delete(key);
    form=null;
    const match=html.match(/<form\s+([^>]*)>([\s\S]*?)<\/form>/);
    if(!match)return;
    form=new Element(attributes(match[1]));form.controls=[];form.button=new Element();
    for(const entry of match[2].matchAll(/<input\b([^>]*)>|<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)) {
      const attrs=entry[1]??entry[2],field=new Element(attributes(attrs));field.checked=/\bchecked\b/.test(attrs);
      if(field.type==='checkbox'&&!field.value)field.value='on';
      if(entry[2]!==undefined)field.value=decode(entry[3]);
      form.controls.push(field);nodes.set('#form-'+field.name,field);
      if(field.attrs.id==='record-date')nodes.set('#record-date',field);
    }
    nodes.set('#'+form.attrs.id,form);
  }});
  const navState={cancelled:0,synced:[]};
  const ctx=vm.createContext({
    Date,JSON,FormData:FormValues,location,
    history:{state:null,replaceState(state,_title,url){this.state=state;location.hash=url.includes('#')?url.slice(url.indexOf('#')):'';}},
    document:{body,querySelector:selector=>selector==='#record-form, #settings-form'?form:nodes.get(selector)||null,querySelectorAll:selector=>selector==='[data-page]'?[...links,...localLinks,settings]:[]},
    window:{addEventListener:(name,fn)=>{listeners[name]=fn;},scrollTo(){navState.scrolls=(navState.scrolls||0)+1;},matchMedia:()=>({matches:mobile})},
    MobileNavigation:{create(options){navState.options=options;return{cancel(){navState.cancelled++;},sync(){navState.synced.push(links.find(e=>e.classList.contains('active'))?.dataset.page||'settings');}};}},
    fetch:async(url,options)=>{if(initial){initial=false;return new Promise(()=>{});}calls.push({url,options});const result=await response(url,options);return {ok:true,json:async()=>result};},
    setTimeout:()=>0,clearTimeout(){},confirm:message=>{prompts.push(message);return flags.answer;},
    cleanupMeals(){flags.meal=false;},cleanupNaverUI(){flags.naver=false;},cleanupReservations(){ctx.reservationPage=null;},cleanupBoxMembers(){flags.boxMember=false;},
    mealsHasUnsaved:()=>flags.meal,naverIsDirty:()=>flags.naver,adminIsDirty:()=>flags.admin,
    boxMembersIsDirty:()=>flags.boxMember, reservationsView:()=>'<div>수업 예약</div>', boxMembersView:()=>'<div>박스 회원 관리</div>',
    showAccountRecovery(){return false;}, mountWodPreview(){},
    wodView:()=>'<div>오늘의 와드</div>', wodIsDirty:()=>flags.wod || flags.wodSaving, wodIsSaving:()=>flags.wodSaving,
    guideView:()=>'<div>크로스핏 가이드</div>', mountGuide(){navState.guideMounted=true;}, cleanupGuide(){},
    mountWod(date){navState.wodDate=date;navState.wodMounts=(navState.wodMounts||0)+1;},
    restoreWodDate(){navState.restoredWodDate=navState.wodDate;}, cleanupWod(){flags.wod=false;},
    cleanupBookingNotifications(){}, mountBookingNotifications(){navState.inboxMounts=(navState.inboxMounts||0)+1;}, disableBookingPushOnLogout(){},
    bookingMembershipCard:pass=>'회원권 ' + pass.kind, bookingKoreaDate:{format:()=>'2026-11-27'},
    reservationPage:null, mountBoxMembers(){}, mountReservations(date, calendarMode='week'){
      navState.bookingDate=date;
      ctx.reservationPage={user:user.id,token:'',calendarMode};
    },
    confirmMealDiscard:()=>flags.mealPrompt?flags.mealPrompt.promise:Promise.resolve(flags.answer),
    resetAdminDraft(){flags.admin=false;},mealLoadingView:()=>'<div>식단</div>',
    adminView:()=>'',accountsView:()=>'',naverAdminView:()=>'',naverOnboardingView:()=>'',naverMemberView:()=>'',
    bindAdmin(){},mountMeals(page, date){navState.mealMount={page,date};},mountNaverAdmin(){},mountNaverOnboarding(){},mountNaverMember(){},
    mealPage:{date:'2026-11-10'}
  });
  vm.runInContext(source,ctx);
  ctx.messages=messages;ctx.testAccount=account;
  vm.runInContext("toast=message=>messages.push(message); authReady=true; bootstrap=testAccount; session=bootstrap.user; state=bootstrap.personal; render();",ctx);
  return {ctx,location,flags,prompts,messages,calls,navState,nodes,body,account,boxReturn,links,localLinks,subnav,
    get pages(){return links.map(link=>link.dataset.page);},
    get markup(){return app.markup;},
    get form(){return form;},get active(){return [...links,...localLinks].find(e=>e.getAttribute('aria-current')==='page')?.dataset.page;},
    setResponse(fn){response=fn;},eval:code=>vm.runInContext(code,ctx),
    field:name=>form.controls.find(e=>e.name===name),
    async navigate(next){location.hash=next;await listeners.hashchange();},
    async submit(){await form.listeners.submit({preventDefault(){},currentTarget:form});},
    unload(){const event={preventDefault(){this.prevented=true;}};listeners.beforeunload(event);return event;}
  };
}

test('Today opens the meal editor and the team feeds keep the selected day', async () => {
  const f = fixture('#zonda', {mobile:true});
  assert.deepEqual(f.navState.mealMount, {page:'today', date:'2026-11-27'});
  for (const page of ['today','team','board']) {
    await f.navigate('#' + page + '/2026-11-23');
    assert.deepEqual(f.navState.mealMount, {page, date:'2026-11-23'});
  }
});

test('paging through reservation dates keeps the shell, scroll and notification inbox mounted', async () => {
  const f = fixture('#reservations', {mobile:true});
  const scrolls = f.navState.scrolls, inboxMounts = f.navState.inboxMounts;
  f.ctx.reservationPage.calendarMode = 'month';
  for (const date of ['2026-12-05','2026-12-12','2026-12-05']) {
    await f.navigate('#reservations/' + date);
    assert.equal(f.navState.bookingDate, date);
    assert.equal(f.ctx.reservationPage.calendarMode, 'month');
    assert.equal(f.boxReturn.getAttribute('href'), '#reservations/' + date);
    assert.equal(f.navState.scrolls, scrolls);
    assert.equal(f.navState.inboxMounts, inboxMounts);
  }
  await f.navigate('#guide');
  assert.equal(f.active, 'guide');
  assert.equal(f.ctx.reservationPage, null);
});

test('returning to the guide after discarding WOD edits preserves the destination history entry', async () => {
  const f = fixture('#wod/2026-11-10');
  const destinationState = { guide: { query: 'Fran' } };
  f.ctx.history.state = destinationState;
  f.flags.wod = true;
  f.flags.answer = true;
  await f.navigate('#guide');
  assert.equal(f.location.hash, '#guide');
  assert.equal(f.ctx.history.state, destinationState);
  assert.equal(f.navState.guideMounted, true);
});

test('declining dirty personal navigation restores URL, active menu and edited form',async()=>{
  const f=fixture();f.field('weight').value='71.5';const form=f.form;
  await f.navigate('#team');
  assert.equal(f.location.hash,'#record/2026-11-10');assert.equal(f.active,'record');assert.equal(f.form,form);assert.equal(f.field('weight').value,'71.5');
  assert.equal(f.prompts.length,1);assert.equal(f.navState.synced.at(-1),'zonda');assert.equal(f.eval('navigationPending'),false);
  assert.equal(f.unload().prevented,true);
});
test('date-only selection navigates freely; declining a dirty date change restores the original date',async()=>{
  const f=fixture();f.field('date').value='2026-11-09';await f.navigate('#record/2026-11-09');
  assert.equal(f.prompts.length,0);assert.equal(f.field('date').value,'2026-11-09');
  f.field('breakfast').value='아침 기록';f.field('date').value='2026-11-08';await f.navigate('#record/2026-11-08');
  assert.equal(f.location.hash,'#record/2026-11-09');assert.equal(f.field('date').value,'2026-11-09');assert.equal(f.field('breakfast').value,'아침 기록');
});
test('an asynchronous meal discard confirmation rejects overlapping navigation and keeps the original destination',async()=>{
  for(const accepted of [false,true]) {
    const f=fixture('#team');f.flags.meal=true;f.flags.mealPrompt=deferred();
    const pending=f.navigate('#board');assert.equal(f.eval('navigationPending'),true);assert.equal(f.location.hash,'#team');
    await f.navigate('#settings');assert.equal(f.location.hash,'#team');assert.equal(f.active,'team');
    f.flags.mealPrompt.resolve(accepted);await pending;
    assert.equal(f.location.hash,accepted?'#board':'#team');assert.equal(f.active,accepted?'board':'team');assert.equal(f.eval('navigationPending'),false);
  }
});
test('saving personal records blocks navigation; edits during the save remain unsaved afterwards',async()=>{
  const f=fixture(), save=deferred();f.field('weight').value='71.5';f.setResponse(()=>save.promise);
  const pending=f.submit();assert.equal(f.eval('personalSaving'),true);assert.equal(f.form.button.disabled,true);
  await f.navigate('#team');assert.equal(f.location.hash,'#record/2026-11-10');assert.equal(f.active,'record');assert.equal(f.prompts.length,0);assert.match(f.messages.at(-1),/저장하고/);
  const sent=JSON.parse(f.calls[0].options.body);assert.equal(sent.records['2026-11-10'].weight,'71.5');
  f.field('weight').value='72';save.resolve({personal:sent,personalRevision:1});await pending;
  assert.equal(f.eval('personalSaving'),false);assert.equal(f.eval('personalIsDirty()'),true);assert.equal(f.field('weight').value,'72');
  await f.navigate('#team');assert.equal(f.location.hash,'#record/2026-11-10');assert.equal(f.prompts.length,1);
});
test('successful unchanged settings save clears dirty state and failed save preserves the draft',async()=>{
  const f=fixture('#settings');f.field('name').value='민준';
  f.setResponse(async(_url,options)=>({personal:JSON.parse(options.body),personalRevision:1}));await f.submit();
  assert.equal(f.eval('personalIsDirty()'),false);assert.equal(f.form.button.disabled,false);assert.equal(f.unload().prevented,undefined);
  f.field('goalWeight').value='65';f.setResponse(async()=>{throw new Error('network failed');});await f.submit();
  assert.equal(f.eval('personalSaving'),false);assert.equal(f.form.button.disabled,false);assert.equal(f.eval('personalIsDirty()'),true);
  await f.navigate('#today');assert.equal(f.location.hash,'#settings');assert.equal(f.field('goalWeight').value,'65');
});
test('accepted personal discard switches page once and clears old-form dirty state',async()=>{
  const f=fixture();f.field('workoutNote').value='미저장 운동';f.flags.answer=true;await f.navigate('#team');
  assert.equal(f.location.hash,'#team');assert.equal(f.active,'team');assert.equal(f.form,null);assert.equal(f.eval('personalIsDirty()'),false);assert.equal(f.prompts.length,1);
  await f.navigate('#team');assert.equal(f.prompts.length,1);assert.equal(f.eval('navigationPending'),false);
});

test('the header opens the signed-in member profile with the correct settings and return destination', async () => {
  for (const zondaParticipant of [true, false]) {
    const f = fixture('#reservations/2027-01-04', {zondaParticipant});
    f.account.user.name = '회원<이름>';
    f.setResponse(async () => ({kind:'visits'}));
    const header = f.nodes.get('.profile');
    assert.match(header.innerHTML, /href="#profile"/);
    await f.navigate('#profile');
    assert.match(header.innerHTML, /aria-current="page"/);
    assert.match(f.markup, /회원&lt;이름&gt;/);
    assert.match(f.markup, /<dd>member01<\/dd>/);
    assert.match(f.markup, /id="booking-notifications"/);
    assert.equal(f.markup.includes('href="#settings"'), zondaParticipant);
    assert.ok(f.nodes.get('#logout-button').listeners.click);
    assert.equal(f.body.classList.contains('in-zonda'), false);
    assert.equal(f.boxReturn.getAttribute('href'), '#reservations/2027-01-04');
    assert.deepEqual(f.calls.map(call=>call.url), ['/api/membership']);
    await new Promise(setImmediate);
    assert.equal(f.nodes.get('#profile-membership').innerHTML, '회원권 visits');
  }
});

test('administrator profile links to team management', () => {
  const f = fixture('#profile', {isAdmin:true, zondaParticipant:false});
  assert.match(f.markup, /<dd>관리자<\/dd>/);
  assert.match(f.markup, /href="#admin"/);
  assert.doesNotMatch(f.markup, /네이버|카페|id="profile-membership"/);
  assert.equal(f.calls.length, 0);
});

test('opening the profile respects unsaved edits', async () => {
  const f = fixture('#settings');
  f.field('name').value = '새 이름';
  await f.navigate('#profile');
  assert.equal(f.location.hash, '#settings');
  assert.equal(f.field('name').value, '새 이름');
  assert.equal(f.prompts.length, 1);
});

test('booking is the default for box members and Zonda keeps previous participant bookmarks', async () => {
  const f = fixture('');
  assert.equal(f.active, 'reservations');
  assert.equal(f.boxReturn.hidden, true);
  assert.deepEqual(f.pages, ['reservations', 'wod', 'guide', 'zonda']);
  await f.navigate('#reservations/2027-01-04');
  assert.equal(f.navState.bookingDate, '2027-01-04');
  await f.navigate('#zonda');
  assert.equal(f.calls.at(-1).url, '/api/bootstrap');
  assert.equal(f.active, 'today');
  assert.equal(f.body.classList.contains('in-zonda'), true);
  assert.equal(f.boxReturn.hidden, true);
  await f.navigate('#record/2026-11-10');
  assert.equal(f.active, 'record');
  assert.equal(f.field('date').value, '2026-11-10');
  assert.equal(f.links[0].getAttribute('href'), '#reservations/2027-01-04');
  await f.navigate(f.links[0].getAttribute('href'));
  assert.equal(f.active, 'reservations');
  assert.equal(f.navState.bookingDate, '2027-01-04');
  assert.equal(f.boxReturn.hidden, true);
  assert.equal(f.body.classList.contains('in-zonda'), false);
});

test('box-only members can open Zonda information and gain access after enrollment', async () => {
  const f = fixture('#members', {zondaParticipant: false});
  assert.equal(f.active, 'reservations');
  assert.ok(!f.pages.includes('members'));
  await f.navigate('#guide');
  assert.equal(f.active, 'guide');
  assert.equal(f.navState.guideMounted, true);
  assert.equal(f.body.classList.contains('in-box'), true);
  f.nodes.get('.zonda-toggle').onclick();
  assert.equal(f.location.hash, '#guide');
  assert.deepEqual(f.localLinks.map(link => link.getAttribute('href')), ['#zonda']);
  await f.navigate('#zonda');
  assert.equal(f.active, 'zonda');
  assert.equal(f.subnav.hidden, false);
  assert.equal(f.localLinks.length, 1);
  assert.equal(f.boxReturn.hidden, true);
  await f.navigate(f.links.find(link => link.dataset.page === 'guide').getAttribute('href'));
  assert.equal(f.active, 'guide');
  assert.equal(f.boxReturn.hidden, true);
  assert.equal(f.body.classList.contains('in-box'), true);
  await f.navigate('#record/2026-11-10');
  assert.equal(f.active, 'reservations');
  assert.equal(f.form, null);
  f.setResponse(async () => ({...f.account, zondaParticipant: true}));
  await f.navigate('#zonda');
  assert.equal(f.active, 'today');
});

test('a recent participant bootstrap opens Zonda without a request and keeps box links stable between tabs', async () => {
  const f = fixture('#reservations');
  f.eval('applyBootstrap(testAccount)');
  const wodLink = f.links.find(link => link.dataset.page === 'wod');
  await f.navigate('#wod');
  await f.navigate('#guide');
  assert.equal(f.links.find(link => link.dataset.page === 'wod'), wodLink);
  await f.navigate('#zonda');
  assert.equal(f.active, 'today');
  assert.equal(f.calls.length, 0);
});

test('slow Zonda enrollment checks allow another tab to open and ignore a late response', async () => {
  const f = fixture('#reservations', {zondaParticipant:false});
  const pending = deferred();
  f.setResponse(() => pending.promise);
  const opening = f.navigate('#zonda');
  assert.match(f.markup, /프로그램을 불러오는 중/);
  assert.equal(f.eval('navigationPending'), false);
  await f.navigate('#guide');
  pending.resolve({...f.account, zondaParticipant:true});
  await opening;
  assert.equal(f.active, 'guide');
  assert.equal(f.eval('bootstrap.zondaParticipant'), false);
});

test('administrators manage the box and Zonda separately', async () => {
  const f = fixture('', {isAdmin: true, zondaParticipant: false});
  assert.equal(f.active, 'reservations');
  assert.deepEqual(f.pages, ['reservations', 'wod', 'guide', 'members', 'zonda']);
  await f.navigate('#members');
  assert.equal(f.active, 'members');
  assert.match(f.markup, /박스 회원 관리/);
  f.flags.boxMember = true;
  await f.navigate('#reservations');
  assert.equal(f.active, 'members');
  assert.equal(f.unload().prevented, true);
  f.flags.answer = true;
  await f.navigate('#zonda');
  assert.equal(f.active, 'admin');
  assert.equal(f.body.classList.contains('in-zonda'), true);
  assert.ok(f.localLinks.some(link => link.dataset.page === 'accounts'));
  await f.navigate('#accounts');
  assert.equal(f.boxReturn.hidden, true);
  await f.navigate(f.links.find(link => link.dataset.page === 'members').getAttribute('href'));
  assert.equal(f.active, 'members');

});

test('the Zonda disclosure keeps the current page and nests role-specific destinations on mobile and desktop', async () => {
  for (const [isAdmin, mobile] of [[false,false], [false,true], [true,false], [true,true]]) {
    const f = fixture('#reservations/2027-01-04', {isAdmin, mobile});
    const boxPages = f.pages;
    const trigger = f.nodes.get('.zonda-toggle');
    const before = f.markup;
    trigger.onclick();
    assert.equal(f.markup, before);
    assert.equal(f.location.hash, '#reservations/2027-01-04');
    assert.equal(f.calls.length, 0);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    const programPages = isAdmin ? ['admin','accounts','board'] : ['today','team','board','record','progress','settings'];
    assert.equal(f.subnav.hidden, false);
    assert.deepEqual(f.localLinks.map(link => link.dataset.page), programPages);
    for (const page of programPages) {
      await f.navigate('#' + page);
      assert.deepEqual(f.pages, boxPages);
      assert.equal(f.nodes.get('.zonda-toggle'), trigger);
      assert.equal(f.subnav.hidden, mobile);
      assert.equal(f.localLinks.find(link => link.dataset.page === page).getAttribute('aria-current'), 'page');
      assert.equal(f.links.find(link => link.dataset.page === 'zonda').getAttribute('aria-current'), 'location');
    }
    await f.navigate(f.links[0].getAttribute('href'));
    assert.equal(f.location.hash, '#reservations/2027-01-04');
    assert.equal(f.subnav.hidden, true);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  }
});

test('retired cafe bookmarks return to the app without contacting Naver', async () => {
  for (const [hash, isAdmin] of [['#connect', false], ['#naver', true]]) {
    const f = fixture(hash, {isAdmin});
    assert.equal(f.active, 'reservations');
    assert.ok(f.calls.every(call => !call.url.includes('naver')));
  }
});

test('a direct Zonda link returns to the box landing and respects unsaved program records', async () => {
  const f = fixture('#record/2026-11-10');
  assert.equal(f.boxReturn.hidden, true);
  const back = f.links.find(link => link.dataset.page === 'reservations').getAttribute('href');
  assert.equal(back, '#reservations');
  f.field('weight').value = '71.5';
  await f.navigate(back);
  assert.equal(f.active, 'record');
  assert.equal(f.field('weight').value, '71.5');
  f.flags.answer = true;
  await f.navigate(back);
  assert.equal(f.active, 'reservations');
  assert.equal(f.boxReturn.hidden, true);
});

test('members outside Zonda can open a WOD and preserve an unsaved result when declining a date change', async () => {
  const f = fixture('#wod/2026-11-10', {zondaParticipant:false});
  assert.equal(f.active, 'wod');
  assert.equal(f.navState.wodDate, '2026-11-10');
  const mounts = f.navState.wodMounts;
  f.flags.wod = true;
  assert.equal(f.unload().prevented, true);
  await f.navigate('#wod/2026-11-09');
  assert.equal(f.location.hash, '#wod/2026-11-10');
  assert.equal(f.navState.restoredWodDate, '2026-11-10');
  assert.equal(f.navState.wodMounts, mounts);
  assert.equal(f.prompts.length, 1);
  f.flags.answer = true;
  await f.navigate('#wod/2026-11-09');
  assert.equal(f.navState.wodDate, '2026-11-09');
  assert.equal(f.navState.wodMounts, mounts + 1);
});

test('a superseded category slide cannot mount a stale page or clear its replacement', async () => {
  const f = fixture('#reservations');
  const app = f.nodes.get('#app');
  const slides = [];
  async function clickTab(hash) {
    const link = f.links.find(item => item.getAttribute('href') === hash);
    f.nodes.get('.sidebar nav').onclick({button:0, target:{closest:() => link}});
    await f.navigate(hash);
  }
  app.startViewTransition = update => {
    const done = deferred();
    const slide = { update, finished: done.promise, skipTransition: done.resolve, finish: done.resolve };
    slides.push(slide);
    return slide;
  };
  await clickTab('#wod');
  await clickTab('#guide');
  assert.equal(slides.length, 2);
  slides[0].update();
  assert.equal(f.active, 'reservations');
  slides[1].update();
  assert.equal(f.active, 'guide');
  assert.equal(app.dataset.tabSlide, 'forward');
  slides[1].finish();
  await slides[1].finished;
  assert.equal(app.dataset.tabSlide, undefined);
  await clickTab('#wod');
  assert.equal(app.dataset.tabSlide, 'back');
  slides[2].update();
  slides[2].finish();
  await slides[2].finished;
  f.flags.wod = true;
  await clickTab('#guide');
  assert.equal(slides.length, 3);
  assert.equal(f.active, 'wod');
  f.flags.wod = false;
  await f.navigate('#guide');
  assert.equal(f.active, 'guide');
  assert.equal(slides.length, 3);
});


test('저장 중인 와드는 이탈 확인을 띄우지 않고 응답 전까지 날짜 이동과 로그아웃을 보류한다', async () => {
  const f = fixture('#wod/2026-11-10');
  f.flags.answer = true;
  f.flags.wodSaving = true;
  await f.navigate('#wod/2026-11-09');
  assert.equal(f.location.hash, '#wod/2026-11-10');
  assert.equal(f.navState.restoredWodDate, '2026-11-10');
  await f.ctx.logout();
  assert.equal(f.prompts.length, 0);
  assert.equal(f.calls.some(call => call.url === '/api/logout'), false);
  assert.equal(f.unload().prevented, true);
  f.flags.wodSaving = false;
  await f.navigate('#guide');
  assert.equal(f.active, 'guide');
});
