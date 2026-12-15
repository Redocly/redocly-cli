// Preloaded with `node --import`: `Date.now()` runs 300 times faster, so 3 seconds of a test are 15 minutes for the CLI.
const realNow = Date.now;
const startedAt = realNow();

Date.now = () => startedAt + (realNow() - startedAt) * 300;
