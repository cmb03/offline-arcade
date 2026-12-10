// Makes the phone's Back button step back inside the arcade instead of
// leaving it.
//
// The screen is the source of truth. The arcade says how deep it is (home is
// 0, a game's menu 1, a game in play 2) and the router keeps that many
// entries of its own in the browser's history. The address never changes,
// so this works for a file opened from disk.
//
// When the player presses Back, the browser drops an entry and the router
// asks the arcade to step back once. If the browser refuses history calls,
// the router goes quiet: every on-screen button still works, and only the
// phone's Back button is lost.
//
// The router reads its position from the history entry it lands on, never
// from a count of its own. Some browsers skip entries that were added
// without a touch, so one Back may drop two. The screen then steps back
// twice and stays in step.

/**
 * `back()` must step the arcade back one screen, or close whatever is open
 * on top of the current one. Returns { set(depth) }.
 */
export function createRouter(back) {
  let want = 0; // how deep the arcade is
  let have = 0; // how many of our entries sit above home in the history
  let moving = false; // a history.go() of ours has not landed yet
  let works = true;

  const sync = () => {
    if (!works || moving) return;
    try {
      if (want < have) {
        moving = true;
        history.go(want - have);
      }
      while (have < want) {
        history.pushState({ arcade: have + 1 }, '');
        have++;
      }
    } catch {
      works = false;
    }
  };

  addEventListener('popstate', (event) => {
    have = event.state?.arcade ?? 0;
    if (moving) {
      moving = false;
    } else {
      // The player pressed Back. Step back until the screen is no deeper
      // than the history, and stop if a step only closed something.
      while (want > have) {
        const before = want;
        back();
        if (want >= before) break;
      }
    }
    sync();
  });

  // The arcade always opens at home. After a reload the history may still
  // hold entries from before, so drop them.
  try {
    have = history.state?.arcade ?? 0;
  } catch {
    works = false;
  }
  sync();

  return {
    set(depth) {
      want = depth;
      sync();
    },
  };
}
