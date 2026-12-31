import { app, type Env } from '../functions/api/[[route]]';

export default {
  fetch(request: Request, env: Env & { ASSETS: Fetcher }, ctx: ExecutionContext) {
    return new URL(request.url).pathname.startsWith('/api/')
      ? app.fetch(request, env, ctx)
      : env.ASSETS.fetch(request);
  },
};
