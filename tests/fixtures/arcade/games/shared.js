// Code two games share. It too must wait until one of them is opened.
(globalThis.__ran ??= []).push('shared');

export const label = (name) => `mounted ${name}`;
