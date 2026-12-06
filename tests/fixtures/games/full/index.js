export default {
  // Takes the whole screen, so it has no top bar: the way out is its own pause button.
  layout: 'full',

  mount(ctx) {
    const { root } = ctx;
    root.innerHTML = '<button class="stop">Pause</button>';
    let frames = 0;

    ctx.on(root.firstChild, 'click', () => ctx.pause());
    ctx.onResize(({ width, height }) => (root.dataset.size = `${width}x${height}`));
    ctx.time.frame(() => (root.dataset.frames = ++frames));
    root.dataset.state = 'running';

    return {
      /** A line for the Paused card. */
      status: () => `Frame ${frames}`,
      pause: () => (root.dataset.state = 'paused'),
      resume: () => (root.dataset.state = 'running'),
    };
  },
};
