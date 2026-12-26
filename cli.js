'use strict';

const fs = require('node:fs');
const Review = require('./review.js');
const Examples = require('./examples.js');

const [name, flag, ...other] = process.argv.slice(2);
if (!Object.hasOwn(Review, name) || (flag && flag !== '--stdin') || other.length) {
  console.error('Usage: node cli.js receipts|incident|accounts [--stdin]');
  process.exitCode = 2;
} else {
  try {
    const input = flag === '--stdin' ? JSON.parse(fs.readFileSync(0, 'utf8')) : Examples[name]();
    const result = Review[name](input);
    console.log(JSON.stringify({ input, result }, null, 2));
    if (result.ready === false) process.exitCode = 1;
  } catch (error) {
    const reason = error instanceof SyntaxError ? 'Malformed JSON.' : error.message;
    console.error('Invalid snapshot. ' + reason);
    process.exitCode = 2;
  }
}
