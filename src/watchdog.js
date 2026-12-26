// Windows keeps a replaced pointer until something resets it. This helper outlives the app:
// when the app goes away for any reason, its pipe closes and the normal pointer comes back.
const native = require('./native')();
const done = () => { native.show(); process.exit(0); };
process.stdin.on('end', done).on('close', done).on('error', done).resume();
