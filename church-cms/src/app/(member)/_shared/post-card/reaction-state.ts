export type FeedReactionCode =
  | 'like'
  | 'amen'
  | 'encouraging'
  | 'inspired'
  | 'thankful';

export type ReactionAction =
  | { type: 'tap' }
  | { type: 'pick'; code: FeedReactionCode };

/**
 * Pure next-state for Home feed reactions.
 * tap: null → amen; any → null
 * pick: same code → null; else that code
 */
export function nextReactionState(
  current: FeedReactionCode | null,
  action: ReactionAction,
): FeedReactionCode | null {
  if (action.type === 'tap') {
    return current == null ? 'amen' : null;
  }
  return action.code === current ? null : action.code;
}
