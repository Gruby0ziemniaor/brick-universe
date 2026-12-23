/** The groups of the model as layers: choose, hide, lock, rename or take one apart. */
import { useMemo } from 'react';
import { Eye, EyeOff, Lock, LockOpen, MoreVertical } from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import { askText, model } from '../studio.ts';
import { useStore } from '../store.ts';
import { tr } from '../i18n/i18n.ts';
import type { Brick } from '../../core/model/model.ts';
import { IB, MenuButton } from '../ui/kit.tsx';

export function Groups({ editor }: { editor: Editor }) {
  const version = useStore(editor.st, s => s.version),
    selection = useStore(editor.st, s => s.selection);
  const rows = useMemo(() => {
    const m = new Map<number, Brick[]>(model.groups.map(g => [g.id, []]));
    const rest: Brick[] = [];
    for (const b of model.bricks.values()) (m.get(b.g ?? -1) ?? rest).push(b);
    const l = model.groups.map(g => ({ id: g.id as number | null, name: g.name, l: m.get(g.id)! })).filter(g => g.l.length);
    if (l.length && rest.length) l.push({ id: null, name: tr('Without a group'), l: rest });
    return l;
  }, [version]);
  if (!rows.length) return null;
  const ids = (l: Brick[]) => l.map(b => b.id);
  const set = (l: Brick[], p: Partial<Brick>, label: string) => model.update(new Map(l.map(b => [b.id, p])), label);
  return (
    <div className="sec col" data-testid="groups">
      <h3>Groups</h3>
      <div className="layers">
        {rows.map(g => {
          const hidden = g.l.every(b => b.hide),
            locked = g.l.every(b => b.lock),
            on = g.l.length > 0 && selection.size === g.l.length && g.l.every(b => selection.has(b.id));
          return (
            <div key={g.id ?? 'rest'} className={'layer' + (on ? ' on' : '') + (hidden ? ' off' : '')}>
              <button className="name" disabled={hidden} aria-pressed={on} onClick={() => editor.select(ids(g.l.filter(b => !b.hide)))}>
                <span>{g.name}</span>
                <b className="num muted">{g.l.length}</b>
              </button>
              <IB
                t={hidden ? 'Show' : 'Hide'}
                onClick={() => {
                  if (!hidden) editor.select([...selection].filter(i => !g.l.some(b => b.id === i)));
                  set(g.l, { hide: hidden ? undefined : true }, hidden ? 'Show' : 'Hide');
                }}
              >
                {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </IB>
              <IB
                t={locked ? 'Unlock' : 'Lock in place'}
                on={locked}
                onClick={() => set(g.l, { lock: locked ? undefined : true }, locked ? 'Unlock' : 'Lock')}
              >
                {locked ? <Lock size={15} /> : <LockOpen size={15} />}
              </IB>
              <MenuButton
                t="More for this group"
                className="ib"
                items={() => [
                  {
                    label: 'Show only this',
                    run: () => {
                      const mine = new Set(ids(g.l));
                      const l = [...model.bricks.values()].filter(b => !!b.hide === mine.has(b.id));
                      if (l.length) model.update(new Map(l.map(b => [b.id, { hide: mine.has(b.id) ? undefined : true }])), 'Isolate');
                      editor.select([]);
                    },
                  },
                  ...(g.id === null
                    ? []
                    : [
                        {
                          label: 'Rename',
                          run: async () => {
                            const n = await askText('Name of the group', g.name);
                            if (n) model.renameGroup(g.id!, n);
                          },
                        },
                        { label: 'Ungroup', run: () => model.ungroup(ids(g.l)) },
                      ]),
                ]}
              >
                <MoreVertical size={15} />
              </MenuButton>
            </div>
          );
        })}
      </div>
    </div>
  );
}
