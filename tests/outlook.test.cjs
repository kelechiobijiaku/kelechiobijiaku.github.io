const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {remaining} = require('../outlook-2027/countdown.js');
const launch = '2027-01-15T00:00:00+01:00';
test('launch is midnight on 15 January in Lagos', () => {
  assert.equal(new Date(launch).toISOString(), '2027-01-14T23:00:00.000Z');
  assert.deepEqual(remaining(Date.parse('2027-01-14T22:59:59Z'),launch), {days:0,hours:0,minutes:0,seconds:1,elapsed:false});
});
test('countdown reaches zero without implying the report is released', () => {
  assert.deepEqual(remaining(Date.parse(launch)+1000,launch), {days:0,hours:0,minutes:0,seconds:0,elapsed:true});
  assert.equal(remaining(Date.now(),'invalid'),null);
});
test('reservation leads to the verified free Selar product', () => {
  const page = fs.readFileSync('outlook-2027/index.html','utf8');
  assert.equal((page.match(/href="https:\/\/selar.com\/287388rne5"/g)||[]).length,2);
  assert.match(page,/organisation and position are optional/i);
  assert.match(page,/publication has not yet been released/i);
  assert.match(page,/data-launch="2027-01-15T00:00:00\+01:00"/);
  assert.doesNotMatch(page,/<form|localStorage|Draft_1\.pdf/);
});
