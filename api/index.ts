// Vercel serverless entry point: the whole Express API runs as one function.
// Static files come from the Vite build (dist/); see vercel.json rewrites.
import app from '../server';

export default app;
