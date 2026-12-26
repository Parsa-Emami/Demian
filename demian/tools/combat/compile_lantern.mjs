import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { LanternTrial, Trial } from '../../resources/js/game/games/boss-arena/LanternTrial.js';

const input = resolve(import.meta.dirname, '../../resources/js/game/games/boss-arena/LanternTrial.js');
const output = resolve(import.meta.dirname, '../../../engines/Caspian/Source/DinoRun59/Private/Combat/Lantern.inl');
const body = readFileSync(input, 'utf8').split('export class LanternTrial {\n')[1].trimEnd();
assert.ok(body.endsWith('}') && !/[\/\[\]"'`]/.test(body), 'Lantern only supports scalar integer operations');
const data = Object.entries(new LanternTrial()).map(([k, v]) => '    int ' + k + ' = ' + v + ';');
const methods = body.slice(body.indexOf('    start('), -1)
    .replace(/^    (\w+)\(([^)]*)\) \{/gm, (_, name, args) => {
        const returns = ['random','duel','twin','nearest','courtFrame','platforms','shelf','height','abs','clamp','span','pose','exitReady'].includes(name);
        return '    ' + (returns ? 'int ' : 'void ') + name + '(' + (args ? args.split(', ').map(x => 'int ' + x).join(', ') : '') + ') {';
    })
    .replaceAll('this.', 'this->').replaceAll('Trial.', 'Trial::')
    .replaceAll('!==', '!=').replaceAll('===', '==').replaceAll('const ', 'const int ').replaceAll('let ', 'int ');
const modes = Object.entries(Trial).map(([name,value]) => name + ' = ' + value).join(', ');
const text = 'struct Trial { enum { ' + modes + ' }; };\nstruct LanternTrial {\n' + data.join('\n') + '\n\n' + methods + '};\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), text);
else writeFileSync(output, text);
