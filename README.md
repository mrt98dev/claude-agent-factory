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

Lúc cài chưa có skill tech stack nào; skill được tự cài sau khi team chốt stack (xem *Skill*). Các tuỳ chọn hay dùng có ở mục *Lệnh & tuỳ chọn CLI*; ví dụ thêm DevOps và dùng profile tiết kiệm:

```bash
npx @mrt98dev/claude-agent-factory@latest --with-devops --profile budget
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

### 4. Dashboard: xem các agent trao đổi và chat với PM

```bash
npx @mrt98dev/claude-agent-factory@latest ui
```

Lệnh này mở `http://localhost:4317` (chỉ trên máy bạn, không gửi dữ liệu đi đâu). Dashboard có:

- **Team:** sơ đồ PM → Lead → Worker. Agent đang làm việc sẽ nhấp nháy; mỗi agent hiện model, số task và token đã dùng.
- **Conversation:** dòng thời gian các brief (cấp trên → cấp dưới) và báo cáo (cấp dưới → cấp trên), cùng tin nhắn giữa bạn và PM. Có thể lọc theo agent, bấm để xem toàn văn.
- **Chat with PM:** gõ trực tiếp cho PM ngay trên trang.
  - Dashboard chạy lệnh `claude` trên máy bạn ở chế độ headless (`claude -p --agent pm`), nên dùng đúng tài khoản/API key mà Claude Code của bạn đang dùng.
  - Khi một agent cần quyền (vd chạy `npm test`), trang hiện thẻ **Allow / Deny** để bạn duyệt.
  - Muốn chuyển sang terminal giữa chừng, chạy lệnh `claude --resume <id>` hiện trên header.
- **Tasks:** bảng task theo trạng thái.

Tuỳ chọn:
- `--port <n>`: đổi cổng.
- `--no-open`: không tự mở trình duyệt.
- `--no-chat`: chỉ xem, không chat; vẫn chat với PM trong terminal và dashboard cập nhật trực tiếp.

Bạn có thể vừa chat trong terminal (`claude`) vừa để dashboard mở bên cạnh. Mọi thứ đều hiện lên vì dữ liệu đến từ hook ghi vào `.team/activity.jsonl`, không phụ thuộc bạn chat ở đâu.

Trong Claude CLI còn có **status line** ngay dưới ô nhập, cập nhật liên tục, ví dụ:

```
🏭 be-lead → be-dev×2 · fe-lead │ Review 2 · In Progress 1 │ ❓1 waiting │ ctx 37%
```

Nếu bạn đã có status line riêng trong `~/.claude/settings.json`, CLI sẽ không ghi đè. Tắt bằng `--no-statusline`.

Lưu ý:
- Lần đầu cần đăng nhập Claude Code (chạy `claude` một lần) thì ô chat mới hoạt động.
- Token theo agent được đọc từ transcript cục bộ của Claude Code. Định dạng transcript có thể đổi giữa các phiên bản, nên con số chỉ mang tính tham khảo.
- Chính sách của Anthropic không cho sản phẩm bên thứ ba cung cấp đăng nhập claude.ai cho người khác. Dashboard chỉ dùng Claude Code của chính bạn trên máy bạn; nếu triển khai cho người khác dùng, hãy dùng API key.

### 5. Kiểm tra, thêm skill, cập nhật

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
| `init-agents skills add <gói...>` | Cài gói skill: gói của team (kèm kit) hoặc gói chính thống (GitHub, ghim commit). `--detect` cài gói khớp code hiện có. |
| `init-agents skills add <owner/repo@skill>` | Cài skill tìm được trên skills.sh (ghim commit lúc cài). Tự cài khi có ≥ 1.000 lượt cài và (không chứa file thực thi, hoặc từ nguồn uy tín); trường hợp khác dùng `skills add-any` (cần bạn duyệt). |
| `init-agents ui` | Mở dashboard: sơ đồ team, hội thoại giữa các agent, task, token, chat với PM. |

