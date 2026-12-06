export default {
  // No options, no Undo and no save(): the menu must still hold this game and give it back.
  rules: ['<b>Watch.</b> The dot moves.'],

  mount(ctx) {
    const { root } = ctx;
    root.innerHTML = '<canvas></canvas>';
    const canvas = root.querySelector('canvas');
    const pen = canvas.getContext('2d');
    let frames = 0;
    let x = 0;
    let least = Infinity; // the shortest step a frame was handed

    ctx.onResize(({ width, height }) => {
      canvas.width = width;
      canvas.height = height;
    });
    ctx.time.frame((dt) => {
      least = Math.min(least, dt);
      root.dataset.least = least;
      x = (x + 120 * dt) % (canvas.width || 1);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#ffd23f';
      pen.fillRect(x, canvas.height / 2, 12, 12);
      root.dataset.frames = ++frames;
    });
    root.dataset.state = 'running';
    root.dataset.humans = ctx.opts.humans;

    return {
      pause: () => (root.dataset.state = 'paused'),
      resume: () => (root.dataset.state = 'running'),
    };
  },
};
