import { describe, expect, it } from 'vitest';
import { run } from './help.ts';
import { stand, turned } from './stand.ts';

describe('drives straight', () => {
  it.each(['red_supercar', 'tank', 'excavator', 'robot'])(
    '[VEH-04] %s keeps its direction when nobody steers, also in reverse',
    async n => {
      for (const drive of [1, -1]) {
        const { s, set, yaw } = await stand(n);
        set({ drive });
        let was = yaw(),
          sum = 0,
          most = 0;
        run(s, 2, () => {
          const y = yaw();
          sum += turned(was, y);
          was = y;
          most = Math.max(most, Math.abs(sum));
        });
        s.free();
        expect((most * 180) / Math.PI, `degrees off course, ${drive > 0 ? 'forward' : 'reverse'}`).toBeLessThan(15);
      }
    },
  );
});
