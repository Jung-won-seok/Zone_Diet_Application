const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readPublicAsset } = require('./support/public-assets');
const source = readPublicAsset('meals.js');

test('떠난 팀 식단·게시판의 조회만 중단하고 늦은 응답으로 화면을 되돌리지 않는다', async () => {
  const requests = [], painted = [];
  const ui = vm.createContext({
    AbortController, document: { querySelector: () => null }, painted,
    api(url, {signal}) {
      return new Promise((resolve, reject) => requests.push({url, signal, resolve, reject}));
    },
  });
  vm.runInContext(source, ui);
  vm.runInContext('paintMeals = () => painted.push(mealPage.page)', ui);
  const first = ui.mountMeals('team', '2026-11-10');
  const second = ui.mountMeals('board', '2026-11-11');
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].signal.aborted, false);
  requests[0].resolve({}); await first;
  assert.deepEqual(painted, []);
  requests[1].resolve({}); await second;
  assert.deepEqual(painted, ['board']);
  const third = ui.mountMeals('team', '2026-11-12');
  ui.cleanupMeals();
  assert.equal(requests[2].signal.aborted, true);
  requests[2].reject(new Error('aborted')); await third;
  assert.deepEqual(painted, ['board']);
});

test('끼니 저장 응답은 하루 블록 초안을 유지하고 미편집 값만 서버에서 동기화한다', async () => {
  for (const mode of ['clean', 'dirty', 'focused']) {
    const dirty = mode === 'dirty';
    let finish;
    const badge = {}, carbs = {dataset:{block:'carbs'}, value:''}, error = {};
    const composer = {};
    const host = { querySelector: sel => sel === '.meal-composer' ? composer : null };
    const nodes = new Map([['#meal-content',host], ['#meal-caption',{value:''}], ['#upload-meal',{}],
      ['#meal-upload-error',error], ['[data-recorded-meals]',badge]]);
    const ui = vm.createContext({
      MealSummary: require('../shared/meal-summary'), session: {id:'member'}, toast() {},
      document: {
        activeElement: {closest: () => mode === 'focused' ? carbs : null},
        querySelector: sel => nodes.get(sel) || null,
        querySelectorAll: sel => sel === '#daily-block-form [data-block]' ? [carbs] : [],
      }, api: () => new Promise(resolve => { finish=resolve; }),
    });
    vm.runInContext(source, ui);
    vm.runInContext(`mealPage={selectedMeal:'breakfast',data:{team:{id:'team'},posts:[]},date:'2026-11-10',
      draftPhotos:[],foodsDraft:foodDrafts([{name:'밥'}])};resetDailyDraft(null);
      updatePhotoControls=()=>{};composerView=()=>'<form></form>';bindMealComposer=()=>{};`, ui);
    const save = ui.uploadMeal({preventDefault(){},currentTarget:{reportValidity:()=>true}});
    if (dirty) { carbs.value='3.5'; vm.runInContext("mealPage.dayDraft.carbs='3.5'",ui); }
    finish({team:{id:'team'},posts:[{memberId:'member'}],dailyBlocks:[{memberId:'member',blocks:{carbs:7}}]});
    await save;
    assert.equal(error.textContent, '');
    assert.equal(badge.textContent, '1 / 3끼 기록');
    assert.equal(carbs.value, dirty ? '3.5' : mode === 'focused' ? '' : '7');
    assert.equal(vm.runInContext('mealPage.dayDraft.carbs', ui), carbs.value);
    assert.equal(composer.outerHTML, '<form></form>');
  }
});
