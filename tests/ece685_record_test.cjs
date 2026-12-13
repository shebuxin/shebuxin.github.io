const assert = require('node:assert/strict');
const { test } = require('node:test');
const record = require('../assets/js/ece685-record.js');
const chat = require('../assets/js/ece685-chat.js');

const label = text => ({en:text,zh:'中文 '+text});
const item = (key,ok,answer='1 kV') => ({key,label:label(key),answer,ok});
const on = () => record.clean({enabled:true});

test('nothing is recorded or shared until the student turns the record on', () => {
  const off = record.clean(null);
  assert.equal(off.enabled,false);
  assert.deepEqual(record.addPractice(off,{lecture:'L05',passed:false,items:[item('rms',false)]},10),off);
  assert.deepEqual(record.addQuestion(off,'L05','Why?',10),off);
  assert.equal(record.share({...off,notes:['private note']},'L05','en',Infinity),null);
  assert.equal(record.share(on(),'L05','en',Infinity),null);
});

test('mistakes keep the last wrong answer, count repeats and become corrected', () => {
  let value = record.addPractice(on(),{lecture:'L26',passed:false,items:[item('short_kv',true),item('nominal_pi_kv',false,'500 kV')]},10);
  value = record.addPractice(value,{lecture:'L26',passed:false,items:[item('nominal_pi_kv',false,'507.9 kV')]},20);
  assert.deepEqual(Object.keys(value.practice.L26.missed),['nominal_pi_kv']);
  assert.deepEqual(value.practice.L26.missed.nominal_pi_kv,{label:label('nominal_pi_kv'),answer:'507.9 kV',times:2,fixed:false});
  value = record.addPractice(value,{lecture:'L26',passed:true,items:[item('nominal_pi_kv',true,'506.796 kV')]},30);
  assert.equal(value.practice.L26.missed.nominal_pi_kv.fixed,true);
  assert.equal(value.practice.L26.missed.nominal_pi_kv.answer,'507.9 kV');
  assert.equal(value.practice.L26.passed,true);
  value = record.addPractice(value,{lecture:'L26',passed:false,items:[item('nominal_pi_kv',false)]},40);
  assert.equal(value.practice.L26.passed,true);
  assert.equal(value.practice.L26.missed.nominal_pi_kv.fixed,false);
});

test('the tutor sees the current lecture first, then recent unresolved mistakes from others', () => {
  let value = on();
  for (const [index,lecture] of ['L05','L06','L07','L08','L09'].entries())
    value = record.addPractice(value,{lecture,passed:false,items:[item('value_'+index,false)]},10+index);
  value = record.addPractice(value,{lecture:'L09',passed:true,items:[item('value_4',true)]},50);
  const shared = record.share(value,'L05','zh',Infinity);
  assert.deepEqual(shared.mistakes.map(row => row.lecture_id),['L05','L08','L07','L06']);
  assert.equal(shared.mistakes[0].items[0].question,'中文 value_0');
  assert.deepEqual(shared.passed_lectures,['L09']);
  const current = record.share(value,'L09','en',Infinity).mistakes[0];
  assert.equal(current.lecture_id,'L09');
  assert.equal(current.items[0].corrected,true);
});

test('questions from the open session are left to its short history', () => {
  let value = on();
  for (let index=1;index<=25;index++) value = record.addQuestion(value,'L05','question '+index,index);
  assert.equal(value.questions.length,20);
  assert.deepEqual(record.share(value,'L05','en',24).earlier_questions.map(row => row.text),['question 19','question 20','question 21','question 22','question 23']);
  assert.equal(record.share(value,'L05','en',1),null);
});

test('damaged or oversized storage is rebuilt from known fields', () => {
  for (const value of [null,[],'text',{practice:[],questions:{},notes:'x'}]) assert.deepEqual(record.clean(value),record.clean(null));
  const value = record.clean({enabled:'yes',grade:'A',notes:['  a\n b ','', 3,...Array(9).fill('x'.repeat(500))],
    practice:{teacher:{passed:true},L05:{passed:false,missed:{}},L06:{missed:{'bad key!':item('x',false),ok:{label:label('ok'),answer:'z'.repeat(300),times:-4}}}},
    questions:[{lecture:'L05',text:'x'.repeat(900),at:1},{lecture:'nowhere',text:'x'}]});
  assert.equal(value.enabled,false);
  assert.equal(value.grade,undefined);
  assert.equal(value.notes.length,5);
  assert.equal(value.notes[0],'a b');
  assert(value.notes.every(note => note.length<=200));
  assert.deepEqual(Object.keys(value.practice),['L06']);
  assert.deepEqual(Object.keys(value.practice.L06.missed),['ok']);
  assert.equal(value.practice.L06.missed.ok.times,1);
  assert.equal(value.practice.L06.missed.ok.answer.length,100);
  assert.deepEqual(value.questions.map(row => row.text.length),[160]);
});

test('the preview lists every shared entry in plain words', () => {
  let value = record.addPractice({...on(),notes:['Mixes line and phase voltage']},{lecture:'L26',passed:false,items:[item('nominal_pi_kv',false,'500 kV')]},10);
  value = record.addQuestion(value,'L05','Why divide by √2?',20);
  const text = record.describe(record.share(value,'L26','en',Infinity),false);
  for (const part of ['Mixes line and phase voltage','L26 · nominal_pi_kv · 500 kV · ×1','L05 · Why divide by √2?']) assert(text.includes(part),part);
  assert.equal(record.describe(null,false),'Nothing to send yet.');
});

test('a message carries the record and experiment only when they are supplied', () => {
  const experiment = {model:'line-terminal',inputs:[{key:'length_km',label:'Line length',value:120,unit:'km',default:false},{key:'sending_kv',label:'Sending-end voltage',value:500,unit:'kV',default:true}],
    results:[{key:'angle',label:'Angle',value:null,unit:'°'}],python:{changed_inputs:[{key:'length_km',value:80}],results:[{key:'distributed_kv',label:'Distributed',value:502.6123456,unit:'kV'}]}};
  const shared = record.share({...on(),notes:['note']},'L26','en',Infinity);
  const body = chat.messageRequest('L26','en',null,'Why?','id',{learning_record:shared,experiment_state:experiment});
  assert.deepEqual(body.learning_record.notes,['note']);
  assert.equal(body.experiment_state,experiment);
  assert.deepEqual(Object.keys(chat.messageRequest('L26','en',null,'Why?','id',{learning_record:null})).length,6);
  const description = chat.describeExperiment(experiment,false);
  assert.equal(description.summary,'Line length = 120 km · with Python results');
  assert.match(description.text,/Angle = undefined °/);
  assert.match(description.text,/Inputs that differ in Python: length_km = 80/);
  assert.match(description.text,/Distributed = 502\.6 kV/);
  assert.match(chat.describeExperiment(experiment,false,{distributed_kv:3}).text,/Distributed = 502\.612 kV/);
});