| Tuỳ chọn | Mô tả |
| :--- | :--- |
| `--stack nextjs,prisma` | Đã biết stack từ trước thì cài luôn skill cho stack đó. Mặc định không cài skill stack nào cho tới khi team chốt stack. |
| `--no-official-skills` | Không tải `find-skills` từ GitHub lúc cài. |
| `--dir <path>` | Thư mục dự án (thay cho tham số vị trí). |
| `--only agents,skills` | Chỉ cài một số phần: `agents, skills, hooks, settings, team, claude-md`. |
| `--profile balanced\|quality\|budget` | Khoảng model được phép khi chọn model theo độ khó (xem *Chọn model theo độ khó*). |
| `--worktree` | `be-dev`, `fe-dev` chạy trong git worktree riêng (`isolation: worktree`) + `worktree.baseRef: "head"`. |
| `--advisor opus` | Bật [Advisor](https://code.claude.com/docs/en/advisor) (`advisorModel`). |
| `--with-devops` | Thêm `devops-lead` (CI/CD, môi trường, release). Bật sau được bằng `init-agents update --with-devops`. |
| `--no-gitnexus` | **Không** cài code graph [GitNexus](https://github.com/abhigyanpatwari/GitNexus). Mặc định **có** cài; agent tự dùng khi cần (xem *Code graph*). **Giấy phép PolyForm Noncommercial.** |
| `--no-statusline` | Không cài status line của team trong Claude CLI. |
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

### Chọn model theo độ khó của từng việc

Agent **không cố định một model**. Mỗi lần giao việc, cấp trên (PM hoặc Lead) chấm độ khó theo skill `model-routing` rồi truyền `model` cho lần gọi đó. Theo docs, model truyền theo từng lần gọi được ưu tiên hơn model khai báo trong file agent.

| Mức | Khi nào | Ví dụ |
| :--- | :--- | :--- |
| **haiku** (nhẹ) | Việc máy móc, rõ ràng, ít rủi ro, có sẵn mẫu để làm theo | Đổi tên, sửa text/i18n, CRUD giống module có sẵn, viết test từ case cho sẵn, tóm tắt trạng thái |
| **sonnet** (vừa) | Tính năng hoặc fix bình thường trong khuôn mẫu đã biết | Màn hình/component, endpoint theo contract, sửa bug đã rõ nguyên nhân |
| **opus** (nặng) | Mơ hồ, nhiều module, rủi ro cao | Thiết kế kiến trúc/contract, tổng hợp stack, bug chưa rõ nguyên nhân, auth/thanh toán, migration dữ liệu, review diff rủi ro |

- **Cách chấm nhanh:** đếm số điều kiện đúng trong năm điều: yêu cầu chưa rõ · nhiều file/module · ảnh hưởng bảo mật/tiền/dữ liệu · không có mẫu sẵn · khó kiểm thử. 0 điểm → haiku, 1–2 → sonnet, từ 3 trở lên → opus.
- **Nâng cấp khi thất bại:** Worker dùng model nhỏ mà bị `Blocked`, trượt cùng một test hai lần, hoặc báo cáo có dấu hiệu đoán mò, thì Lead giao lại đúng việc đó cho model cao hơn một bậc.
- **Ghi lại:** model đã chọn được ghi vào cột **Model** trên task board (vd `haiku→sonnet` sau khi nâng cấp) và hiện trên dashboard cạnh từng brief.
- `model:` trong file agent chỉ là **mặc định** khi cấp trên không truyền model.

`--profile` đặt **khoảng model được phép**. Claude Code **thực thi** khoảng này qua quy tắc `permissions.deny`, ví dụ `Agent(model:opus)`, nên agent không thể vượt trần:

| Profile | Sàn – trần | Bị chặn |
| :--- | :--- | :--- |
| `balanced` (mặc định) | haiku – opus | `fable` |
| `quality` | sonnet – opus | `haiku`, `fable` |
| `budget` | haiku – sonnet | `opus`, `fable` |

Lưu ý:
- Model của PM là model của phiên chính, không qua lệnh gọi Agent, nên không bị khoảng này giới hạn. Đổi bằng `/model` trong phiên hoặc `model:` trong `pm.md`.
- Đổi profile sau này: `npx @mrt98dev/claude-agent-factory@latest update --profile budget`. Quy tắc cũ được thay, không cộng dồn.

## Thành phần được cài

- **`.claude/agents/`** — 11 agent (12 khi bật `--with-devops`), mỗi agent có `model`, `effort`, `color`, `skills` (preload), quy trình "Khi được gọi" và mẫu báo cáo cho cấp trên.
- **`.claude/skills/`**
  - Quy trình: `model-routing` (chọn model theo độ khó), `brainstorm-advisor`, `discover-stack`, `skill-bootstrapper`, `api-contract`, `sync-team`, `qa-gate`, `code-review` (checklist + bảo mật OWASP), `git-workflow` (nhánh, commit theo Task ID, merge nhánh worktree), `release-handover` (changelog, cấu hình, migration, deploy, smoke test, rollback)
  - Lệnh cho User: `/team-kickoff`, `/team-quick`, `/team-status` (`disable-model-invocation: true`)
  - Stack: `stack-nextjs-react-ts`, `stack-laravel-php`, `stack-nodejs-nestjs-pg`, `stack-python-fastapi`, `stack-flutter-mobile`, `stack-docker-devops`
- **`.claude/hooks/`**
  - `team-status.js` (SessionStart): tóm tắt giai đoạn, câu hỏi đang chờ, task theo trạng thái vào context của PM.
  - `team-sync-reminder.js` (PostToolUse Edit|Write): chỉ nhắc cập nhật `.team/` khi sửa file mang tính hợp đồng (schema, migration, route, API, manifest), mỗi file một lần/phiên.
  - `team-guard.js` (PreToolUse Edit|Write): thực thi quyền sở hữu `.team/` dựa trên `agent_type` (vd Worker không sửa được `04-ARCHITECTURE`, chỉ PM sửa `00`/`01`) và chặn mọi thao tác ghi của `code-reviewer`. Agent ngoài team hoặc khi không có `agent_type` thì không bị chặn.
  - `format-on-edit.js` (PostToolUse Edit|Write): format file vừa sửa bằng **formatter sẵn có của dự án** (Biome, Prettier, Ruff/Black, Pint, `dart format`, `gofmt`, `rustfmt`). Chỉ chạy khi dự án đã cấu hình và đã cài sẵn công cụ đó, không tự cài gì. Bỏ qua `.team/` và `.claude/`. Lỗi format được báo lại cho agent mà không chặn thao tác. Tắt bằng `AGENT_FACTORY_NO_FORMAT=1`.
  - `notify.js` (Notification, chỉ khi `--notify`): thông báo desktop khi Claude chờ bạn.
  - `activity-log.js` (UserPromptSubmit, PreToolUse/PostToolUse `Agent`, SubagentStart/Stop, Stop): ghi mọi tin nhắn User ↔ PM, brief và báo cáo giữa các agent vào `.team/activity.jsonl` (dashboard đọc file này) và `.team/activity.log` (theo dõi bằng `tail -f`). Không in gì vào context, nên không tốn token của model.
  - `statusline.js` (statusLine): dòng trạng thái của team trong Claude CLI.
  - `doc-history.js` (Pre/PostToolUse Edit|Write): lưu bản cũ của tài liệu `.team/` trước khi sửa, ghi sự kiện, nhắc tăng version và ghi `CHANGELOG.md` (xem *Lịch sử tài liệu*).
- **`.claude/settings.json`** — `agent: pm`, spawn depth, quyền đọc/ghi + git chỉ đọc, chặn đọc `.env`, và `permissions.ask` cho các thao tác nguy hiểm: `git push`, `reset --hard`, `rebase`, `clean`, xoá nhánh, `rm -rf`, xoá volume Docker, reset/xoá DB (Prisma, Laravel, Alembic, `dropdb`), và mọi lệnh deploy/publish/hạ tầng (`docker push`, `kubectl`, `helm`, `terraform`, `pulumi`, `vercel`, `fly`, `netlify`, `firebase`, `gcloud run/app deploy`, `npm publish`, `gh release create`). Claude Code luôn hỏi bạn trước khi chạy các lệnh này, kể cả khi subagent gọi.
- **`.team/`** — `CHANGELOG.md` · `00-CHARTER` · `01-CLARIFICATIONS` · `02-REQUIREMENTS-BA` · `03-DESIGN-UX` · `04-ARCHITECTURE` · `05-TASK-BOARD` · `06-DECISIONS` (ADR) · `07-KNOWLEDGE` · `08-RELEASE`.
- **`.gitignore`** — thêm `.claude/worktrees/`, `.claude/settings.local.json`, `.team/activity.log`, `.team/activity.jsonl`, `.team/history/`.

## Lịch sử tài liệu

Tài liệu `.team/` không bị sửa đè âm thầm; mỗi thay đổi đều biết được **ai sửa, sửa gì, khi nào, vì sao**:

- **Version trong từng tài liệu** (00, 01, 02, 03, 04, 06, 08): dòng đầu `> **Version:** 1.3 · **Updated:** 2026-12-02 · **By:** tech-lead`.
  - Sửa thường thì tăng số phụ: `1.2 → 1.3`.
  - Đổi phạm vi, stack, contract API/dữ liệu hoặc tiêu chí nghiệm thu thì tăng số chính: `1.3 → 2.0`.
- **`.team/CHANGELOG.md`:** mỗi lần sửa thêm một dòng **lên đầu bảng**: ngày · tài liệu · version · ai sửa · sửa gì và vì sao · mã Task/câu hỏi/ADR liên quan.
- **Bản cũ được lưu tự động** vào `.team/history/<tài-liệu>/v<version>__<thời-điểm>__<agent>.md`. Hook làm việc này nên không phụ thuộc agent có nhớ hay không. Nhiều lần sửa liền nhau của cùng một agent chỉ lưu một bản.
- **Hook nhắc ngay** nếu agent sửa nội dung mà quên tăng version hoặc quên ghi `CHANGELOG.md`. Agent không được sửa `.team/history/`.
- **Dashboard** hiện từng lần sửa trong dòng thời gian, ví dụ `tech-lead updated 04-ARCHITECTURE.md v1.2 → v1.3`, và cảnh báo nếu version chưa được tăng.
- Task board (`05`) và ghi chú (`07`) thay đổi liên tục nên không đánh version; lịch sử của chúng nằm trong git.

Tài liệu chính vẫn chỉ chứa nội dung hiện hành, lịch sử nằm ở file riêng, nên agent đọc tài liệu không tốn thêm token. `.team/history/` được gitignore vì là bản sao lưu cục bộ; `CHANGELOG.md` và các tài liệu thì commit cùng code như bình thường.

## Tối ưu token

Phần cố định mỗi lần gọi agent (prompt + skill nạp sẵn + `CLAUDE.md`): Worker khoảng 0.7–0.85k token, Lead khoảng 2.2–3k, PM khoảng 3.4k. Nhưng phần tốn nhiều nhất khi chạy thật là đọc tài liệu và các báo cáo dồn vào context của PM, nên kit áp dụng các quy tắc sau (mục *Context budget* trong `CLAUDE.md`):

- **Đọc hẹp:** mỗi role chỉ đọc file/mục cần; tìm theo Task ID/heading bằng Grep thay vì đọc cả file; không đọc lại những gì brief đã trích.
- **Brief kèm trích đoạn:** người giao việc dán sẵn đoạn contract, acceptance criteria và danh sách file.
- **Báo cáo ngắn:** Lead ≤ 250 từ, Worker ≤ 200 từ, chi tiết ghi ra file. Mọi báo cáo đều dồn vào context của PM (model đắt nhất, sống suốt dự án).
- **`.team/` gọn:** task `Done` được chuyển sang `.team/archive/` khi quá ~30 dòng.
- **Làn nhanh `/team-quick <thay đổi>`:** việc nhỏ (≤ ~3 file, không đổi contract/schema/dependency) chỉ đi qua một Lead và một lượt QA nhanh.
- **Worker và `code-reviewer` không nạp `CLAUDE.md`** (`omitClaudeMd: true`); các quy tắc cần thiết được nhúng thẳng vào prompt của chúng. Skill ít dùng được gọi khi cần thay vì nạp sẵn.
- **Đo trước khi tối ưu:** dashboard hiện token theo từng agent. Profile `budget` chuyển Worker sang haiku.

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

## Skill

### Nguyên tắc: chốt stack xong mới cài

Lúc khởi tạo **không cài skill tech stack nào**, chỉ cài các skill quy trình của team và `find-skills`. Lý do: mô tả của mọi skill đã cài đều được nạp vào context của **mọi agent**, nên skill cho stack không dùng tới chỉ làm tốn token.

Luồng tự động, bạn không phải gõ lệnh:

1. **Giai đoạn 0:** các Lead khảo sát code hoặc đề xuất stack. Bạn **chốt** phương án, hoặc xác nhận stack đang có.
2. PM giao `tech-lead` chạy `skill-bootstrapper`, và **`tech-lead` tự cài**:
   - **Gói trong registry** cho stack đã chốt, ví dụ Next.js + Prisma + Playwright → `nextjs prisma e2e`; dự án có sẵn code thì dùng `skills add --detect`.
   - Phần registry chưa có: **tìm trên skills.sh bằng `find-skills`** (`npx skills find …`). Agent chọn skill phù hợp **có nhiều lượt cài nhất**, đọc `SKILL.md` rồi tự cài, không phụ thuộc skill đó do tổ chức nào làm.
3. PM báo bạn một dòng: đã cài những skill nào.
4. Về sau, khi một task cần kiến thức chưa có skill (thư viện mới, mảng mới), cũng đi đúng luồng trên.

Gói trong registry:

| Gói | Nội dung | Nguồn |
| :--- | :--- | :--- |
| `find-skills` *(luôn cài)* | Tìm skill trên skills.sh | vercel-labs/skills (MIT) |
| `nextjs` | vercel-react-best-practices, vercel-composition-patterns, web-design-guidelines, frontend-design | vercel-labs/agent-skills (MIT), anthropics/skills (Apache-2.0) |
| `react-native` | vercel-react-native-skills | vercel-labs/agent-skills |
| `flutter` | 7 skill chính thức (architecture, responsive, routing, http, widget/integration test, static analysis) | flutter/skills (BSD-3) |
| `prisma` | prisma-client-api, prisma-cli, prisma-database-setup | prisma/skills (MIT) |
| `e2e` | playwright-cli, webapp-testing (có script Python) | microsoft/playwright-cli, anthropics/skills |
| `nestjs`, `laravel`, `fastapi`, `docker` | Quy ước stack của team | Kèm theo kit (không cần mạng) |
| `superpowers` *(community)* | verification-before-completion, systematic-debugging, TDD | obra/superpowers (MIT); chỉ cài khi gọi đúng tên |

### An toàn khi tự cài

- **Tự cài ngay:**
  - gói trong registry (đã ghim commit);
  - skill tìm trên skills.sh có **≥ 1.000 lượt cài**, và hoặc **không chứa file thực thi**, hoặc **đến từ nguồn uy tín** (`autoInstall.trustedOwners` trong registry: anthropics, vercel-labs, microsoft, github, google, openai, flutter, prisma, supabase, stripe, cloudflare, …). CLI tự tra số lượt cài qua API công khai của skills.sh (cùng nguồn với `npx skills find`). Skill được **ghim vào commit hiện tại lúc cài**; nguồn và số lượt cài được ghi vào `.claude/.agent-factory.json`.
- **Cần bạn duyệt:** skill ít lượt cài, không tìm thấy trên skills.sh, hoặc có file thực thi (`.sh`, `.py`, `.js`, …) mà **không** đến từ nguồn uy tín. CLI từ chối và in lệnh `skills add-any <owner/repo@skill>`; lệnh đó đặt "ask" nên Claude Code hỏi bạn trước khi chạy.
  - Vì sao skill có script từ nguồn khác vẫn bị chặn dù phổ biến: số lượt cài chỉ phản ánh độ phổ biến, không đảm bảo an toàn. Trên skills.sh, một số skill rất phổ biến vẫn bị audit đánh giá rủi ro High/Critical, và file thực thi là đường dẫn rủi ro thật sự. Với nguồn uy tín, skill có script được tự cài nhưng CLI vẫn liệt kê các file thực thi để bạn biết.
- Đổi ngưỡng hoặc danh sách nguồn uy tín: sửa `autoInstall.minInstalls` / `autoInstall.trustedOwners` trong `registry.json`, hoặc thêm `--min-installs <n>` khi chạy lệnh.
- Agent dùng CLI của kit, không dùng `npx skills add` (không ghim phiên bản, có thể cài toàn cục). Lệnh đó vẫn đặt "ask", và cấm `-g`/`-y` dù `find-skills` có gợi ý.
- CLI giữ `LICENSE` của nguồn.
- Muốn tự cài tay: `npx @mrt98dev/claude-agent-factory@latest skills` để xem gói, `skills add <gói>`, `skills add --detect`, hoặc `skills add <owner/repo@skill>`.

> **Lưu ý khi phát hành:** agent chạy CLI qua `npx -y @mrt98dev/claude-agent-factory@latest`, nên tính năng tự cài chỉ hoạt động sau khi bạn **publish phiên bản mới** lên npm. Bản 1.0.0 hiện có chưa có các lệnh này.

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

## Code graph (GitNexus, cài mặc định)

GitNexus được **cài mặc định**. Không muốn dùng thì cài kèm `--no-gitnexus`; với dự án đã cài, chạy `update --no-gitnexus` để tắt cho các lần cập nhật sau:

```bash
npx @mrt98dev/claude-agent-factory@latest --no-gitnexus
```

> ⚠️ GitNexus dùng giấy phép **PolyForm Noncommercial 1.0.0**: miễn phí cho mục đích phi thương mại, dùng thương mại cần mua license riêng từ tác giả. Nếu dùng kit cho dự án của công ty, hãy kiểm tra điều khoản hoặc cài với `--no-gitnexus`. CLI in nhắc nhở này mỗi lần cài.
>
> GitNexus cần Node `^22.18` hoặc `≥24.11`. Với Node cũ hơn, server MCP không khởi động được: agent tự quay về Grep/Read, các phần khác của kit vẫn chạy bình thường.

GitNexus phân tích code thành đồ thị gồm lời gọi hàm, import, phụ thuộc và luồng thực thi, rồi cho agent truy vấn qua MCP để trả lời câu hỏi "sửa chỗ này thì ảnh hưởng tới đâu?".

**Những gì kit cài thêm:**
- Server `gitnexus` (ghim bản `1.6.12`) trong `.mcp.json`. Lần đầu mở `claude`, Claude Code sẽ hỏi bạn có tin server này không.
- Tool chỉ đọc (`query`, `context`, `impact`, `trace`, `detect_changes`, `list_repos`) **chỉ cấp cho `tech-lead`, `code-reviewer`, `be-lead`, `fe-lead`**. Worker không có, nên không tốn thêm token. Tool `rename` (sửa nhiều file) bị chặn.
- Skill `code-graph` và các quy tắc **tự động kích hoạt khi cần**:
  - **Review:** diff chạm hơn ~3 file, nhiều module, hàm dùng chung, API export hoặc schema → `code-reviewer` chạy `detect_changes` rồi `impact` trước checklist. Mỗi chỗ gọi bị ảnh hưởng mà chưa được sửa hoặc chưa có test được tính ít nhất là lỗi **Major**.
  - **Trước khi đổi code dùng chung:** `be-lead`/`fe-lead` chạy `impact` và đưa danh sách chỗ gọi bị ảnh hưởng vào brief và cột *Expected files*.
  - **Khảo sát repo lớn** (khoảng 300 file mã nguồn trở lên, hoặc monorepo): `tech-lead` dùng `query` và danh sách luồng thực thi thay vì đọc từng thư mục.
  - **Debug xuyên module:** dùng `trace`/`context`.
  - Việc nhỏ (sửa một file, đổi text, cấu hình) **không** dùng code graph.
- Hook đầu phiên báo index **chưa có / đã cũ / mới nhất**. Khi cần, `tech-lead` tự tạo lại index ở thư mục gốc dự án.
- `.gitnexus/` được thêm vào `.gitignore`.

Lưu ý:
- **Luôn tạo index bằng lệnh của kit:**
  ```bash
  npx -y gitnexus@1.6.12 analyze --skip-agents-md --skip-skills
  ```
  Chạy `analyze` mặc định thì GitNexus sẽ tự tạo `AGENTS.md`/`CLAUDE.md`, cài skill riêng và đăng ký hook tự chèn ngữ cảnh vào mọi grep/bash (tốn token cho cả Worker). `doctor` sẽ cảnh báo nếu phát hiện những thứ này.
- Index phản ánh lần `analyze` gần nhất; code chưa commit và các worktree của Worker không có trong đó.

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

Test kiểm tra frontmatter mọi template, registry, init/update/dry-run/merge, Working language, devops/notify, format hook, statusline, dashboard (API, chặn Host lạ/thiếu token, chuyển quyết định permission), chat PM với `claude` giả lập, `skills add` (với git repo cục bộ giả lập), doctor và các hook.

### Phát hành lên npm (từ máy)

Đăng nhập npm (chỉ cần làm một lần):

```bash
npm login
```

Xem trước những file sẽ được đóng gói. Chỉ có `bin/`, `templates/`, `ui/`, `README.md` và `package.json`:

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
