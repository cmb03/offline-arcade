// A guard against a fault in the browser the tests run in, not in the arcade.
//
// Chromium sometimes gives a page that a reload opens from file:// a storage
// area that is not connected. In that page localStorage reads as empty, and
// whatever the page writes is lost. It happens when the page reads storage
// as it opens, as the arcade does. A three-line page that reads storage on
// load shows it as well: about one reload in six with the machine busy,
// against none for the same page that does not read storage until later.
// In the arcade it caused rare failures in tests that reload, most often
// those that write storage just before.
//
// The arcade never removes its record, 'tth-set'. So when the record was
// there before a reload and reads as empty after it, the browser broke the
// page: reload again. Each time this happens it is noted on the test, so it
// is never silent. A page whose storage throws is left alone.

const record = () => {
  try {
    return localStorage.getItem('tth-set') === null ? 'gone' : 'there';
  } catch {
    return 'refused';
  }
};

/** Makes page.reload() reload again, up to three more times, when the browser opens the page with its storage cut off. */
export function steadyReloads(page, testInfo) {
  const reload = page.reload.bind(page);
  page.reload = async (options) => {
    const before = await page.evaluate(record);
    for (let tries = 1; ; tries++) {
      const response = await reload(options);
      if (before !== 'there' || tries > 3 || (await page.evaluate(record)) !== 'gone') return response;
      testInfo.annotations.push({ type: 'storage', description: 'Chromium opened the reloaded page with its storage cut off, so it was reloaded again' });
    }
  };
}
