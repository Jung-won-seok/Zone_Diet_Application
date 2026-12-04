const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readPublicAsset } = require('./support/public-assets');

function photoEncoder(encode) {
  let draws = 0, reads = 0;
  const canvas = {
    getContext: () => ({ fillRect() {}, drawImage() { draws++; } }),
    toBlob: encode,
  };
  const ui = vm.createContext({
    document: { createElement: () => canvas },
    FileReader: class {
      readAsDataURL(blob) {
        reads++;
        this.result = 'data:image/jpeg;base64,' + Buffer.alloc(blob.size).toString('base64');
        queueMicrotask(() => this.onload());
      }
    }
  });
  vm.runInContext(readPublicAsset('meals.js'), ui);
  return { compress: ui.compressMealImage, draws: () => draws, reads: () => reads };
}

test('사진 후보는 크기를 먼저 검사하고 용량을 만족한 JPEG만 문자열로 읽는다', async () => {
  const qualities = [];
  const f = photoEncoder((done, type, quality) => {
    qualities.push(quality);
    queueMicrotask(() => done({ type, size: qualities.length === 1 ? 4 : 3 }));
  });
  const limit = 'data:image/jpeg;base64,'.length + 4;
  const data = await f.compress({ naturalWidth: 800, naturalHeight: 600 }, limit);
  assert.equal(data.length, limit);
  assert.deepEqual(qualities, [.8, .68]);
  assert.equal(f.reads(), 1);
});

test('작은 사진의 동일 해상도는 재시도하지 않고 취소된 변환은 결과를 읽지 않는다', async () => {
  const photo = { naturalWidth: 90, naturalHeight: 60 };
  let attempts = 0;
  const f = photoEncoder((done, type) => { attempts++; done({ type, size: 20 }); });
  await assert.rejects(f.compress(photo, 30), /용량/);
  assert.equal(attempts, 4);
  assert.equal(f.draws(), 1);
  let current = true;
  const g = photoEncoder((done, type) => { current = false; done({ type, size: 20 }); });
  await assert.rejects(g.compress(photo, 90, () => current), /취소/);
  assert.equal(g.reads(), 0);
});
