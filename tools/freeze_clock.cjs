/* Browser tests describe the site while the current concert is on sale. Preload this file
 * (node -r ./tools/freeze_clock.cjs tools/test_<name>.cjs) so they see that moment on any day:
 * one hour before concert-rollover.js closes the concert. Timers keep running. */
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const close = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').match(/data-close="([^"]+)"/);
const launch = chromium.launch.bind(chromium);
if (close) chromium.launch = async options => {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async contextOptions => {
    const context = await newContext(contextOptions);
    await context.clock.setFixedTime(Date.parse(close[1]) - 36e5);
    return context;
  };
  return browser;
};
