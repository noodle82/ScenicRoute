import {test} from 'node:test';
import assert from 'node:assert/strict';
import {naturalNames,narrationSteps,POLISH_LINES} from '../web/journey-polish.js';
test('matching names use commas and a single final and',()=>{
 assert.equal(naturalNames(['Mum']),'Mum');assert.equal(naturalNames(['Mum','Dad']),'Mum and Dad');assert.equal(naturalNames(['Mum','Dad','Annie']),'Mum, Dad and Annie');assert.equal(naturalNames(['Mum','Dad','Annie','Vera']),'Mum, Dad, Annie and Vera');
});
test('Defend this has a deliberate short beat without separating other sentences',()=>{
 assert.deepEqual(narrationSteps('Mum, you’re up first. Defend this. Ducks should drive buses.'),['Mum, you’re up first. Defend this.',450,'Ducks should drive buses.']);
 assert.deepEqual(narrationSteps('Mum, one point.'),['Mum, one point.']);
});
test('sound reveals keep complete article/answer clips and riddles pause after the repeated question',()=>{
 for(const prefix of POLISH_LINES.revealPrefixes)assert.deepEqual(narrationSteps(prefix+' a hen.'),[250,prefix+' a hen.']);
 assert.deepEqual(narrationSteps('What has hands but no arms? The answer is a clock.'),['What has hands but no arms?',400,'The answer is a clock.']);
});
