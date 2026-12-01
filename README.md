# Claude Agent Factory (v2.0.0)

Bộ công cụ khởi tạo **Nhà máy Agent phân cấp (PM → Lead → Worker)** cho **Claude Code**. Khi chạy `claude` tại dự án, phiên làm việc mặc định là **Agent PM**; PM khảo sát codebase hoặc brainstorm đề xuất Tech Stack, rồi điều phối 6 Team Lead, các Lead tự nhân bản Worker chạy song song. Toàn team dùng chung bộ **Core Skills** và thư mục **`.team/`** làm nguồn sự thật duy nhất.

## Cài đặt nhanh

```bash
npx github:<username>/claude-agent-factory
```

Hoặc cài lệnh toàn cục từ thư mục package:

```bash
npm link
```

```bash
init-agents
```

Sau đó mở phiên với PM:

```bash
claude
```

Trong phiên, gõ `/team-kickoff <ý tưởng>` để bắt đầu hoặc `/team-status` để xem tình trạng.

## Lệnh & tuỳ chọn CLI

| Lệnh | Mô tả |
| :--- | :--- |
| `init-agents [dir]` | Cài template. File đã tồn tại được bỏ qua; `settings.json` và `CLAUDE.md` có sẵn được **gộp** thay vì bỏ qua. |
| `init-agents update [dir]` | Cập nhật lên phiên bản mới: ghi đè file bạn chưa sửa (so hash trong `.claude/.agent-factory.json`), file đã sửa ghi thành `*.new`. Không bao giờ đụng `.team/`. |
| `init-agents doctor [dir]` | Kiểm tra frontmatter, settings, hook, skill preload, git repo. |
| `init-agents list` | Liệt kê agents, skills, stack, profiles. |

| Tuỳ chọn | Mô tả |
| :--- | :--- |
| `--stack nextjs,fastapi` | Chỉ cài skill stack khớp (`none` để bỏ hết). |
| `--only agents,skills` | Chỉ cài một số phần: `agents, skills, hooks, settings, team, claude-md`. |
| `--profile balanced\|quality\|budget` | Model theo vai trò (xem bảng dưới). |
| `--worktree` | `be-dev`, `fe-dev` chạy trong git worktree riêng (`isolation: worktree`) + `worktree.baseRef: "head"`. |
| `--advisor opus` | Bật [Advisor](https://code.claude.com/docs/en/advisor) (`advisorModel`). |
| `--force` | Ghi đè file template (trừ `.team/`; `CLAUDE.md` chỉ thay khối giữa marker). |
| `--dry-run` | In kế hoạch, không ghi file. |

## Kiến trúc

```
User ⇄ pm (main thread, "agent": "pm")
        ├─ ba-lead · design-lead · tech-lead
        ├─ be-lead ─→ be-dev × N (song song)
        ├─ fe-lead ─→ fe-dev × N (song song)
        └─ qa-lead ─→ qa-tester × N
```

Cơ chế thực thi phân cấp (theo [docs subagents](https://code.claude.com/docs/en/sub-agents)):

- **PM** là main-thread agent nên `tools: Agent(ba-lead, …)` được Claude Code **thực thi** — PM chỉ gọi được 6 Lead.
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

Alias `fable | opus | sonnet | haiku` tự trỏ tới model mới nhất của họ đó ([danh sách model](https://platform.claude.com/docs/en/models/overview)). Có thể đổi `model:`/`effort:` trực tiếp trong `.claude/agents/*.md`, hoặc ép mọi subagent dùng một model qua env `CLAUDE_CODE_SUBAGENT_MODEL`. Lưu ý: docs ghi subagent lồng nhau chạy trên model của subagent cha — nếu thấy Worker dùng model của Lead thì đó là hành vi của Claude Code, không phải lỗi template.

## Thành phần được cài

- **`.claude/agents/`** — 10 agent, mỗi agent có `model`, `effort`, `color`, `skills` (preload), quy trình "Khi được gọi" và mẫu báo cáo cho cấp trên.
- **`.claude/skills/`**
  - Quy trình: `brainstorm-advisor`, `discover-stack`, `skill-bootstrapper`, `api-contract`, `sync-team`, `qa-gate`
  - Lệnh cho User: `/team-kickoff`, `/team-status` (`disable-model-invocation: true`)
  - Stack: `stack-nextjs-react-ts`, `stack-laravel-php`, `stack-nodejs-nestjs-pg`, `stack-python-fastapi`, `stack-flutter-mobile`, `stack-docker-devops`
- **`.claude/hooks/`**
  - `team-status.js` (SessionStart): tóm tắt giai đoạn, câu hỏi đang chờ, task theo trạng thái vào context của PM.
  - `team-sync-reminder.js` (PostToolUse Edit|Write): chỉ nhắc cập nhật `.team/` khi sửa file mang tính hợp đồng (schema, migration, route, API, manifest), mỗi file một lần/phiên.
- **`.claude/settings.json`** — `agent: pm`, spawn depth, quyền đọc/ghi + git chỉ đọc, chặn đọc `.env`.
- **`.team/`** — `00-CHARTER` · `01-CLARIFICATIONS` · `02-REQUIREMENTS-BA` · `03-DESIGN-UX` · `04-ARCHITECTURE` · `05-TASK-BOARD` · `06-DECISIONS` (ADR) · `07-KNOWLEDGE`.
- **`.gitignore`** — thêm `.claude/worktrees/`, `.claude/settings.local.json`.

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

## Phát triển

```bash
npm test
```

Test kiểm tra frontmatter mọi template, init/update/dry-run/merge, doctor và hai hook.
