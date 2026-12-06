import css from './style.css';
import { label } from '../shared.js';

(globalThis.__ran ??= []).push('alpha'); // the canary

export default {
  css,
  mount: () => label('alpha'),
};
