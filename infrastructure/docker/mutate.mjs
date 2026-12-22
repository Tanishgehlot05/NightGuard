import {cpSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
cpSync('/app','/tmp/subject',{recursive:true});
process.chdir('/tmp/subject');
writeFileSync('guard.conf.json',JSON.stringify({mutate:process.argv.slice(2),testRunner:'command',commandRunner:{command:'node --test tests/*.test.mjs'},coverageAnalysis:'off',concurrency:1,reporters:['json'],jsonReporter:{fileName:'guard-results.json'}}));
execFileSync('/opt/guard/node_modules/.bin/stryker',['run','guard.conf.json'],{stdio:'ignore',timeout:540000});
process.stdout.write(readFileSync('guard-results.json'));
