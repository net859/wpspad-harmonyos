import test from 'node:test';
import assert from 'node:assert/strict';
import { Surface } from '../entry/src/main/ets/input/Surface.ts';
import { ROWS, keyPacket, face, mousePackets, DESCRIPTOR } from '../entry/src/main/ets/input/Reports.ts';

function rig() {
  const keys = [], reports = [];
  const s = new Surface({key: k => keys.push(k), mouse: (...r) => reports.push(r), mode: () => {}});
  return {s,keys,reports};
}
test('Two-thumb typing and central key jitter each commit once', () => {
  const {s,keys,reports} = rig();
  s.down(3,40,50,true,'g',0); s.down(5,90,50,false,'p',5);
  s.up(3,43,51,15); s.up(5,91,51,20);
  assert.deepEqual(keys,['g','p']); assert.deepEqual(reports,[]);
});
test('The first central swipe moves the pointer, emits no key or click, and idle waits for release', () => {
  const {s,keys,reports} = rig();
  s.down(1,50,50,true,'h',0); s.move(1,70,50,20); s.idle();
  assert.equal(s.mode,'temporary'); s.up(1,70,50,3000);
  assert.deepEqual(keys,[]); assert.deepEqual(reports,[[0,30,0,0]]);
  s.idle(); assert.equal(s.mode,'keyboard');
});
test('Outside the temporary region a key resumes typing immediately', () => {
  const {s,keys} = rig(); s.change('temporary');
  s.down(1,5,5,false,'1',0); s.up(1,5,5,5);
  assert.deepEqual(keys,['1']); assert.equal(s.mode,'keyboard');
});
test('Touchpad tap sends down/up; pinned pad survives idle', () => {
  const {s,reports} = rig(); s.toggle(); s.down(1,0,0,false,'q',0); s.up(1,0,0,21);
  s.idle(); assert.equal(s.mode,'pinned'); assert.deepEqual(reports,[[1,0,0,0],[0,0,0,0]]);
  s.toggle(); assert.equal(s.mode,'keyboard');
});
test('Drag selection releases on finger up, cancellation, and manual switch', () => {
  for (const end of ['up','cancel','toggle']) {
    const {s,reports} = rig(); s.toggle(); s.down(1,32,20,true,'g',0);
    s.move(1,40,20,400); if (end === 'up') s.up(1,40,20,450); else s[end]();
    assert.deepEqual(reports,[[1,12,0,0],[0,0,0,0]]);
  }
});
test('Slow first swipe on keyboard does not start a selection', () => {
  const {s,reports} = rig(); s.down(1,32,20,true,'g',0); s.move(1,52,20,500);
  s.up(1,52,20,510); assert.deepEqual(reports,[[0,30,0,0]]);
});
test('Two fingers scroll without clicking on release or jumping with the remaining finger', () => {
  const {s,reports} = rig(); s.toggle();
  s.down(1,20,20,true,'f',0); s.down(2,60,20,true,'j',1);
  s.move(1,20,48,40); s.move(2,60,48,40); s.up(2,60,48,60);
  s.move(1,30,63,70); s.up(1,30,63,76);
  assert.deepEqual(reports,[[0,0,0,-1],[0,0,0,-1]]);
});
test('An off-center swipe or cancelled key does not produce stray input', () => {
  const {s,keys,reports} = rig();
  s.down(1,5,5,false,'q',0); s.up(1,30,5,15);
  s.down(1,2,2,true,'g',20); s.cancel(); s.up(1,2,2,23);
  assert.deepEqual(keys,[]); assert.deepEqual(reports,[]);
});
test('WPS accelerators, ordinary keys and shifted punctuation encode correctly', () => {
  assert.deepEqual([...keyPacket('复制',0)],[1,0,6,0,0,0,0,0]);
  assert.deepEqual([...keyPacket('粘贴',0)],[1,0,25,0,0,0,0,0]);
  assert.equal(keyPacket('空格',0)[2],44); assert.equal(face(';',true),':');
  for (const key of ROWS.flat().filter(k => k !== 'Ctrl' && k !== 'Shift')) {
    assert.ok(keyPacket(key,0)[2] > 0, key);
  }
});
test('Large mouse deltas split into signed HID fields without lost distance', () => {
  const p = mousePackets(1,489,-300,-1); const sum = [0,0,0];
  for (const packet of p) {
    assert.equal(packet[0],1); const d = new Int8Array(packet.buffer);
    for (let i=0;i<3;i++) { assert.ok(Math.abs(d[i+1])<=127); sum[i]+=d[i+1]; }
  }
  assert.deepEqual(sum,[489,-300,-1]);
});
test('HID descriptor input sizes match both packet encoders', () => {
  let id=0,count=0,size=0; const bits=new Map();
  for(let i=0;i<DESCRIPTOR.length;) {
    const tag=DESCRIPTOR[i++]; const n=[0,1,2,4][tag&3]; const value=DESCRIPTOR[i]; i+=n;
    if(tag===0x85) id=value; if(tag===0x75) size=value; if(tag===0x95) count=value;
    if(tag===0x81) bits.set(id,(bits.get(id)??0)+size*count);
  }
  assert.equal(bits.get(1),keyPacket('g',0).length*8);
  assert.equal(bits.get(2),mousePackets(0,0,0,0)[0].length*8);
});
