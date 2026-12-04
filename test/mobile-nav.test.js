const test = require('node:test');
const assert = require('node:assert/strict');
const MobileNavigation = require('../client/app/mobile-nav');

class Events {
  constructor() { this.listeners = new Map(); }
  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(listener);
  }
  removeEventListener(name, listener) { this.listeners.get(name)?.delete(listener); }
  emit(name, values = {}) {
    const event = {
      pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0,
      clientX: 200, clientY: 300, cancelable: true, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() { this.stopped = true; },
      ...values
    };
    for (const listener of this.listeners.get(name) || []) listener(event);
    return event;
  }
}

class Element extends Events {
  constructor(tagName, rect = {}) {
    super();
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.attributes = new Map();
    this.children = [];
    const classes = new Set();
    this.classList = { add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)), contains: name => classes.has(name) };
    const styles = new Map();
    this.style = { setProperty: (name, value) => styles.set(name, value), removeProperty: name => styles.delete(name), getPropertyValue: name => styles.get(name) || '' };
    this.rect = { left: 0, top: 0, width: 0, height: 0, ...rect };
    this.clientWidth = this.scrollWidth = this.rect.width;
    this.clientHeight = this.scrollHeight = this.rect.height;
    this.clientLeft = 0;
    this.computedStyle = { overflowX: 'visible', overflowY: 'visible' };
  }
  append(child) { child.parentElement = this; child.ownerDocument = this.ownerDocument; this.children.push(child); return child; }
  contains(target) { return target === this || this.children.some(child => child.contains(target)); }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height }; }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  querySelectorAll(selector) {
    const matches = element => selector === '.drag-preview' ? element.classList.contains('drag-preview') : ['A','BUTTON'].includes(element.tagName) && element.attributes.has('data-page');
    return this.children.flatMap(child => [...(matches(child) ? [child] : []), ...child.querySelectorAll(selector)]);
  }

}

function fixture(options = {}) {
  const win = new Events(), doc = new Events(), media = new Events();
  media.matches = options.mobile !== false;
  doc.defaultView = win;
  doc.documentElement = { clientWidth: 400 };
  win.innerWidth = 400;
  win.getComputedStyle = element => element.computedStyle;
  win.getSelection = () => ({ isCollapsed: true });
  win.matchMedia = () => media;
  const root = new Element('aside', { left: 10, top: 740, width: 380, height: 70 });
  root.ownerDocument = doc;
  root.clientLeft = 1;
  const content = new Element('div', { left: 0, top: 0, width: 400, height: 700 });
  content.ownerDocument = doc;
  const plain = content.append(new Element('p', { left: 30, top: 200, width: 300, height: 120 }));
  const links = ['today', 'team', 'board', 'record', 'settings'].map((name, index) => {
    const link = root.append(new Element('a', { left: 20 + index * 72, top: 748, width: 72, height: 54 }));
    link.setAttribute('href', `#${name}`);
    link.setAttribute('data-page', name);
    return link;
  });
  const activate = index => links.forEach((link, position) => {
    link.classList[position === index ? 'add' : 'remove']('active');
    if (position === index) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  activate(options.active ?? 0);
  let observed, disconnected = false;
  if (options.observe) win.ResizeObserver = class {
    constructor(callback) { observed = width => callback([{contentRect:{width}}]); }
    observe(el) { assert.equal(el, root); }
    disconnect() { disconnected = true; }
  };
  const controller = MobileNavigation.create({ root });
  const point = (type, x, y, extra = {}) => doc.emit(type, { target: links[0], clientX: x, clientY: y, ...extra });
  return { root, content, plain, links, win, doc, media, controller, point, activate, observed, disconnected: () => disconnected };
}

test('indicator follows current page, hidden menus, and freshly rendered links', () => {
  const f = fixture();
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '9px');
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-width'), '72px');
  assert.ok(f.root.classList.contains('has-nav-indicator'));
  f.activate(2);
  f.controller.sync();
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '153px');
  f.links[2].rect.width = 0;
  f.controller.sync();
  assert.equal(f.root.classList.contains('has-nav-indicator'), false);
  f.root.children = [];
  const fresh = f.root.append(new Element('a', { left: 40, top: 748, width: 100, height: 54 }));
  fresh.setAttribute('data-page', 'accounts'); fresh.setAttribute('href', '#accounts'); fresh.setAttribute('aria-current', 'page');
  f.controller.sync();
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '29px');
});

test('normal taps and keyboard activation keep native anchor behavior', () => {
  const f = fixture();
  f.point('pointerdown', 55, 770);
  f.point('pointerup', 57, 771);
  assert.equal(f.root.emit('click', { detail: 1 }).defaultPrevented, false);
  assert.equal(f.root.emit('click', { detail: 0 }).defaultPrevented, false);
});

test('swiping content or dragging the tab bar leaves selection and scrolling to the browser', () => {
  const f = fixture({active:2});
  for (const target of [f.plain, f.links[2]]) {
    for (const dx of [-130, 130]) {
      f.point('pointerdown', 200, 300, {target});
      const move = f.point('pointermove', 200 + dx, 303, {target});
      const up = f.point('pointerup', 200 + dx, 303, {target});
      assert.equal(move.defaultPrevented, false);
      assert.equal(up.defaultPrevented, false);
      assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '153px');
    }
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'touchmove', 'touchend']) {
    assert.equal(f.doc.listeners.has(type), false);
    assert.equal(f.root.listeners.has(type), false);
  }
});

test('indicator updates for layout and breakpoint changes and releases its listeners', () => {
  const f = fixture();
  f.media.matches = false; f.media.emit('change');
  assert.equal(f.root.classList.contains('has-nav-indicator'), false);
  f.media.matches = true; f.media.emit('change');
  f.links[0].rect.left = 30;
  f.doc.documentElement.clientWidth = 360;
  f.win.emit('resize');
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '19px');
  f.controller.destroy();
  f.win.emit('resize');
  assert.equal(f.root.classList.contains('has-nav-indicator'), false);
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '');
});


test('height-only resizes leave the moving indicator alone, width changes snap to the tab', () => {
  const f = fixture({observe:true});
  assert.equal(f.win.listeners.has('resize'), false);
  let reads = 0;
  const read = f.root.getBoundingClientRect.bind(f.root);
  f.root.getBoundingClientRect = () => { reads++; return read(); };
  f.observed(380);
  const initial = reads;
  for (let i = 0; i < 8; i++) f.observed(380);
  assert.equal(reads, initial);
  f.activate(2); f.controller.sync();
  assert.equal(f.root.classList.contains('nav-indicator-snap'), false);
  f.links[2].rect.left = 145;
  f.observed(330);
  assert.equal(f.root.classList.contains('nav-indicator-snap'), true);
  assert.equal(f.root.style.getPropertyValue('--nav-indicator-x'), '134px');
  f.activate(0); f.controller.sync();
  assert.equal(f.root.classList.contains('nav-indicator-snap'), false);
  f.controller.destroy();
  assert.ok(f.disconnected());
});
