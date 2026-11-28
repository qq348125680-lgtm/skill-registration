# 枣庄技师学院职业技能等级认定报名工作台 V2.2

**试运行版：仅用合成数据进行测试，尚未通过真实 Supabase、学校正式上报平台和 Office 打印验收。** 旧版本部署说明仅供追溯，见 CHANGELOG.md，不要混用。

## 一次性部署（全新独立测试项目）
1. 在 Supabase 创建独立测试项目；不要在原智慧班级管理项目执行脚本。SQL Editor 仅执行一次 `initialize-fresh.sql`，它已经包含历史迁移。已有 V1.6–1.8 测试项目无需执行新迁移。
2. 在 Authentication 中开启匿名登录；禁止不必要的邮箱自主注册。为老师创建邮箱密码账户，确认后通过 SQL Editor 将其 UUID 绑定为 `skill_members` 的 teacher（实际班级名称）。核对 `setup.sql` 里的字段结构。不要给学生共用教师账户。
3. 创建 Cloudflare Turnstile 站点，域名配置为最终 GitHub Pages 域名。在 Supabase Auth 的 Bot and Abuse Protection 配置 Turnstile secret 并开启验证及合理限流。secret 永远不进入网页或 GitHub。
4. 在 `config.js` 填入独立项目 URL、公开 publishable/anon key 和 Turnstile 公开 site key。拒绝 secret/service_role。未配置时页面会阻止初始化。
5. 创建独立 GitHub 仓库 `skill-registration`，上传解压后目录内的源码。**不要上传真实花名册、学生照片、报名码、导出文件或任何服务端密钥。** 学校原始模板可能含示例个人资料，上传前也须核查、脱敏。Settings → Pages → Deploy from a branch → main / root。已有仓库不要覆盖。
6. 从 Pages 链接打开，使用两名虚拟学生和教师账户走完整流程。班主任导入姓名和学籍号 → 设置班级参数 → 生成专属码 → 分别私发 → 学生填报 → 审核、退回、缴费及锁定 → 导出核对。验证旧设备在恢复码兑换后不能继续访问。

## V2.2 更新
- SheetJS 未加载时，附件5独立下载和整班ZIP均自动生成真实 `.xlsx` 备用核对稿，不伪装成 `.xls`。包含17列、编码字典，所有值以文本单元格保存；不是原版模板，不可直接正式上报。
- 原始 `.xls` 输出路径继续保留，依赖 SheetJS。环境不能下载该依赖，仍未通过真实旧版 XLS 写入测试。若 SheetJS 已加载但原模板解析或数据校验失败，明确报错而非静默切换格式。
- 本地打包 JSZip，减少一个外部 CDN 依赖；Supabase、SheetJS、Turnstile 仍依赖网络。花名册Excel导入仍需要 SheetJS。
- 34人测试实际生成 XLSX，校验27条报名记录、17字段、民族代码、身份证和电话文本、字典及ZIP内容。并非学校正式上报验收。
- 未修改数据库，无新增迁移。GitHub 与独立 Supabase 项目尚未部署。

## V2.1 更新（历史）
- 整班 ZIP 新增内部核对 CSV 和人数费用核对 TXT，包含免申报、未提交、待审核状态；应缴与已缴分开统计。
- 附件5独立17列映射函数，身份证、电话与民族代码保留文本。实际 XLS 写入尚未验收，仍为核对稿。
- `python tests/bundle-export.py` 使用34人合成花名册实际生成 ZIP 和 Word，验证27份考评表、27张照片、3份班级汇总、2份告知书及费用差额。该测试刻意模拟 XLS 二进制写入，绝不用于正式上报。
- 未新增数据库迁移。仍需独立 GitHub 仓库及 Supabase 测试项目；现有班级系统未修改。

## V2.0 更新
- 实际 Chromium + JSZip 生成附件2/3/4，并用 LibreOffice 渲染检查。附件2、4修复字体与表格排版，保留原文和字段；附件3保持原模板。合成样本各为1页 A4。并未验证 Microsoft Word / WPS 实际打印。
- 附件2整班打包人数按班级计算；打印说明明确每页显示同一全班应缴总额，不重复累计。
- `python tests/word-export.py` 运行实际浏览器导出测试（需 Chromium、Playwright、Pillow、JSZip，可设置 JSZIP_PATH）。

## V1.9 更新
- 学生和班主任入口分离；班主任首页优先展示申报概览、审核、花名册和材料中心，低频参数后置，快捷导航保留全部功能。
- 报名意向前置；放弃考试者不再填写考试专用字段，已有证书者须填证书编号和发证日期。参加考试仍保持原校验。照片压缩失败时提示重试。
- 手机端显示步骤进度，核对页只列当前意向需要的字段；电脑端保留搜索、筛选及分页。
- 人机验证脚本未正确加载时显示错误提示，未放宽验证码要求。
- V1.9 未新增数据库迁移，原服务端权限规则保留。

## 验收与限制
- `node tests/preflight.test.cjs`、`node tests/captcha.test.cjs`：前端模拟测试。
- `python tests/browser-smoke.py`：需要 Python Playwright 与 Chromium（可通过 CHROMIUM 环境变量配置可执行路径）。使用合成数据模拟 Supabase 响应，加载实际页面源码，检查移动端与桌面端交互；不验证网络、真实登录或数据库权限。
- `tests/acceptance-v16.md`：真实测试项目的权限验收用例。
- 附件2/3/4保留原版模板生成代码；附件3每人打印两份。附件2仍需本人签字及系部审核，附件4必须由家长与学生本人签字。附件5原表字典已解析，但省市编码、入学毕业日期格式及学校导入格式尚未确认；只作为核对稿。附件1同样为核对稿。
- 学校原通知截止日期为 2026-11-25，实际补报时间需确认。
- 在学校授权处理学生身份证及照片并完成真实环境安全验收前，不得用于正式采集。现有班级管理项目和仓库未修改。
