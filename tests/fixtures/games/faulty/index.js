export default {
  mount(ctx) {
    ctx.root.innerHTML = '<button class="boom">Break</button>';
    ctx.time.every(100, () => {});
    ctx.on(ctx.root, 'click', () => {
      throw new Error('fixture fault');
    });
    return { save: () => ({ pressed: false }) };
  },
};
