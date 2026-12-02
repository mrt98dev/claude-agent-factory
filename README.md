# Claude Agent Factory

[![npm](https://img.shields.io/npm/v/@mrt98dev/claude-agent-factory)](https://www.npmjs.com/package/@mrt98dev/claude-agent-factory)

Bộ công cụ khởi tạo **Nhà máy Agent phân cấp (PM → Lead → Worker)** cho **Claude Code**. Khi chạy `claude` tại dự án, phiên làm việc mặc định là **Agent PM**. PM không tự đọc code hay chọn công nghệ: PM điều phối các Lead khảo sát codebase hoặc đề xuất Tech Stack theo từng mảng của mình, `tech-lead` tổng hợp, và bạn là người quyết định. Sau đó các Lead tự nhân bản Worker chạy song song. Toàn team dùng chung bộ **Core Skills** và thư mục **`.team/`** làm nguồn sự thật duy nhất.

## Yêu cầu

- Node.js ≥ 18 và [Claude Code](https://code.claude.com/docs/en/overview).
- Nên dùng trong một git repo, vì chế độ worktree, agent view và skill `git-workflow` cần git.

## Cài đặt & sử dụng

### 1. Cài vào dự án

Mở terminal ở thư mục gốc dự án (mới hoặc đã có code) và chạy:

```bash
npx @mrt98dev/claude-agent-factory@latest
```

Nếu dự án đã có `CLAUDE.md` hoặc `.claude/settings.json`, CLI **gộp** thay vì ghi đè. File đã tồn tại được bỏ qua.

Muốn xem trước những file sẽ được tạo:

```bash
npx @mrt98dev/claude-agent-factory@latest --dry-run
```

Các tuỳ chọn hay dùng (xem đủ ở mục *Lệnh & tuỳ chọn CLI*), ví dụ dự án Next.js, kèm DevOps và tải luôn skill chính thống:

```bash
npx @mrt98dev/claude-agent-factory@latest --stack nextjs,docker --with-devops --official-skills
```

### 2. (Tuỳ chọn) Cài lệnh toàn cục

```bash
npm install -g @mrt98dev/claude-agent-factory
```

Sau đó dùng `init-agents` (hoặc `claude-agent-factory`) thay cho `npx …` trong mọi lệnh bên dưới:

```bash
init-agents --help
```

### 3. Làm việc với PM

```bash
claude
```

- Phiên tự vào vai **PM**. Gõ `/team-kickoff <ý tưởng>` để bắt đầu dự án hoặc tính năng, `/team-status` để xem tình trạng.
- Theo dõi team đang làm gì:

```bash
tail -f .team/activity.log
```

### 4. Kiểm tra, thêm skill, cập nhật

Kiểm tra cấu hình đã cài:

```bash
npx @mrt98dev/claude-agent-factory@latest doctor
```

Xem và cài gói skill chính thống (ghim commit), ví dụ:

```bash
npx @mrt98dev/claude-agent-factory@latest skills
```

```bash
npx @mrt98dev/claude-agent-factory@latest skills add nextjs e2e
```

Cập nhật template khi có phiên bản mới. File bạn chưa sửa được cập nhật; file đã sửa được ghi thành `*.new`; `.team/` không bao giờ bị đụng tới:

```bash
npx @mrt98dev/claude-agent-factory@latest update
```

Bật thêm thành phần sau khi đã cài, ví dụ DevOps:

```bash
npx @mrt98dev/claude-agent-factory@latest update --with-devops
```

> Luôn dùng `@latest` với `npx`, vì npx có thể dùng lại bản cũ trong cache.

Mọi lệnh đều nhận thư mục dự án làm tham số, hoặc `--dir <path>` (mặc định là thư mục hiện tại).

## Lệnh & tuỳ chọn CLI

| Lệnh | Mô tả |
| :--- | :--- |
| `init-agents [dir]` | Cài template. File đã tồn tại được bỏ qua; `settings.json` và `CLAUDE.md` có sẵn được **gộp** thay vì bỏ qua. |
| `init-agents update [dir]` | Cập nhật lên phiên bản mới: ghi đè file bạn chưa sửa (so hash trong `.claude/.agent-factory.json`), file đã sửa ghi thành `*.new`. Dùng lại `profile/stack/worktree/advisor` đã chọn lúc init. Không bao giờ đụng `.team/`. |
| `init-agents doctor [dir]` | Kiểm tra frontmatter, settings, hook, skill preload, git repo. |
| `init-agents list` | Liệt kê agents, skills, stack, profiles. |
| `init-agents skills` | Liệt kê gói skill chính thống trong registry. |
| `init-agents skills add <gói...>` | Tải gói skill (ghim commit) từ GitHub vào `.claude/skills/`. |

| Tuỳ chọn | Mô tả |
| :--- | :--- |
| `--stack nextjs,fastapi` | Chỉ cài skill stack khớp (`none` để bỏ hết). |
| `--official-skills` | Kèm `--stack`: tải luôn gói skill chính thống khớp stack. |
| `--dir <path>` | Thư mục dự án (thay cho tham số vị trí). |
| `--only agents,skills` | Chỉ cài một số phần: `agents, skills, hooks, settings, team, claude-md`. |
| `--profile balanced\|quality\|budget` | Model theo vai trò (xem bảng dưới). |
| `--worktree` | `be-dev`, `fe-dev` chạy trong git worktree riêng (`isolation: worktree`) + `worktree.baseRef: "head"`. |
| `--advisor opus` | Bật [Advisor](https://code.claude.com/docs/en/advisor) (`advisorModel`). |
| `--with-devops` | Thêm `devops-lead` (CI/CD, môi trường, release). Bật sau được bằng `init-agents update --with-devops`. |
| `--notify` | Thông báo desktop khi Claude chờ bạn (hook `Notification`; macOS `osascript`, Linux `notify-send`). |
| `--force` | Ghi đè file template (trừ `.team/`; `CLAUDE.md` chỉ thay khối giữa marker). |
| `--dry-run` | In kế hoạch, không ghi file. |

## Kiến trúc

```
User ⇄ pm (main thread, "agent": "pm")
        ├─ ba-lead · design-lead · tech-lead (có WebSearch/WebFetch)
        ├─ be-lead ─→ be-dev × N (song song)
        ├─ fe-lead ─→ fe-dev × N (song song)
        ├─ code-reviewer (độc lập, chỉ đọc)
        ├─ devops-lead (tuỳ chọn --with-devops; chuẩn bị release, không tự deploy)
        └─ qa-lead ─→ qa-tester × N
```

Giai đoạn 0 (khảo sát / đề xuất stack), PM chỉ điều phối:

- **Dự án có code:** `tech-lead` (tổng quan repo) cùng các Lead theo mảng (`be-lead`, `fe-lead`, `qa-lead`, `devops-lead`) chạy `discover-stack` **song song**, mỗi người chỉ khảo sát mảng của mình. `tech-lead` gộp các báo cáo vào `04-ARCHITECTURE.md` và chỉ ra chỗ mâu thuẫn. PM tóm tắt để bạn xác nhận.
- **Dự án mới:** `ba-lead` làm rõ bài toán và ràng buộc. Các Lead theo mảng (thêm `design-lead`) **song song** đề xuất 2–3 lựa chọn cho mảng của mình. `tech-lead` ghép thành 2–3 phương án full-stack, kiểm tra phiên bản bằng web. PM trình bày và **dừng chờ bạn chọn**.
- PM chỉ gọi những Lead có mảng tương ứng, ví dụ dự án không có UI thì không gọi `fe-lead`.

Luồng một task: **Ready** → Worker code + test → Lead self-review & commit (`Review`) → `code-reviewer` **APPROVE** → `qa-lead` **PASS** → `Done`.

Kết thúc đợt: `devops-lead` (hoặc `tech-lead` nếu không bật devops) áp dụng `release-handover` → `.team/08-RELEASE.md`. PM trình bạn release notes cùng các lệnh push/tag/deploy cần duyệt.

Giới hạn vòng lặp: `maxTurns` là 100 cho `be-dev`/`fe-dev`, 80 cho `qa-tester` và `devops-lead`, 50 cho `code-reviewer`.

Cơ chế thực thi phân cấp (theo [docs subagents](https://code.claude.com/docs/en/sub-agents)):

- **PM** là main-thread agent nên `tools: Agent(ba-lead, …)` được Claude Code **thực thi** — PM chỉ gọi được 6 Lead và `code-reviewer`.
- **Lead** có tool `Agent`. Trong subagent, danh sách `Agent(type)` *không* được thực thi, nên ràng buộc "chỉ gọi worker của mình" nằm ở prompt.
- **Worker** có `disallowedTools: Agent` → không gọi tiếp được.
- `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2` chặn mọi lớp lồng sâu hơn PM → Lead → Worker.
- Không dùng `permissions.deny: Agent(worker)` vì quy tắc deny áp dụng **toàn phiên** — sẽ chặn luôn Lead gọi Worker (`doctor` cảnh báo lỗi này).

### Model theo profile

| Vai trò | balanced (mặc định) | quality | budget |
| :--- | :--- | :--- | :--- |
| pm | opus | opus | sonnet |
| tech-lead, be-lead, fe-lead | opus | opus | sonnet |
| ba-lead, qa-lead | sonnet | opus | sonnet |
| design-lead | sonnet | opus | haiku |
| be-dev, fe-dev | sonnet | opus | haiku |
| qa-tester | sonnet | sonnet | haiku |
| code-reviewer | opus | opus | sonnet |
| devops-lead *(tuỳ chọn)* | sonnet | opus | sonnet |

Alias `fable | opus | sonnet | haiku` tự trỏ tới model mới nhất của họ đó ([danh sách model](https://platform.claude.com/docs/en/models/overview)). Có thể đổi `model:`/`effort:` trực tiếp trong `.claude/agents/*.md`, hoặc ép mọi subagent dùng một model qua env `CLAUDE_CODE_SUBAGENT_MODEL`. Lưu ý: docs ghi subagent lồng nhau chạy trên model của subagent cha — nếu thấy Worker dùng model của Lead thì đó là hành vi của Claude Code, không phải lỗi template.

## Thành phần được cài

- **`.claude/agents/`** — 11 agent (12 khi bật `--with-devops`), mỗi agent có `model`, `effort`, `color`, `skills` (preload), quy trình "Khi được gọi" và mẫu báo cáo cho cấp trên.
- **`.claude/skills/`**
  - Quy trình: `brainstorm-advisor`, `discover-stack`, `skill-bootstrapper`, `api-contract`, `sync-team`, `qa-gate`, `code-review` (checklist + bảo mật OWASP), `git-workflow` (nhánh, commit theo Task ID, merge nhánh worktree), `release-handover` (changelog, cấu hình, migration, deploy, smoke test, rollback)
  - Lệnh cho User: `/team-kickoff`, `/team-status` (`disable-model-invocation: true`)
  - Stack: `stack-nextjs-react-ts`, `stack-laravel-php`, `stack-nodejs-nestjs-pg`, `stack-python-fastapi`, `stack-flutter-mobile`, `stack-docker-devops`
- **`.claude/hooks/`**
  - `team-status.js` (SessionStart): tóm tắt giai đoạn, câu hỏi đang chờ, task theo trạng thái vào context của PM.
  - `team-sync-reminder.js` (PostToolUse Edit|Write): chỉ nhắc cập nhật `.team/` khi sửa file mang tính hợp đồng (schema, migration, route, API, manifest), mỗi file một lần/phiên.
  - `team-guard.js` (PreToolUse Edit|Write): thực thi quyền sở hữu `.team/` dựa trên `agent_type` (vd Worker không sửa được `04-ARCHITECTURE`, chỉ PM sửa `00`/`01`) và chặn mọi thao tác ghi của `code-reviewer`. Agent ngoài team hoặc khi không có `agent_type` thì không bị chặn.
  - `format-on-edit.js` (PostToolUse Edit|Write): format file vừa sửa bằng **formatter sẵn có của dự án** (Biome, Prettier, Ruff/Black, Pint, `dart format`, `gofmt`, `rustfmt`). Chỉ chạy khi dự án đã cấu hình và đã cài sẵn công cụ đó, không tự cài gì. Bỏ qua `.team/` và `.claude/`. Lỗi format được báo lại cho agent mà không chặn thao tác. Tắt bằng `AGENT_FACTORY_NO_FORMAT=1`.
  - `notify.js` (Notification, chỉ khi `--notify`): thông báo desktop khi Claude chờ bạn.
  - `activity-log.js` (SubagentStart/SubagentStop): ghi nhật ký vào `.team/activity.log`; theo dõi bằng `tail -f .team/activity.log`.
- **`.claude/settings.json`** — `agent: pm`, spawn depth, quyền đọc/ghi + git chỉ đọc, chặn đọc `.env`, và `permissions.ask` cho các thao tác nguy hiểm: `git push`, `reset --hard`, `rebase`, `clean`, xoá nhánh, `rm -rf`, xoá volume Docker, reset/xoá DB (Prisma, Laravel, Alembic, `dropdb`), và mọi lệnh deploy/publish/hạ tầng (`docker push`, `kubectl`, `helm`, `terraform`, `pulumi`, `vercel`, `fly`, `netlify`, `firebase`, `gcloud run/app deploy`, `npm publish`, `gh release create`). Claude Code luôn hỏi bạn trước khi chạy các lệnh này, kể cả khi subagent gọi.
- **`.team/`** — `00-CHARTER` · `01-CLARIFICATIONS` · `02-REQUIREMENTS-BA` · `03-DESIGN-UX` · `04-ARCHITECTURE` · `05-TASK-BOARD` · `06-DECISIONS` (ADR) · `07-KNOWLEDGE` · `08-RELEASE`.
- **`.gitignore`** — thêm `.claude/worktrees/`, `.claude/settings.local.json`, `.team/activity.log`.

## Ngôn ngữ

- Toàn bộ template viết bằng **tiếng Anh**: prompt agent, skill, `CLAUDE.md` và một bộ mẫu `.team/` duy nhất.
  - Tiếng Anh tốn ít token hơn đáng kể so với tiếng Việt có dấu. Mỗi subagent nạp lại prompt và skill preload, nên chênh lệch nhân lên theo số worker song song.
  - Tiếng Anh cũng khớp thuật ngữ của Claude Code và các skill bên ngoài.
- **PM trả lời bằng ngôn ngữ bạn đang viết.**
- **Tài liệu `.team/` viết theo *Working language*** ghi trong `.team/00-PROJECT-CHARTER.md`:
  - Lúc đầu là `(TBD)`. PM tự nhận ngôn ngữ từ tin nhắn của bạn; nếu không chắc hoặc bạn viết lẫn nhiều thứ tiếng, PM hỏi một lần rồi ghi vào charter.
  - Mọi Lead/Worker đọc trường này trước khi viết tài liệu.
  - Hook đầu phiên nhắc PM nếu trường này chưa được đặt.
- Tiêu đề mẫu, code, Task ID và trạng thái task luôn giữ tiếng Anh, để hook và các agent đọc ổn định.

## Skill: tự viết + gói chính thống

| Loại | Nguồn | Ghi chú |
| :--- | :--- | :--- |
| Quy trình (`brainstorm-advisor`, `discover-stack`, `sync-team`, `api-contract`, `qa-gate`, `skill-bootstrapper`, `/team-*`) | Tự viết | Gắn với `.team/` và phân cấp PM → Lead → Worker — không nguồn ngoài nào thay được. |
| `stack-*` | Tự viết | Quy ước tối thiểu của team; với Next.js và Flutter chỉ là bản dự phòng khi chưa cài gói chính thống. |
| Gói chính thống | Registry `templates/.claude/skills/skill-bootstrapper/registry.json` | Ghim theo commit, tải bằng `init-agents skills add`. |

Gói hiện có:

| Gói | Skills | Nguồn (license) |
| :--- | :--- | :--- |
| `nextjs` | vercel-react-best-practices, vercel-composition-patterns, web-design-guidelines, frontend-design | vercel-labs/agent-skills (MIT), anthropics/skills (Apache-2.0) |
| `react-native` | vercel-react-native-skills | vercel-labs/agent-skills (MIT) |
| `flutter` | 7 skill chính thức: architecture, responsive layout, routing, http, widget/integration test, static analysis | flutter/skills (BSD-3) |
| `prisma` | prisma-client-api, prisma-cli, prisma-database-setup | prisma/skills (MIT) |
| `e2e` | playwright-cli, webapp-testing (có script Python) | microsoft/playwright-cli, anthropics/skills (Apache-2.0) |
| `superpowers` *(community)* | verification-before-completion, systematic-debugging, test-driven-development | obra/superpowers (MIT) |

Laravel, NestJS, FastAPI và Docker chưa có nguồn chính thống phù hợp → dùng `stack-*` tự viết.

Nguyên tắc an toàn:

- Gói được **ghim theo commit SHA**, không tự lấy bản mới nhất.
- Skill được chép vào repo của bạn (kèm `LICENSE`), nguồn ghi trong `.claude/.agent-factory.json`.
- CLI cảnh báo skill có file thực thi.
- **Agent không tự cài skill**: `tech-lead` chỉ đề xuất lệnh, PM hỏi bạn, bạn tự chạy.
- Muốn lên phiên bản mới của gói: sửa `ref` trong registry sau khi đã đọc thay đổi, rồi chạy `skills add <gói> --force`.

Bạn cũng có thể dùng [skills.sh](https://skills.sh) (`npx skills add owner/repo`). Lưu ý:

- skills.sh chỉ chạy audit tự động và không đảm bảo an toàn.
- CLI đó gửi telemetry; tắt bằng `DISABLE_TELEMETRY=1`.

## Chạy song song: worktree & agent view

**Worker trong worktree (`--worktree`)** — theo [docs worktrees](https://code.claude.com/docs/en/worktrees):

- Mỗi `be-dev`/`fe-dev` làm việc trong `.claude/worktrees/<tên>/` trên nhánh riêng; Lead review rồi merge.
- `worktree.baseRef: "head"` để worktree tách từ HEAD hiện tại thay vì nhánh mặc định trên remote. Thay đổi **chưa commit** (kể cả `.team/`) không có trong worktree → Lead commit trước khi giao việc.
- Subagent trong worktree không nạp `CLAUDE.md` của worktree — vì vậy quy tắc quan trọng đã được nhúng thẳng vào prompt của từng agent.
- File bị gitignore cần cho Worker (vd `.env`) liệt kê trong `.worktreeinclude` ở gốc dự án.
- Cần git repo; không có git thì Claude Code bỏ qua isolation.

**Agent view (`claude agents`)** — theo [docs agent view](https://code.claude.com/docs/en/agent-view):

- Chạy nhiều phiên PM nền cho các tính năng độc lập: `claude --bg "Triển khai tính năng X theo .team/"`.
- Mỗi phiên nền tự chuyển vào worktree riêng trước khi sửa file, nên mỗi phiên có bản `.team/` riêng → mỗi phiên nên làm một tính năng tách biệt, merge `.team/` khi gộp nhánh. Tắt bằng `"worktree": { "bgIsolation": "none" }`.
- Đặt model/effort cho phiên: `claude --bg --model opus "<prompt>"` hoặc gõ `/model`, `/effort`, `/fast` trong ô dispatch của agent view.

**Agent teams** (thử nghiệm, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`) cho phép các teammate nhắn trực tiếp cho nhau; kit này dùng subagent vì cần phân cấp chặt và teammate không thể tạo teammate lồng.

## Tích hợp tuỳ chọn

- **Advisor:** `init-agents --advisor opus` hoặc `/advisor opus` trong phiên. Advisor phải mạnh ngang hoặc hơn model chính (vd PM chạy opus thì advisor là `opus` hoặc `fable`), nếu không sẽ bị bỏ qua im lặng. Không dùng được trên Bedrock / Foundry.
- **TypeSafe Jev** ([docs](https://docs.typesafe.ai/introduction/coding-agents)): model trả lời có cấu trúc (choice/score/true-false) — phù hợp cho routing hoặc chấm điểm theo rubric *trong code ứng dụng*, không thay model của Claude Code. Cài skill:

  ```bash
  claude plugin marketplace add typesafe-ai/skills
  ```

  ```bash
  claude plugin install typesafe@typesafe-ai
  ```

## Phát triển & phát hành

Chạy CLI từ source trên máy:

```bash
npm link
```

```bash
npm test
```

Test kiểm tra frontmatter mọi template, registry, init/update/dry-run/merge, Working language, devops/notify, format hook, `skills add` (với git repo cục bộ giả lập), doctor và các hook.

### Phát hành lên npm (từ máy)

Đăng nhập npm (chỉ cần làm một lần):

```bash
npm login
```

Xem trước những file sẽ được đóng gói. Chỉ có `bin/`, `templates/`, `README.md` và `package.json`:

```bash
npm pack --dry-run
```

Tăng version: lệnh này sửa `package.json`, tạo commit và tag `vX.Y.Z`. Dùng `minor` hoặc `major` khi cần:

```bash
npm version patch
```

Publish. `prepublishOnly` tự chạy `npm test` trước và dừng nếu test lỗi; `publishConfig.access` đã đặt `public` cho package scoped. Nếu tài khoản bật 2FA, npm sẽ hỏi mã OTP:

```bash
npm publish
```

Đẩy commit và tag lên GitHub:

```bash
git push --follow-tags
```

Kiểm tra bản vừa phát hành:

```bash
npm view @mrt98dev/claude-agent-factory version
```
