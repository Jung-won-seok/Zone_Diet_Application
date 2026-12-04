const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readPublicAsset } = require('./support/public-assets');

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const settle = () => new Promise(done => setImmediate(done));

test('modal exit waits once for its transition, and does not close a detached dialog', async () => {
  const ui = vm.createContext({window:{matchMedia:()=>({matches:true})}});
  vm.runInContext(readPublicAsset('detail-dialog.js'), ui);
  for (const attached of [true, false]) {
    const end = deferred();
    let closed = 0, started = 0;
    const dialog = {
      open:true, isConnected:attached, close(){closed++;},
      hasAttribute:()=>started !== 0, setAttribute(){started++;},
      getAnimations:()=>[{transitionProperty:'opacity', finished:end.promise}],
    };
    ui.closeDetailDialog(dialog);
    ui.closeDetailDialog(dialog);
    assert.equal(started, 1);
    assert.equal(closed, 0);
    end.resolve(); await settle();
    assert.equal(closed, Number(attached));
  }
});

test('gallery advances only to a decoded photo and ignores superseded loads', async () => {
  class Node {
    constructor(){this.children=new Map();this.images=[];}
    querySelector(key){if(!this.children.has(key))this.children.set(key,new Node());return this.children.get(key);}
    setAttribute(){} hasAttribute(){return false;}
    addEventListener(){} showModal(){this.open=true;}
    insertBefore(image){this.images.push(image);}
    remove(){this.removed=true;}
    focus(){}
  }
  let dialog;
  const images=[];
  class Photo extends Node {
    constructor(){super();this.ready=deferred();images.push(this);}
    decode(){return this.ready.promise;} removeAttribute(){}
  }
  const document={querySelector:()=>null,createElement:()=>(dialog=new Node()),body:{append(el){el.isConnected=true;}}};
  const ui=vm.createContext({document,Image:Photo,setTimeout,clearTimeout,window:{matchMedia:()=>({matches:true})}});
  for(const name of ['detail-dialog','meals'])vm.runInContext(readPublicAsset(name+'.js'),ui);
  ui.showMealGallery(['first','late','third'],'식단');
  const stage=dialog.querySelector('.gallery-stage'), notice=stage.querySelector('.gallery-notice');
  const counter=dialog.querySelector('.gallery-counter'), next=dialog.querySelector('[data-gallery-next]');
  images[0].ready.resolve();await settle();
  next.onclick();next.onclick();
  assert.equal(counter.textContent,'1 / 3장');
  images[2].ready.reject(new Error('offline'));await settle();
  images[1].ready.resolve();await settle();
  assert.deepEqual(stage.images,[images[0]]);
  assert.equal(notice.hidden,false);
  notice.querySelector('button').onclick();
  images[3].ready.resolve();await settle();
  assert.equal(counter.textContent,'3 / 3장');
  assert.equal(images[0].removed,true);
  assert.equal(stage.images.at(-1).src,'third');
  assert.equal(notice.hidden,true);
});
