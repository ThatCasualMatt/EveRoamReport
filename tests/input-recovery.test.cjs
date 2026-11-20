const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.env.ROAM_SOURCE || 'roam.js', 'utf8');
const valid = '[ 2024.03.15 14:32:07 ] Synthetic Pilot > hello';

function app(input, confirm = true) {
  const elements = Object.fromEntries(['loader', 'names', 'error-banner', 'fetch-progress', 'killdisplay', 'step-two']
    .map(id => [id, { style: { display: 'none' }, textContent: '', value: input }]));
  const calls = [];
  const context = vm.createContext({
    window: { confirm: () => { calls.push('confirm'); return confirm; } },
    document: {
      getElementById: id => elements[id],
      getElementsByClassName: id => [elements[id]],
      getElementsByName: id => [elements[id]],
    },
    console: { log() {}, error() {} },
    fetch() { throw new Error('Network forbidden in regression tests'); },
  });
  vm.runInContext(source, context);
  context.request_ids_for_names = async names => { calls.push(Array.from(names)); };
  context.request_all_kills_by_character = async () => { calls.push('kills'); };
  context.request_full_kill_data = async () => { calls.push('full'); };
  context.request_names_for_ids = async () => { calls.push('names'); };
  // Use real process_kills with an empty synthetic kill set.
  return { context, elements, calls };
}
async function run(a) {
  await a.context.get_roam();
  await new Promise(resolve => setImmediate(resolve));
}
function recovered(a) {
  assert.equal(a.elements.loader.style.display, 'none');
  assert.equal(a.elements['fetch-progress'].style.display, 'none');
}
for (const [label, input] of [
  ['empty', ''], ['whitespace', ' \n\t'], ['names only', 'Synthetic Pilot\nAnother Pilot'],
  ['malformed timestamp', '[ nonsense ] Synthetic Pilot > hello'],
  ['invalid month', '[ 2024.13.15 14:32:07 ] Synthetic Pilot > hello'],
  ['impossible day', '[ 2024.02.30 14:32:07 ] Synthetic Pilot > hello'],
  ['invalid hour', '[ 2024.03.15 24:32:07 ] Synthetic Pilot > hello'],
  ['missing seconds', '[ 2024.03.15 14:32 ] Synthetic Pilot > hello'],
  ['mixed valid and invalid', valid + '\n[ 2024.02.30 14:32:07 ] Another Pilot > hello'],
  ['no pilots', '[ 2024.03.15 14:32:07 ] EVE System > hello'],
]) {
  test(label + ' reports validation error without requests', async () => {
    const a = app(input);
    await run(a);
    recovered(a);
    assert.equal(a.elements['error-banner'].style.display, 'block');
    assert.match(a.elements['error-banner'].textContent, /timestamp|pilot/i);
    assert.deepEqual(a.calls, []);
  });
}
test('valid unsorted log preserves names, deduplication, system exclusion and padded UTC window', async () => {
  const a = app(valid + '\nAnother Pilot\n' + valid + '\n[ 2024.03.15 12:00:00 ] EVE System > hello');
  await run(a);
  recovered(a);
  assert.deepEqual(a.calls, [['Synthetic Pilot', 'Another Pilot'], 'kills', 'full', 'names']);
  assert.equal(a.context.window.roamStartDate.toISOString(), '2024-03-15T11:00:00.000Z');
  assert.equal(a.context.window.roamEndDate.toISOString(), '2024-03-15T15:32:07.000Z');
  assert.equal(a.elements['step-two'].style.display, 'inherit');
});
for (const sync of [true, false]) {
  test((sync ? 'synchronous' : 'asynchronous') + ' request failure recovers and allows retry', async () => {
    const a = app(valid);
    a.context.request_ids_for_names = () => {
      if (sync) throw new Error('Synthetic failure');
      return Promise.reject(new Error('Synthetic failure'));
    };
    await run(a);
    recovered(a);
    assert.match(a.elements['error-banner'].textContent, /Synthetic failure/);
    a.context.request_ids_for_names = async () => {};
    await run(a);
    recovered(a);
    assert.equal(a.elements['error-banner'].style.display, 'none');
    assert.equal(a.elements['step-two'].style.display, 'inherit');
  });
}
test('recent-log cancellation clears loading without requests', async () => {
  const stamp = new Date(Date.now() - 60000).toISOString().slice(0, 19).replaceAll('-', '.').replace('T', ' ');
  const a = app('[ ' + stamp + ' ] Synthetic Pilot > hello', false);
  await run(a);
  recovered(a);
  assert.deepEqual(a.calls, ['confirm']);
});
test('invalid retry clears stale time window and progress', async () => {
  const a = app(valid);
  await run(a);
  a.elements.names.value = 'Synthetic Pilot';
  a.elements['fetch-progress'].style.display = 'block';
  await run(a);
  recovered(a);
  assert.equal(a.context.window.roamStartDate, undefined);
  assert.equal(a.context.window.roamEndDate, undefined);
});

for (const stage of ['request_all_kills_by_character', 'request_full_kill_data', 'request_names_for_ids', 'process_kills']) {
  test(stage + ' failure clears progress and loader', async () => {
    const a = app(valid);
    a.elements['fetch-progress'].style.display = 'block';
    a.context[stage] = () => { throw new Error('Synthetic stage failure'); };
    await run(a);
    recovered(a);
    assert.match(a.elements['error-banner'].textContent, /Synthetic stage failure/);
  });
}
test('leap-day chat is accepted', async () => {
  const a = app('[ 2024.02.29 14:32:07 ] Synthetic Pilot > hello');
  await run(a);
  recovered(a);
  assert.equal(a.elements['error-banner'].style.display, 'none');
  assert.equal(a.context.window.roamStartDate.toISOString(), '2024-02-29T13:32:07.000Z');
});
