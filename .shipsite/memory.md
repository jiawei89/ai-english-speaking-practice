# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
_(none yet)_

## Lessons
- 2026-12-25 · 设计契约改动有回归风险：check_design 通过后不要再改契约，只重建任务列表并 finish；todo 的 items 必须是每行一项（[x]/[ ]），不要传 JSON 数组字符串，否则状态会乱。 — why: 本轮因 todo 传了 JSON 数组导致任务列表损坏，阻塞 finish 两轮；契约本身 t1.9 已零 findings 通过。 (from run_352072f5-9d8-design)
