import app from '../server.ts';

// Vercel routes /api/* requests through this catch-all function.
// The Express app retains the existing /api/lucent-ai and status routes.
export default function handler(req: any, res: any) {
  return app(req, res);
}
