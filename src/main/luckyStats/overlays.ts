import type { LuckyClient } from './client';
export default class OverlayTools {
  private session: any;
  private generation = 0;
  private templates: any[] = [];
  private pending: Promise<unknown> = Promise.resolve();
  constructor(
    private client: LuckyClient,
    private savedId: () => string,
    private saveId: (id: string) => void,
  ) {}
  snapshot() {
    return { session: this.session, templates: this.templates };
  }
  reset() {
    this.generation++;
    this.session = undefined;
    this.templates = [];
    this.saveId('');
  }
  async load() {
    const generation = this.generation;
    const result = (
      await this.client.api('companion/overlays', 'POST', { action: 'list' })
    ).templates;
    if (generation !== this.generation)
      throw new Error('Account connection changed.');
    if (!Array.isArray(result))
      throw new Error('Could not load saved designs. Try again.');
    this.templates = result;
    const id = this.savedId();
    if (id) {
      try {
        const restored = (
          await this.client.api('companion/overlays', 'POST', {
            action: 'status',
            sessionId: id,
          })
        ).session;
        if (generation !== this.generation)
          throw new Error('Account connection changed.');
        this.session = restored;
      } catch (e: any) {
        if (
          generation !== this.generation ||
          e.code !== 'overlay_session_expired'
        )
          throw e;
        this.session = undefined;
        this.saveId('');
      }
    }
    return this.snapshot();
  }
  async action(body: any): Promise<any> {
    if (
      !body ||
      !['sync', 'clear', 'touch', 'preview', 'save', 'delete'].includes(
        body.action,
      )
    )
      throw new Error('Invalid overlay action.');
    if (body.action === 'preview')
      return this.client.api('companion/overlays', 'POST', {
        action: 'preview',
        design: body.design,
        ...(this.session ? { sessionId: this.session.id } : {}),
      });
    const generation = this.generation;
    const run = async () => {
      if (generation !== this.generation)
        throw new Error('Account connection changed.');
      if (['clear', 'touch'].includes(body.action) && !this.session)
        return this.snapshot();
      const result = await this.client.api('companion/overlays', 'POST', {
        ...body,
        ...(['sync', 'clear', 'touch'].includes(body.action) && this.session
          ? { sessionId: this.session.id }
          : {}),
      });
      if (generation !== this.generation)
        throw new Error('Account connection changed.');
      if (result.session) {
        this.session = result.session;
        this.saveId(result.session.id);
      }
      if (result.template)
        this.templates = [
          result.template,
          ...this.templates.filter((t) => t.id !== result.template.id),
        ];
      else if (body.action === 'delete' && body.id)
        this.templates = this.templates.filter((t) => t.id !== body.id);
      return { ...this.snapshot(), unmatched: result.unmatched };
    };
    const next = this.pending.then(run, run);
    this.pending = next.catch(() => {});
    return next;
  }
  async touch() {
    if (this.session) await this.action({ action: 'touch' });
  }
}
