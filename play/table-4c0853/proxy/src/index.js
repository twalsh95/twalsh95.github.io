// Cloudflare Worker entry point. See ../README.md for deploy steps.
import Anthropic from '@anthropic-ai/sdk';
import { createHandler } from './handler.js';

export default createHandler({
  makeClient: (env) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 8000 })
});
