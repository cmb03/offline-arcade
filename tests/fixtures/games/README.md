# Fixture games

Four tiny games built on the app contract. They are not real games and never ship. The tests add them to the real arcade (`build({ extraGames })`) and open them from the real home screen, so the shell's lifecycle is tested before any real game depends on it.

| Game | What it is for |
| --- | --- |
| `turns` | Turn-based. Has options (one of them a rule), tips, rules, Undo and a demo. Uses a delayed reply (which Undo cancels if it is still on its way), a repeating timer, keys, a page-wide listener, resize, `save()` and `ctx.saved`. Has a Rules button of its own (`ctx.rules()`) and names no sides, so its seats get the shell's default names. Counts the notes it asks the shell for (`data-asked`), so a test can tell a note asked for from a note played. Runs the shell's clock, and when its board is full it stores a count (`ctx.store`), which one of its tips prints, and ends (`ctx.end()`). With its Wild rule on, the card at the end also offers a look at the full row (`look`); the card at the end of a round asks for that button too and must not get it. It has a button that asks for the card for passing the phone (`ctx.ui.pass()`), one that asks for that card and then the card at the end of a round (`ctx.round()`), and one that asks the player to pick one of two things (`ctx.ui.choose()`); its demo asks for all three and must get none. It asks to be told the size of one of its parts, not of the whole game (`ctx.onResize(fn, target)`). Its stylesheet has a rule that would restyle every button on the page if it were not scoped. |
| `loop` | Real-time. Runs a frame loop on a canvas and reports `pause()` and `resume()`. It has rules but no options, no Undo and no `save()`. The shell pauses it on Esc and P and when the page is hidden. It shows how many people it was started with, so a test can tell that Restart kept them, and the shortest step a frame was handed. |
| `full` | Asks for the whole screen (`layout: 'full'`), so it gets no top bar. It has a button of its own that pauses it (`ctx.pause()`), and gives the Paused card a line to show (`status()`). |
| `faulty` | Throws when its button is pressed. The arcade must close it and carry on. |

They follow the same rules as a real game, and the same lint checks them.
