import { label } from '../shared.js';

(globalThis.__ran ??= []).push('beta'); // the canary

export default {
  // A closing script tag inside a string must not end the page's script early.
  mount: () => label('beta </script>'),
};
