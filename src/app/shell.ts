/**
 * Unified terminal surface for the captain: view-model types, phase and snapshot
 * derivation, the captain-brief adapter, the attention actions, the text
 * renderer, the live redraw loop and the interactive prompt. Kept as one entry
 * point so callers keep importing `app/shell`.
 */
export * from './shell/types';
export * from './shell/model';
export * from './shell/brief';
export * from './shell/actions';
export * from './shell/render';
export * from './shell/live';
export * from './shell/repl';
export * from './shell/theme';
export * from './shell/rail';
export * from './shell/layout';
export * from './shell/frame';
