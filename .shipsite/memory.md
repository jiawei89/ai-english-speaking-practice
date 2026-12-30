# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-26 · This site launches free-first: no Sign in or checkout control anywhere — the pricing page's paid CTAs render as honest muted disabled buttons with a "coming soon" note, and backend /api/pay/* stays unwired from the UI. — why: done-criteria.md:174 and owner-accounts.md:28 freeze it: "the build check (free_first_entry_points) refuses a Sign in or checkout control"; lib/site-config.json has publicSalesAllowed:false. Sign-in/checkout turn on later with the platform's change that binds  (from run_54e9add6-f10)

## Product decisions
_(none yet)_

## Open issues
_(none yet)_

## Lessons
- 2026-12-30 · 首页画完即定格：渲染实测项（textarea 需 min-width:0/占满列、390px 页眉收进菜单钮、麦克风钮 :active 转实心绿白字、FAQ/页脚禁细线分隔）只能写回契约字段（variant_defaults、visual_recipe.css）由 build 执行，渲染额度只有一次。 — why: run 渲染一次后 renders_left=0，measured_broken 7 项（含 blocking layout_integrity×4、first_use、micro_interaction、design-tell:hairline）无法靠重画修复。 (from run_e607b148-32f-design)
- 2026-12-29 · 首页重画时按契约一次画对：工具聆听态麦克风钮标签必须换成 Stop、须画出 error 时刻、工具卡静止不加阴影、390px 页眉导航收进菜单按钮——渲染测量项写回契约字段由 build 执行，首页只画一次不再重画。 — why: render_draft 实测 4 项：play-pause、error-state、design-tell:shadow、手机页眉文字重叠。 (from run_40202baf-ee3-design)
- 2026-12-26 · check_design 的 prose 参数会整体替换存档 prose 且事后无法读回：要改 Components 章节这类正文时，必须先拿全文再提交，否则只能把新规则写进 visual_recipe.css 与 first_screen_brief 让 build 执行。 — why: 本轮修复渲染测量项时取不回上轮 prose 全文（t1.14.args 只存指针），prose 补写被迫改为 css/brief 承载。 (from run_f8ca57f1-9ba-design)
- 2026-12-25 · 设计契约改动有回归风险：check_design 通过后不要再改契约，只重建任务列表并 finish；todo 的 items 必须是每行一项（[x]/[ ]），不要传 JSON 数组字符串，否则状态会乱。 — why: 本轮因 todo 传了 JSON 数组导致任务列表损坏，阻塞 finish 两轮；契约本身 t1.9 已零 findings 通过。 (from run_352072f5-9d8-design)
