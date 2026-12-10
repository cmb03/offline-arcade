# Fixture games

Three tiny games built on the app contract. They are not real games and never ship. The tests add them to the real arcade (`build({ extraGames })`) and open them from the real home screen, so the shell's lifecycle is tested before any real game depends on it.

| Game | What it is for |
| --- | --- |
| `turns` | Turn-based. Has options (one of them a rule), tips, rules, Undo and a demo. Uses a delayed reply, a repeating timer, keys, a page-wide listener, resize, `save()` and `ctx.saved`. Has a Rules button of its own (`ctx.rules()`) and names no sides, so its seats get the shell's default names. Runs the shell's clock, and when its board is full it stores a count (`ctx.store`), which one of its tips prints, and ends (`ctx.end()`). It has a button that asks for the card for passing the phone (`ctx.ui.pass()`), and one that asks for that card and then the card at the end of a round (`ctx.round()`); its demo asks for both and must get neither. It asks to be told the size of one of its parts, not of the whole game (`ctx.onResize(fn, target)`). Its stylesheet has a rule that would restyle every button on the page if it were not scoped. |
| `loop` | Real-time. Runs a frame loop on a canvas and reports `pause()` and `resume()`. It has rules but no options, no Undo and no `save()`. |
| `faulty` | Throws when its button is pressed. The arcade must close it and carry on. |

They follow the same rules as a real game, and the same lint checks them.
