import type { Arrows, DocumentSnapshot, Reference } from '../core/index.ts';
import type { ViewState } from '../view/index.ts';
import type { Action, ActionContext } from './actions.ts';

/** What the user can do with references by key or button. */
export function createReferenceActions({ session, view, execute, newReference }: ActionContext) {
  return {
    refer: {
      label: 'Add reference',
      isAvailable: () => view.activeId !== undefined,
      run: () => {
        const { activeId, selectedIds } = view;
        if (activeId === undefined) return;
        const [first, second] = selectedIds;
        if (newReference.isStarted) newReference.choose(activeId);
        else if (selectedIds.length === 2 && first !== undefined && second !== undefined) {
          newReference.start(first);
          newReference.choose(second);
        } else newReference.start(activeId);
      },
    },
    'change-arrows': {
      label: 'Change arrows',
      isAvailable: () => view.selectedReference !== undefined,
      run: () => {
        const reference = view.selectedReference;
        if (!reference) return;
        execute({ type: 'set-reference', ...withNextArrows(reference) }, 'Change arrows');
      },
    },
    'next-reference': {
      label: 'Next reference',
      isAvailable: () => !session.document.references().next().done,
      run: () => {
        const next = nextReference(session.document, view);
        if (next) view.selectReference(next.fromId, next.toId);
      },
    },
  } satisfies Record<string, Action>;
}

type ReferenceState = Pick<Reference, 'fromId' | 'toId' | 'arrows'>;

/** Goes through one way, the other way, both and none, whatever comes first. */
function withNextArrows({ fromId, toId, arrows }: Reference): ReferenceState {
  // A fixed order of the two ideas tells which way has already been shown.
  const [a, b] = fromId < toId ? [fromId, toId] : [toId, fromId];
  const oneWay = (from: string, to: string): ReferenceState => ({
    fromId: from,
    toId: to,
    arrows: 'end',
  });
  const next: Record<Arrows, ReferenceState> = {
    none: oneWay(a, b),
    end: fromId === a ? oneWay(b, a) : { fromId, toId, arrows: 'both' },
    both: { fromId, toId, arrows: 'none' },
  };
  return next[arrows];
}

/** From an idea its own first reference, else the next one in reading order, starting over. */
function nextReference(document: DocumentSnapshot, view: ViewState): Reference | undefined {
  const { activeId, selectedReference } = view;
  const [own] = activeId === undefined ? [] : document.referencesOf(activeId);
  if (own) return own;
  const all = [document.rootId, ...document.descendantsOf(document.rootId)].flatMap((fromId) =>
    (document.get(fromId)?.references ?? []).map((reference) => ({ fromId, ...reference })),
  );
  const position = all.findIndex(
    ({ fromId, toId }) => fromId === selectedReference?.fromId && toId === selectedReference.toId,
  );
  return all[(position + 1) % all.length];
}
