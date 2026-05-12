/**
 * Minimal reproduction for:
 *   "[BUG] DurableAgent silently drops Agent.instructions when given as a
 *    single CoreSystemMessage object"
 *
 * No LLM call is made — we invoke `prepareForDurableExecution` directly and
 * inspect the resulting MessageList. The bug surfaces in the preparation step
 * itself, before any model is contacted.
 *
 * Run: `npm install && npm run repro`
 *
 * Expected output (current @mastra/core@1.32.1):
 *   [string]                                      ✅ YES
 *   [object (CoreSystemMessage)]                  ❌ NO (BUG)
 *   [object + providerOptions (cache-control)]    ❌ NO (BUG)
 *   [array of one object]                         ✅ YES
 *
 * With the proposed one-line fix to preparation.ts, all four shapes return ✅.
 */

import { openai } from '@ai-sdk/openai';
import { Agent } from '@mastra/core/agent';
import { prepareForDurableExecution } from '@mastra/core/agent/durable';

const SYSTEM = 'You are a strict JSON-only assistant. Respond only with {"ok":true}.';

// Any AI SDK v5 LanguageModelV2 will do — the model is NEVER invoked here.
// (No OPENAI_API_KEY needed: `openai(...)` just constructs the descriptor.)
const model = openai('gpt-4o-mini');

type Instructions = Parameters<typeof Agent.prototype['__updateInstructions']>[0];

async function run(label: string, instructions: Instructions) {
  const agent = new Agent({
    name: `Test_${label.replace(/\W+/g, '_')}`,
    instructions,
    model,
  });

  const { messageList } = await prepareForDurableExecution({
    agent: agent as any,
    messages: 'hello',
  });

  const systems = messageList.getAllSystemMessages();
  const stringifiedSystems = systems
    .map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
    .join('\n---\n');
  const found = stringifiedSystems.includes(SYSTEM);

  console.log(`\n[${label}]`);
  console.log(`  systemMessages.length:`, systems.length);
  console.log(`  contains expected prompt:`, found ? '✅ YES' : '❌ NO (BUG)');
  if (!found) {
    console.log('     all system messages found:', JSON.stringify(systems, null, 2));
  }
}

await run('string', SYSTEM);

await run('object (CoreSystemMessage)', {
  role: 'system',
  content: SYSTEM,
});

await run('object + providerOptions (cache-control)', {
  role: 'system',
  content: SYSTEM,
  providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
});

await run('array of one object', [
  { role: 'system', content: SYSTEM },
]);
