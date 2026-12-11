import { describe, expect, it } from 'vitest';
import { attentionCommand, parseShellAction } from '../../../src/app/shell';

describe('attention actions', () => {
  const base = {
    taskId: 'tsk_1',
    title: 'Needs a decision',
    reason: 'the agent is waiting for an answer',
    question: null,
  };

  it('maps each attention state to the command a human can run', () => {
    expect(attentionCommand({ ...base, state: 'waiting_input' })).toBe(
      'crew task answer tsk_1 --text "<respuesta>"',
    );
    expect(attentionCommand({ ...base, state: 'blocked' })).toBe(
      'crew task answer tsk_1 --text "<respuesta>"',
    );
    expect(attentionCommand({ ...base, state: 'review' })).toBe('crew task accept tsk_1');
    expect(attentionCommand({ ...base, state: 'failed' })).toBe('crew task retry tsk_1');
    expect(attentionCommand({ ...base, state: 'done' })).toBe('crew task show tsk_1');
  });

  it('parses the action lines the shell owns', () => {
    expect(parseShellAction('answer tsk_1 use postgres')).toEqual({
      kind: 'answer',
      taskId: 'tsk_1',
      text: 'use postgres',
    });
    expect(parseShellAction('accept tsk_1')).toEqual({ kind: 'accept', taskId: 'tsk_1' });
    expect(parseShellAction('reject tsk_1 missing tests')).toEqual({
      kind: 'reject',
      taskId: 'tsk_1',
      text: 'missing tests',
    });
    expect(parseShellAction('retry tsk_1')).toEqual({ kind: 'retry', taskId: 'tsk_1' });
  });

  it('ignores action lines it does not own', () => {
    expect(parseShellAction('answer tsk_1')).toBeNull();
    expect(parseShellAction('reject tsk_1')).toBeNull();
    expect(parseShellAction('deploy tsk_1')).toBeNull();
    expect(parseShellAction('accept')).toBeNull();
  });
});
