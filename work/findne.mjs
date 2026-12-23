import { heightAt, forestDensity, pathDist, lakeDist, slopeAt } from '../src/world/layout.js';
const rows = [];
for (let z = -50; z >= -150; z -= 10) {
  let line = `z=${z}`.padEnd(7);
  for (let x = 100; x <= 230; x += 10) {
    const ld = lakeDist(x, z);
    let ch = '~';
    if (ld > 1.08) { const fd = forestDensity(x, z), pd = pathDist(x, z); ch = pd < 6 ? '=' : fd > 0.6 ? 'F' : fd > 0.3 ? 'f' : (slopeAt(x, z) > 0.1 ? '/' : '.'); }
    line += ch + ' ';
  }
  rows.push(line);
}
console.log('x=100..230 step 10 (~ lake, = path, F forest, f thin forest, / open slope, . open flat)');
console.log(rows.join('\n'));
for (const [x, z] of [[130, -95], [140, -85], [150, -95], [145, -110], [160, -75], [135, -75]]) console.log(x, z, 'h', heightAt(x, z).toFixed(1), 'fd', forestDensity(x, z).toFixed(2), 's', slopeAt(x, z).toFixed(2), 'pd', pathDist(x, z).toFixed(0), 'ld', lakeDist(x, z).toFixed(2));
