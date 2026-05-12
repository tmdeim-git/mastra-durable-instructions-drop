# Minimal repro — DurableAgent drops object-form `instructions`

Reproduces: `@mastra/core/agent/durable/preparation.ts` (lines 154-164) only
handles `string` and array shapes of `Agent.instructions`. A single
`CoreSystemMessage` / `SystemModelMessage` object — the shape `Agent.instructions`
has accepted since [#6845](https://github.com/mastra-ai/mastra/pull/6845) (the
shape required to attach `providerOptions` such as Anthropic
`cacheControl: ephemeral`) — falls through every branch and is **silently
dropped** before the LLM request is built.

No LLM call is made by this repro. We invoke `prepareForDurableExecution`
directly and inspect the resulting `MessageList`; the bug surfaces in the
preparation step itself, so no API key or network access is needed.

## Run

```sh
npm install
npm run repro
```

## Expected output on `@mastra/core@1.32.1`

```
[string]                                      ✅ YES
[object (CoreSystemMessage)]                  ❌ NO (BUG)
[object + providerOptions (cache-control)]    ❌ NO (BUG)
[array of one object]                         ✅ YES
```

The two `❌ NO (BUG)` lines are the bug: the `MessageList` returned by
`prepareForDurableExecution` is missing the system prompt entirely.

## One-line fix verified locally

```diff
       for (const inst of instructions) {
         messageList.addSystem(inst);
       }
+    } else {
+      messageList.addSystem(instructions);
     }
   }
```

(in `packages/core/src/agent/durable/preparation.ts`)

`messageList.addSystem(obj)` already accepts the object form — it's used three
lines below for workspace instructions:
`messageList.addSystem({ role: 'system', content: wsInstructions })`.

With the patch applied, all four shapes return ✅.
