import test from 'node:test'; import assert from 'node:assert/strict'; import { parseRoster } from '../js/roster.js';
test('typed list', () => assert.deepEqual(parseRoster('7 Max M.\n#12, Lena K.\n\nNora B.'), [{ no: '7', name: 'Max M.' }, { no: '12', name: 'Lena K.' }, { no: '', name: 'Nora B.' }]));
test('table copied from the league site', () => assert.deepEqual(parseRoster('#\n\t\nSpieler:in\n\t\nPOS\n\t\nB/T\n\t\nYOB\n\n7\tMUSTER Max\tUTL\tR/R\t2016\n-\tVAN BEISPIEL-ÖHLER Lena Marie\tOF\tL/R\t2017'), [{ no: '7', name: 'Max Muster' }, { no: '', name: 'Lena Marie Van Beispiel-Öhler' }]));
