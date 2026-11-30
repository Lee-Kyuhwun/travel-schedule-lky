# ECC Registry (자동 생성)

`npm run ecc:registry`로만 갱신한다. 직접 수정하지 않는다.

- ECC 2.2.3 (`c05b2d6614f6`)
- skills 304 · agents 68 · commands 94 · rules 15
- 네이티브 설치 33개 (`* ` 표시)
- 소스: ecc 293 · superpowers 8 · supabase 2 · nextjs 1
- 호환 등급: native 266 / partial 26 / claude-only 12

## Skills

| | id | 소스 | 호환 | 위험 | 설명 |
| --- | --- | --- | --- | --- | --- |
| * | `accessibility` | ecc | native | read | Design, implement, and audit accessible UI to WCAG 2.2 Level AA across Web, iOS, and Android — semantic ARIA r |
|  | `agent-architecture-audit` | ecc | native | write | Full-stack diagnostic for agent and LLM applications. Audits the 12-layer agent stack for wrapper regression,  |
|  | `agent-eval` | ecc | partial | write | Head-to-head comparison of coding agents (Claude Code, Aider, Codex, etc.) on custom tasks with pass rate, cos |
|  | `agent-harness-construction` | ecc | native | read | Design and optimize AI agent action spaces, tool definitions, and observation formatting for higher completion |
|  | `agent-introspection-debugging` | ecc | native | read | Structured self-debugging workflow for AI agent failures using capture, diagnosis, contained recovery, and int |
|  | `agent-payment-x402` | ecc | native | read | Add x402 payment execution to AI agents with per-task budgets, spending controls, and non-custodial wallets. S |
|  | `agent-self-evaluation` | ecc | native | read | Use after completing any non-trivial task. The agent self-rates its output on 5 axes — accuracy, completeness, |
|  | `agent-sort` | ecc | native | read | Build an evidence-backed ECC install plan for a specific repo by sorting skills, commands, rules, hooks, and e |
|  | `agentic-engineering` | ecc | native | read | Operate as an agentic engineer using eval-first execution, decomposition, and cost-aware model routing. Use wh |
|  | `agentic-os` | ecc | native | read | Build persistent multi-agent operating systems on Claude Code. Covers kernel architecture, specialist agents,  |
|  | `ai-first-engineering` | ecc | native | read | Engineering operating model for teams where AI agents generate a large share of implementation output. Use whe |
|  | `ai-regression-testing` | ecc | native | read | Regression testing strategies for AI-assisted development. Sandbox-mode API testing without database dependenc |
|  | `android-clean-architecture` | ecc | native | read | Clean Architecture patterns for Android and Kotlin Multiplatform projects — module structure, dependency rules |
|  | `angular-developer` | ecc | native | read | Generates Angular code and provides architectural guidance. Trigger when creating projects, components, or ser |
|  | `api-connector-builder` | ecc | native | read | Build a new API connector or provider by matching the target repo's existing integration pattern exactly. Use  |
| * | `api-design` | ecc | native | read | REST API design patterns including resource naming, status codes, pagination, filtering, error responses, vers |
| * | `architecture-decision-records` | ecc | native | read | Capture architectural decisions as numbered ADR markdown files in docs/adr/ with context, alternatives conside |
|  | `article-writing` | ecc | native | read | Write articles, guides, blog posts, tutorials, newsletter issues, and other long-form content in a distinctive |
|  | `automation-audit-ops` | ecc | native | read | Evidence-first automation inventory and overlap audit workflow for ECC. Use when the user wants to know which  |
|  | `autonomous-agent-harness` | ecc | partial | read | Transform Claude Code into a fully autonomous agent system with persistent memory, scheduled operations, compu |
|  | `autonomous-loops` | ecc | partial | read | Patterns and architectures for autonomous Claude Code loops — from simple sequential pipelines to RFC-driven m |
| * | `backend-patterns` | ecc | native | read | Backend architecture patterns, API design, database optimization, and server-side best practices for Node.js,  |
| * | `benchmark` | ecc | native | read | Measure performance baselines and detect regressions across browser Core Web Vitals (LCP, INP, CLS, page weigh |
|  | `benchmark-methodology` | ecc | native | read | Score a scoped competitor set into comparable profile cards: nine weighted dimensions (positioning, voice, vis |
| * | `benchmark-optimization-loop` | ecc | native | write | Convert 'make it faster' requests into a bounded measured optimization loop — baseline first, generate one-hyp |
|  | `blender-motion-state-inspection` | ecc | native | write | Use this skill when inspecting Blender characters, rigs, poses, animation retargeting, ground contact, facing  |
|  | `blueprint` | ecc | native | read | Turn a one-line objective into a step-by-step construction plan for multi-session, multi-agent engineering pro |
|  | `brand-discovery` | ecc | native | read | Run a structured, resumable multi-session brand identity interview across 8 modules (purpose, positioning, aud |
|  | `brand-voice` | ecc | native | read | Build a source-derived writing style profile from real posts, essays, launch notes, docs, or site copy, then r |
|  | `browser-qa` | ecc | partial | read | Run automated post-deploy UI verification with a browser automation MCP (claude-in-chrome, Playwright, or Pupp |
|  | `bun-runtime` | ecc | native | read | Bun as runtime, package manager, bundler, and test runner. When to choose Bun vs Node, migration notes, and Ve |
|  | `canary-watch` | ecc | native | read | Use this skill to monitor and verify a deployed URL after releases — checks HTTP endpoints, SSE streams, stati |
|  | `carrier-relationship-management` | ecc | native | read | Manage truckload, LTL, and intermodal carrier portfolios: sourcing and FMCSA vetting, freight rate and fuel-su |
|  | `cisco-ios-patterns` | ecc | native | read | Cisco IOS and IOS-XE review patterns for show commands, config hierarchy, wildcard masks, ACL placement, inter |
|  | `ck` | ecc | claude-only | read | Persistent per-project memory for Claude Code (Context Keeper) driven by deterministic Node.js /ck commands: i |
|  | `claude-devfleet` | ecc | partial | read | Orchestrate multi-agent coding tasks via Claude DevFleet — plan projects, dispatch parallel agents in isolated |
|  | `click-path-audit` | ecc | native | read | Trace every user-facing button/touchpoint through its full state change sequence to find bugs where functions  |
|  | `clickhouse-io` | ecc | native | read | ClickHouse database patterns, query optimization, analytics, and data engineering best practices for high-perf |
|  | `code-tour` | ecc | native | read | Create CodeTour `.tour` files — persona-targeted, step-by-step walkthroughs with real file and line anchors. U |
|  | `codebase-onboarding` | ecc | native | read | Analyze an unfamiliar codebase and generate a structured onboarding guide with architecture map, key entry poi |
|  | `codehealth-mcp` | ecc | partial | read | Real-time structural Code Health via CodeScene MCP — review before edits, verify score deltas after changes, g |
| * | `coding-standards` | ecc | native | read | Baseline cross-project coding conventions for naming, readability, immutability, and code-quality review. Use  |
|  | `competitive-platform-analysis` | ecc | native | read | Use when scoping a competitive landscape — identifying, categorising, and score-filtering a competitor set bef |
|  | `competitive-report-structure` | ecc | native | read | Assemble scored competitor profile cards (from benchmark-methodology) into a decision-grade competitive report |
|  | `compose-multiplatform-patterns` | ecc | native | read | Compose Multiplatform and Jetpack Compose patterns for KMP projects — state management, navigation, theming, p |
|  | `config-gc` | ecc | claude-only | read | Garbage collection for your Claude Code configuration. Periodically scans ~/.claude (skills, memory, hooks, pe |
|  | `configure-ecc` | ecc | native | read | Run the conversational ECC setup wizard inside the current harness: inventory the install, collect scope (user |
|  | `connections-optimizer` | ecc | partial | read | Reorganize the user's X and LinkedIn network with review-first pruning, add/follow recommendations, and channe |
|  | `content-engine` | ecc | native | read | Create platform-native content systems for X, LinkedIn, TikTok, YouTube, newsletters, and repurposed multi-pla |
| * | `content-hash-cache-pattern` | ecc | native | read | Cache expensive file processing results using SHA-256 content hashes — path-independent, auto-invalidating, wi |
|  | `context-budget` | ecc | native | read | Audits Claude Code context window consumption across agents, skills, MCP servers, and rules. Identifies bloat, |
|  | `continuous-agent-loop` | ecc | native | read | Patterns for continuous autonomous agent loops with quality gates, evals, and recovery controls. Use when runn |
|  | `continuous-learning` | ecc | claude-only | read | [DEPRECATED - use continuous-learning-v2] Legacy v1 stop-hook skill extractor. v2 is a strict superset with in |
|  | `continuous-learning-v2` | ecc | claude-only | read | Instinct-based learning system that observes sessions via hooks, creates atomic instincts with confidence scor |
|  | `contract-first` | ecc | native | read | Coordinate frontend/backend or service-to-service work through one authoritative machine-checkable contract (O |
|  | `cost-aware-llm-pipeline` | ecc | native | read | Cost optimization patterns for LLM API usage — model routing by task complexity, budget tracking, retry logic, |
|  | `cost-tracking` | ecc | native | read | Track and report Claude Code token usage, spending, and budgets from the local ECC cost-tracker metrics log. U |
|  | `council` | ecc | native | read | Convene a four-voice council for ambiguous decisions, tradeoffs, and go/no-go calls. Use when multiple valid p |
|  | `council-multi-model` | ecc | native | read | Add one optional external Codex critique after the existing council has produced a decision draft. Use when an |
|  | `counterparty-channel-discipline` | ecc | native | read | Per-channel strict prompts, mention gating, silent observation, and a communication autonomy policy for agents |
|  | `cpp-coding-standards` | ecc | native | read | C++ coding standards based on the C++ Core Guidelines (isocpp.github.io). Use when writing, reviewing, or refa |
|  | `cpp-testing` | ecc | native | read | Use only when writing/updating/fixing C++ tests, configuring GoogleTest/CTest, diagnosing failing or flaky tes |
|  | `crosspost` | ecc | native | read | Multi-platform content distribution across X, LinkedIn, Threads, and Bluesky. Adapts content per platform usin |
|  | `csharp-testing` | ecc | native | read | C# and .NET testing patterns with xUnit, FluentAssertions, mocking, integration tests, and test organization b |
|  | `customer-billing-ops` | ecc | native | read | Operate customer billing workflows such as subscriptions, refunds, churn triage, billing-portal recovery, and  |
|  | `customs-trade-compliance` | ecc | native | read | Codified customs and trade compliance expertise — HS/HTS tariff classification with GRI rules, commercial invo |
|  | `dart-flutter-patterns` | ecc | native | read | Production-ready Dart and Flutter patterns covering null safety, immutable state with Freezed, async compositi |
|  | `dashboard-builder` | ecc | native | read | Build monitoring dashboards that answer real operator questions for Grafana, SigNoz, and similar platforms. Us |
|  | `data-scraper-agent` | ecc | native | read | Build a fully automated AI-powered data collection agent for any public source — job boards, prices, news, Git |
|  | `data-throughput-accelerator` | ecc | native | write | Diagnose and accelerate large data movement — ingestion, backfill, export, ETL, warehouse loading, manifest ca |
| * | `database-migrations` | ecc | native | read | Safe, reversible database migration patterns: forward-only production changes, expand-contract zero-downtime r |
| * | `deep-research` | ecc | partial | read | Produce cited research reports from multiple web sources using firecrawl and exa MCP tools — plan sub-question |
|  | `defi-amm-security` | ecc | native | read | Security checklist for Solidity AMM contracts, liquidity pools, and swap flows. Covers reentrancy, CEI orderin |
|  | `delivery-gate` | ecc | claude-only | read | Stop hook that blocks Claude from finishing until quality checks pass. Detects rationalization patterns (surfa |
| * | `deployment-patterns` | ecc | native | read | Deployment workflows, CI/CD pipeline patterns, Docker containerization, health checks, rollback strategies, an |
| * | `design-system` | ecc | native | read | Generate a design system from an existing codebase or audit one for visual consistency: extract tokens (colors |
|  | `dev-team` | ecc | native | read | Simulate a collaborative dev team session where multiple role-based personas (PM, Architect, Developer, QA) re |
|  | `django-celery` | ecc | native | read | Django + Celery async task patterns — configuration, task design, beat scheduling, retries, canvas workflows,  |
|  | `django-patterns` | ecc | native | read | Django architecture patterns, REST API design with DRF, ORM best practices, caching, signals, middleware, and  |
|  | `django-security` | ecc | native | read | Django security best practices, authentication, authorization, CSRF protection, SQL injection prevention, XSS  |
|  | `django-tdd` | ecc | native | read | Django testing strategies with pytest-django, TDD methodology, factory_boy, mocking, coverage, and testing Dja |
|  | `django-verification` | ecc | native | read | Run the full Django verification loop — environment check, mypy/ruff/black linting, migration safety, pytest w |
|  | `dmux-workflows` | ecc | partial | read | Multi-agent orchestration using dmux (tmux pane manager for AI agents). Patterns for parallel agent workflows  |
|  | `docker-patterns` | ecc | native | read | Docker and Docker Compose patterns for local development, hardened CLI installer harnesses, container security |
|  | `documentation-lookup` | ecc | partial | read | Use up-to-date library and framework docs via Context7 MCP instead of training data. Activates for setup quest |
|  | `dotnet-patterns` | ecc | native | read | Idiomatic C# and .NET patterns, conventions, dependency injection, async/await, and best practices for buildin |
|  | `dynamic-workflow-mode` | ecc | native | read | Design task-local harnesses, eval gates, and reusable skill extraction for Claude dynamic workflow mode and ot |
| * | `e2e-testing` | ecc | native | read | Playwright E2E testing patterns, Page Object Model, configuration, CI/CD integration, artifact management, and |
|  | `ecc-guide` | ecc | claude-only | read | Answer questions about ECC by reading the live repo surface — agents, skills, commands, hooks, rules, install  |
|  | `ecc-recipes` | ecc | native | read | Map a described workflow to the right ECC command group with run-order and stop condition, or browse all comma |
|  | `ecc-tools-cost-audit` | ecc | native | read | Evidence-first ECC Tools burn and billing audit workflow. Use when investigating runaway PR creation, quota by |
|  | `email-ops` | ecc | native | read | Evidence-first mailbox triage, drafting, send verification, and sent-mail-safe follow-up workflow for ECC. Use |
|  | `energy-procurement` | ecc | native | read | Procure electricity and natural gas for commercial and industrial facilities: tariff and rate-schedule optimiz |
|  | `enterprise-agent-ops` | ecc | native | read | Operational controls for long-lived or cloud-hosted agent systems — runtime lifecycle (start, pause, stop, res |
| * | `error-handling` | ecc | native | read | Patterns for robust error handling across TypeScript, Python, and Go. Covers typed errors, error boundaries, r |
|  | `esign-field-placement` | ecc | native | read | Deterministic method for placing signature, date, and text fields in a web e-signature composer through a brow |
|  | `eval-harness` | ecc | native | write | Eval-driven development (EDD) framework for AI coding sessions — define capability and regression evals before |
|  | `evm-token-decimals` | ecc | native | read | Prevent silent decimal mismatch bugs across EVM chains. Covers runtime decimal lookup, chain-aware caching, br |
|  | `exa-search` | ecc | partial | read | Neural search via Exa MCP for web, code, and company research. Use when the user needs web search, code exampl |
|  | `fal-ai-media` | ecc | native | read | Unified media generation via fal.ai MCP — image, video, and audio. Covers text-to-image (Nano Banana), text/im |
|  | `fastapi-patterns` | ecc | native | read | FastAPI best practices covering project structure, Pydantic v2 schemas, dependency injection, async handlers,  |
|  | `finance-billing-ops` | ecc | native | read | Evidence-first revenue, pricing, refunds, team-billing, and billing-model truth workflow for ECC. Use when the |
|  | `flox-environments` | ecc | native | read | Create reproducible, cross-platform (macOS/Linux) development environments with Flox, a declarative Nix-based  |
|  | `flutter-dart-code-review` | ecc | native | read | Library-agnostic Flutter/Dart code review checklist covering widget best practices, state management patterns  |
|  | `foundation-models-on-device` | ecc | native | read | Apple FoundationModels framework for on-device LLM — text generation, guided generation with @Generable, tool  |
| * | `frontend-a11y` | ecc | native | read | Accessibility patterns for React and Next.js — semantic HTML, ARIA attributes, form labeling, keyboard navigat |
|  | `frontend-design-direction` | ecc | native | read | Set an ECC-specific frontend design direction for production UI work. Use when building or improving websites, |
| * | `frontend-patterns` | ecc | native | read | Frontend development patterns for React, Next.js, state management, performance optimization, and UI best prac |
|  | `frontend-slides` | ecc | native | read | Create stunning, animation-rich HTML presentations from scratch or by converting PowerPoint files. Use when th |
|  | `fsharp-testing` | ecc | native | read | F# testing patterns with xUnit, FsUnit, Unquote, FsCheck property-based testing, integration tests, and test o |
|  | `gan-style-harness` | ecc | partial | write | GAN-inspired Generator-Evaluator agent harness for building high-quality applications autonomously. Based on A |
|  | `gateguard` | ecc | claude-only | read | PreToolUse fact-forcing gate that denies the first Edit/Write/Bash (including MultiEdit) attempt until the age |
|  | `generating-python-installer` | ecc | native | read | Commercial-grade Python installer expert for Windows: Nuitka extreme compilation, dist slimming, DLL footprint |
| * | `git-workflow` | ecc | native | read | Git workflow patterns including branching strategies, commit conventions, keeping history clean and readable,  |
|  | `github-ops` | ecc | partial | read | GitHub repository operations, automation, and management. Issue triage, PR management, CI/CD operations, relea |
|  | `golang-patterns` | ecc | native | read | Idiomatic Go patterns, best practices, and conventions for building robust, efficient, and maintainable Go app |
|  | `golang-testing` | ecc | native | read | Go testing patterns including table-driven tests, subtests, benchmarks, fuzzing, and test coverage. Follows TD |
|  | `google-workspace-ops` | ecc | native | read | Operate across Google Drive, Docs, Sheets, and Slides as one workflow surface for plans, trackers, decks, and  |
|  | `growth-log` | ecc | native | read | Write growth log entries that extract reusable patterns from completed work — root cause, transferable rule, a |
|  | `healthcare-cdss-patterns` | ecc | native | read | Clinical Decision Support System (CDSS) development patterns. Drug interaction checking, dose validation, clin |
|  | `healthcare-emr-patterns` | ecc | native | read | EMR/EHR development patterns for healthcare applications. Clinical safety, encounter workflows, prescription g |
|  | `healthcare-eval-harness` | ecc | native | read | Patient safety evaluation harness for healthcare application deployments. Automated test suites for CDSS accur |
|  | `healthcare-phi-compliance` | ecc | native | read | Protected Health Information (PHI) and PII compliance patterns for healthcare applications: data classificatio |
|  | `hermes-imports` | ecc | native | read | Convert local Hermes operator workflows into sanitized ECC skills and release-pack artifacts. Use when prepari |
|  | `hexagonal-architecture` | ecc | native | read | Design, implement, and refactor Ports & Adapters systems with clear domain boundaries, dependency inversion, a |
|  | `hipaa-compliance` | ecc | native | read | HIPAA-specific entrypoint for healthcare privacy and security work. Use when a task is explicitly framed aroun |
|  | `homelab-network-readiness` | ecc | native | read | Readiness checklist for homelab VLAN segmentation, local DNS filtering (Pi-hole, AdGuard Home), and WireGuard- |
|  | `homelab-network-setup` | ecc | native | read | Practical home and homelab network planning for gateways, switches, access points, IP ranges, DHCP reservation |
|  | `homelab-pihole-dns` | ecc | native | read | Pi-hole installation, blocklist management, DNS-over-HTTPS setup, DHCP integration, local DNS records, and tro |
|  | `homelab-vlan-segmentation` | ecc | native | read | Segmenting home networks into VLANs for IoT, guest, trusted, and server traffic using UniFi, pfSense/OPNsense, |
|  | `homelab-wireguard-vpn` | ecc | native | read | WireGuard VPN server setup, peer configuration, key generation, split tunneling vs full tunnel routing, and re |
|  | `hookify-rules` | ecc | claude-only | read | Create and configure hookify rules — markdown files with YAML frontmatter that match bash, file, prompt, or st |
|  | `i18n-sync` | ecc | native | read | Translate and synchronize application JSON locale files using source-key usage, project terminology, and focus |
|  | `inherit-legacy-style` | ecc | native | write | Prevent AI style drift on legacy projects by scanning the codebase for implicit conventions, resolving conflic |
| * | `intent-driven-development` | ecc | native | read | Turn ambiguous or high-impact product and engineering changes into scoped, verifiable acceptance criteria befo |
|  | `inventory-demand-planning` | ecc | native | read | Codified demand planning expertise for multi-location retailers: demand forecasting method selection, ABC/XYZ  |
|  | `investor-materials` | ecc | native | read | Create and update pitch decks, one-pagers, investor memos, accelerator applications, financial models, and fun |
|  | `investor-outreach` | ecc | native | read | Draft cold emails, warm intro blurbs, follow-ups, update emails, and investor communications for fundraising.  |
|  | `ios-icon-gen` | ecc | native | read | Generate iOS app icons as PNG imagesets for Xcode asset catalogs from SF Symbols (5000+ Apple-native) or Iconi |
|  | `iterative-retrieval` | ecc | native | read | Pattern for progressively refining context retrieval to solve the subagent context problem. Use when a subagen |
|  | `ito-baskets` | ecc | partial | read | Read-only Itô basket and prediction-market data skill. Index the live basket catalog, compare a basket against |
|  | `ito-compute` | ecc | native | read | Query live GPU inventory, submit an authenticated Itô fixed-rate RFQ, inspect RFQ or procurement status, revok |
|  | `ito-inference` | ecc | native | read | Inspect the availability of model serving on a completed Itô compute booking and, when the canonical backend b |
|  | `ito-training` | ecc | native | read | Inspect the availability of ML training on a completed Itô compute booking and, when the canonical backend bec |
|  | `java-coding-standards` | ecc | native | read | Java coding standards for Spring Boot and Quarkus services: naming, immutability, Optional usage, streams, exc |
|  | `jira-integration` | ecc | native | read | Use this skill when retrieving Jira tickets, analyzing requirements, updating ticket status, adding comments,  |
|  | `jpa-patterns` | ecc | native | read | JPA/Hibernate patterns for entity design, relationships, query optimization, transactions, auditing, indexing, |
|  | `knowledge-ops` | ecc | native | read | Knowledge base management, ingestion, sync, and retrieval across multiple storage layers (local files, MCP mem |
|  | `kotlin-coroutines-flows` | ecc | native | read | Kotlin Coroutines and Flow patterns for Android and KMP — structured concurrency, Flow operators, StateFlow, e |
|  | `kotlin-exposed-patterns` | ecc | native | read | JetBrains Exposed ORM patterns including DSL queries, DAO pattern, transactions, HikariCP connection pooling,  |
|  | `kotlin-ktor-patterns` | ecc | native | read | Ktor server patterns including routing DSL, plugins, authentication, Koin DI, kotlinx.serialization, WebSocket |
|  | `kotlin-patterns` | ecc | native | read | Idiomatic Kotlin patterns, best practices, and conventions for building robust, efficient, and maintainable Ko |
|  | `kotlin-testing` | ecc | native | read | Kotlin testing patterns with Kotest, MockK, coroutine testing, property-based testing, and Kover coverage. Fol |
|  | `kubernetes-patterns` | ecc | native | read | Kubernetes workload patterns, resource management, RBAC, probes, autoscaling, ConfigMap/Secret handling, and k |
|  | `laravel-patterns` | ecc | native | read | Laravel architecture patterns, routing/controllers, Eloquent ORM, service layers, queues, events, caching, and |
|  | `laravel-plugin-discovery` | ecc | partial | read | Discover and evaluate Laravel packages via LaraPlugins.io MCP. Use when the user wants to find plugins, check  |
|  | `laravel-security` | ecc | native | read | Laravel security best practices — authentication, authorization, Eloquent safety, CSRF, XSS prevention, API se |
|  | `laravel-tdd` | ecc | native | read | Laravel testing strategies with PHPUnit, Pest, model factories, HTTP tests, Sanctum authentication testing, mo |
|  | `laravel-verification` | ecc | native | read | Verification loop for Laravel projects: env checks, linting, static analysis, tests with coverage, security sc |
|  | `latency-critical-systems` | ecc | native | write | Optimize and verify latency-sensitive systems — realtime dashboards, market data feeds, streaming agents, exec |
|  | `lead-intelligence` | ecc | partial | read | AI-native lead intelligence and outreach pipeline. Replaces Apollo, Clay, and ZoomInfo with agent-powered sign |
|  | `liquid-glass-design` | ecc | native | read | iOS 26 Liquid Glass design system — dynamic glass material with blur, reflection, and interactive morphing for |
| * | `living-docs-governance` | ecc | native | read | Keep a long-lived project's documentation from rotting by assigning existing project docs clear constitution,  |
|  | `llm-trading-agent-security` | ecc | native | read | Security patterns for autonomous trading agents with wallet or transaction authority. Covers prompt injection, |
|  | `logistics-exception-management` | ecc | native | read | Codified freight-exception handling expertise for shipment delays, damages, losses, shortages, and carrier dis |
|  | `loop-design-check` | ecc | native | read | Design a goal-oriented agent loop or review one for failure modes: spinning, Goodhart-gaming the verifier, or  |
|  | `mailtrap-email-integration` | ecc | native | read | Guides agents through integrating transactional email sending via Mailtrap's Email API, including sandbox test |
|  | `make-interfaces-feel-better` | ecc | native | read | Apply concrete design-engineering details that make interfaces feel polished. Use when reviewing or improving  |
|  | `manim-video` | ecc | native | read | Build reusable Manim explainers for technical concepts, graphs, system diagrams, and product walkthroughs, the |
|  | `market-research` | ecc | native | read | Conduct market research, competitive analysis, investor due diligence, and industry intelligence with source a |
|  | `marketing-campaign` | ecc | native | read | End-to-end marketing campaign planning and execution. Covers audience research, positioning, campaign angle de |
|  | `master-agreement-generator` | ecc | native | read | Generate review drafts of counterparty master agreements from one template plus a JSON spec, with role-selecte |
|  | `mcp-server-patterns` | ecc | partial | read | Build MCP servers with Node/TypeScript SDK — tools, resources, prompts, Zod validation, stdio vs Streamable HT |
|  | `messages-ops` | ecc | native | read | Evidence-first live messaging workflow for ECC. Use when the user wants to read texts or DMs, recover a recent |
|  | `ml-adoption-playbook` | ecc | native | read | End-to-end methodology for AI agents and software engineers to add machine learning algorithms to existing non |
|  | `mle-workflow` | ecc | partial | read | Production machine-learning engineering workflow for data contracts, reproducible training, model evaluation,  |
|  | `motion-advanced` | ecc | native | read | Advanced motion patterns for React / Next.js — drag & drop, gestures, text animations, SVG path drawing, custo |
|  | `motion-foundations` | ecc | native | read | Motion tokens, spring presets, performance rules, device adaptation, accessibility enforcement, and SSR safety |
|  | `motion-patterns` | ecc | native | read | Production-ready animation patterns for React / Next.js — button, modal, toast, stagger, page transitions, exi |
|  | `mysql-patterns` | ecc | native | read | MySQL and MariaDB schema, query, indexing, transaction, replication, and connection-pool patterns for producti |
|  | `nanoclaw-repl` | ecc | native | read | Operate and extend NanoClaw, ECC's zero-dependency session-aware REPL, with persistent markdown-backed session |
|  | `nasiko-control-plane` | ecc | native | read | Manage the experimental Nasiko CLI lifecycle through ECC — read-only status checks, consent-gated install of t |
|  | `nestjs-patterns` | ecc | native | read | NestJS architecture patterns for modules, controllers, providers, DTO validation, guards, interceptors, config |
|  | `netmiko-ssh-automation` | ecc | native | read | Safe Python Netmiko patterns for read-only collection, bounded batch SSH, TextFSM parsing, guarded config chan |
|  | `network-bgp-diagnostics` | ecc | native | read | Diagnostics-only BGP troubleshooting patterns for neighbor state, route exchange, prefix policy, AS path inspe |
|  | `network-config-validation` | ecc | native | read | Pre-deployment checks for router and switch configuration, including dangerous commands, duplicate addresses,  |
|  | `network-interface-health` | ecc | native | read | Diagnose interface errors, drops, CRCs, duplex mismatches, flapping, speed negotiation issues, and counter tre |
| * | `nextjs-turbopack` | ecc | native | read | Next.js 16+ and Turbopack guidance — incremental Rust bundling, file-system caching, faster dev startup and HM |
|  | `nodejs-keccak256` | ecc | native | read | Prevent Ethereum hashing bugs in JavaScript and TypeScript. Node's sha3-256 is NIST SHA3, not Ethereum Keccak- |
|  | `nutrient-document-processing` | ecc | native | read | Process, convert, OCR, extract, redact, sign, and fill documents using the Nutrient DWS API. Works with PDFs,  |
|  | `nuxt4-patterns` | ecc | native | read | Nuxt 4 app patterns for hydration safety, performance, route rules, lazy loading, and SSR-safe data fetching w |
|  | `openclaw-persona-forge` | ecc | native | read | 为 OpenClaw AI Agent 锻造完整的龙虾灵魂方案。根据用户偏好或随机抽卡， 输出身份定位、灵魂描述(SOUL.md)、角色化底线规则、名字和头像生图提示词。 如当前环境提供已审核的生图 skill，可自动生 |
|  | `opensource-pipeline` | ecc | partial | read | Open-source pipeline: fork, sanitize, and package private projects for safe public release. Chains 3 agents (f |
|  | `operator-approval-loop` | ecc | native | read | Operator approval contract with internal filing notices for agent-drafted outbound messages, hashed drafts, ep |
|  | `orch-add-feature` | ecc | native | read | Orchestrate building a brand-new feature end to end — research, plan, TDD implementation, review, and gated co |
|  | `orch-build-mvp` | ecc | native | read | Orchestrate bootstrapping a working MVP from a design or spec document — ingest the SDD/PRD, plan thin vertica |
|  | `orch-change-feature` | ecc | native | read | Orchestrate altering an existing, working feature to new desired behavior — update its tests to the new spec,  |
|  | `orch-fix-defect` | ecc | native | read | Orchestrate fixing a bug — reproduce it as a failing regression test, fix to green, review, and gated commit — |
|  | `orch-pipeline` | ecc | partial | read | Shared orchestration engine behind the orch-* skill family — the gated Research-Plan-TDD-Review-Commit pipelin |
|  | `orch-refine-code` | ecc | native | read | Orchestrate a behavior-preserving refactor — confirm tests are green, restructure without changing behavior, k |
|  | `parallel-execution-optimizer` | ecc | native | write | Speed up a task by turning it into a dependency graph of parallel lanes with a lane matrix, batched reads and  |
|  | `perl-patterns` | ecc | native | read | Modern Perl 5.36+ idioms, best practices, and conventions for building robust, maintainable Perl applications. |
|  | `perl-security` | ecc | native | read | Comprehensive Perl security covering taint mode, input validation, safe process execution, DBI parameterized q |
|  | `perl-testing` | ecc | native | read | Perl testing patterns using Test2::V0, Test::More, prove runner, mocking, coverage with Devel::Cover, and TDD  |
|  | `plan-canvas` | ecc | native | read | Open plans and HTML artifacts in a local browser canvas where the human annotates elements, chats, and approve |
|  | `plan-orchestrate` | ecc | partial | read | Read a plan document, decompose it into steps, design a per-step agent chain from the ECC catalogue, and emit  |
|  | `plankton-code-quality` | ecc | claude-only | read | Write-time code quality enforcement using Plankton — auto-formatting, linting, and Claude-powered fixes on eve |
| * | `postgres-patterns` | ecc | native | read | PostgreSQL database patterns for query optimization, schema design, indexing, and security. Based on Supabase  |
|  | `prediction-market-oracle-research` | ecc | native | read | Research prediction markets as data sources or oracle signals for products, agents, dashboards, and corporate  |
|  | `prediction-market-risk-review` | ecc | native | read | Review prediction-market, basket, oracle, and trading-agent workflows for compliance, safety, data-quality, pr |
|  | `prisma-patterns` | ecc | native | read | Prisma ORM patterns for TypeScript backends — schema design, query optimization, transactions, pagination, and |
|  | `product-capability` | ecc | native | read | Translate PRD intent, roadmap asks, or product discussions into an implementation-ready capability plan that e |
|  | `product-lens` | ecc | native | read | Validate the why before building through four product diagnostics — a YC-style product diagnostic that produce |
|  | `production-audit` | ecc | native | read | Local-evidence production readiness audit for shipped apps, pre-launch reviews, post-merge checks, and "what b |
|  | `production-scheduling` | ecc | native | read | Codified expertise for production scheduling, job sequencing, line balancing, changeover optimization, and bot |
|  | `project-flow-ops` | ecc | native | read | Operate execution flow across GitHub and Linear by triaging issues and pull requests, linking active work, and |
|  | `prompt-optimizer` | ecc | partial | read | Analyze draft prompts, detect intent and missing context, match ECC commands, skills, and agents, and output a |
|  | `python-patterns` | ecc | native | read | Pythonic idioms, PEP 8 standards, type hints, and best practices for building robust, efficient, and maintaina |
|  | `python-testing` | ecc | native | read | Python testing strategies using pytest, TDD methodology, fixtures, mocking, parametrization, and coverage requ |
|  | `pytorch-patterns` | ecc | native | read | PyTorch deep learning patterns and best practices for building robust, efficient, and reproducible training pi |
|  | `quality-nonconformance` | ecc | native | read | Quality control and non-conformance management for regulated manufacturing (FDA 21 CFR 820, IATF 16949, AS9100 |
|  | `quarkus-patterns` | ecc | native | read | Quarkus 3.x LTS architecture patterns with Camel for messaging, RESTful API design, CDI services, data access  |
|  | `quarkus-security` | ecc | native | read | Quarkus security implementation patterns: JWT and OIDC authentication, @RolesAllowed RBAC and SecurityIdentity |
|  | `quarkus-tdd` | ecc | native | read | Test-driven development for Quarkus 3.x LTS using JUnit 5, Mockito, REST Assured, Camel testing, and JaCoCo. U |
|  | `quarkus-verification` | ecc | native | read | Verification loop for Quarkus projects: build, static analysis (Checkstyle, PMD, SpotBugs), tests with JaCoCo  |
|  | `rails-patterns` | ecc | native | read | Ruby on Rails framework patterns for Rails 7.1+ and 8.x apps. Covers the directory contract, skinny controller |
|  | `ralphinho-rfc-pipeline` | ecc | native | read | Split an RFC into a multi-agent execution DAG — decompose into work units with dependencies and acceptance tes |
|  | `react-native-patterns` | ecc | native | read | React Native and Expo app patterns — Expo Router navigation, state separation (server/client/route/form), TanS |
| * | `react-patterns` | ecc | native | read | React 18/19 patterns including hooks discipline, server/client component boundaries, Suspense + error boundari |
| * | `react-performance` | ecc | native | read | React and Next.js performance optimization patterns adapted from Vercel Engineering's React Best Practices (ht |
|  | `react-testing` | ecc | native | read | React component testing with React Testing Library, Vitest/Jest, MSW for network mocking, accessibility assert |
| * | `recsys-pipeline-architect` | ecc | native | read | Design composable recommendation, ranking, and feed pipelines using the six-stage Source→Hydrator→Filter→Score |
|  | `recursive-decision-ledger` | ecc | native | write | Run repeated rollouts ("Prime Gauss" style recursive prompting) while keeping an append-only decision ledger o |
|  | `redis-patterns` | ecc | native | read | Redis data structure patterns, caching strategies, distributed locks, rate limiting, pub/sub, and connection m |
|  | `regex-vs-llm-structured-text` | ecc | native | read | Decision framework for parsing structured text (quizzes, forms, invoices, receipts, tables) with a hybrid rege |
|  | `remotion-video-creation` | ecc | native | read | Best practices for Remotion - Video creation in React. 29 domain-specific rules covering 3D, animations, audio |
|  | `repo-scan` | ecc | native | read | Bootstrap pointer that installs the external repo-scan skill from a pinned, reviewable commit. Use when repo-s |
| * | `research-ops` | ecc | partial | read | Evidence-first current-state research workflow for ECC. Use when the user wants fresh facts, comparisons, enri |
|  | `returns-reverse-logistics` | ecc | native | read | Codified expertise for returns authorization, receipt and inspection, disposition decisions, refund processing |
|  | `rules-distill` | ecc | native | read | Scan skills to extract cross-cutting principles and distill them into rules — append, revise, or create new ru |
|  | `rust-patterns` | ecc | native | read | Idiomatic Rust patterns, ownership, error handling, traits, concurrency, and best practices for building safe, |
|  | `rust-testing` | ecc | native | read | Rust testing patterns including unit tests, integration tests, async testing, property-based testing, mocking, |
|  | `safety-guard` | ecc | claude-only | read | Guard against destructive operations with three modes: Careful intercepts dangerous commands (rm -rf, git push |
|  | `santa-method` | ecc | native | read | Multi-agent adversarial verification: two independent reviewers with the same rubric must both pass before out |
|  | `scientific-db-pubmed-database` | ecc | native | read | Direct PubMed and NCBI E-utilities search workflows for biomedical literature, MeSH queries, PMID lookup, cita |
|  | `scientific-db-uspto-database` | ecc | native | read | USPTO patent and trademark data workflow for official record lookup, PatentSearch queries, TSDR checks, assign |
|  | `scientific-pkg-gget` | ecc | native | read | gget CLI and Python workflow for quick genomic database queries, sequence lookup, BLAST-style searches, enrich |
|  | `scientific-thinking-literature-review` | ecc | native | read | Systematic literature-review workflow for academic, biomedical, technical, and scientific topics, including se |
|  | `scientific-thinking-scholar-evaluation` | ecc | native | read | Structured scholarly-work evaluation for papers, proposals, literature reviews, methods sections, evidence qua |
| * | `search-first` | ecc | partial | read | Research-before-coding workflow: search npm/PyPI, MCP servers, skills, and GitHub for existing tools before wr |
|  | `security-bounty-hunter` | ecc | native | read | Hunt for exploitable, bounty-worthy security issues in repositories. Focuses on remotely reachable vulnerabili |
| * | `security-review` | ecc | native | read | Use this skill when adding authentication, handling user input, working with secrets, creating API endpoints,  |
|  | `security-scan` | ecc | claude-only | read | Scan your Claude Code configuration (.claude/ directory) for security vulnerabilities, misconfigurations, and  |
|  | `seo` | ecc | native | read | Audit, plan, and implement SEO improvements across technical SEO, on-page optimization, structured data, Core  |
|  | `skill-comply` | ecc | native | write | Visualize whether skills, rules, and agent definitions are actually followed — auto-generates scenarios at 3 p |
|  | `skill-scout` | ecc | native | read | Search existing local, marketplace, GitHub, and web skill sources before creating a new skill. Use when the us |
|  | `skill-stocktake` | ecc | native | read | Use when auditing Claude skills and commands for quality. Supports Quick Scan (changed skills only) and Full S |
|  | `social-graph-ranker` | ecc | native | read | Weighted social-graph ranking for warm intro discovery, bridge scoring, and network gap analysis across X and  |
|  | `social-publisher` | ecc | native | read | Agent-driven scheduling and publishing of social media posts across 13 platforms via SocialClaw. Use when the  |
|  | `springboot-patterns` | ecc | native | read | Spring Boot architecture patterns, REST API design, layered services, data access, caching, async processing,  |
|  | `springboot-security` | ecc | native | read | Spring Security best practices for authn/authz, validation, CSRF, secrets, headers, rate limiting, and depende |
|  | `springboot-tdd` | ecc | native | read | Test-driven development for Spring Boot using JUnit 5, Mockito, MockMvc, Testcontainers, and JaCoCo. Use when  |
|  | `springboot-verification` | ecc | native | read | Run the full Spring Boot verification loop — Maven or Gradle build, SpotBugs, PMD, and Checkstyle static analy |
|  | `strategic-compact` | ecc | claude-only | read | Suggests manual context compaction at logical intervals to preserve context through task phases rather than ar |
|  | `swift-actor-persistence` | ecc | native | read | Thread-safe data persistence in Swift using actors — in-memory cache with file-backed storage, eliminating dat |
|  | `swift-concurrency-6-2` | ecc | native | read | Swift 6.2 Approachable Concurrency — single-threaded by default, @concurrent for explicit background offloadin |
|  | `swift-protocol-di-testing` | ecc | native | read | Protocol-based dependency injection for testable Swift code — mock file system, network, and external APIs usi |
|  | `swiftui-patterns` | ecc | native | read | SwiftUI architecture patterns, state management with @Observable, view composition, navigation, performance op |
|  | `taste` | ecc | native | read | Creative-direction layer for music videos and short-form edits in the angelcore / cloud-trance / hyperpop fami |
|  | `taste-application` | ecc | native | read | Generate new video against a distilled style pack and cut it into a finished piece - plan takes from the refer |
|  | `taste-distillation` | ecc | native | read | Measure a set of reference videos into a reusable style pack - colour grade as a 3D LUT, cut rhythm as a shot- |
|  | `tasteforge-video` | ecc | native | read | Use for file-driven multimodal image, video, and 3D-asset discovery; taste interviews; distill or apply workfl |
| * | `tdd-workflow` | ecc | native | read | Test-driven development workflow: write a failing test first, watch it fail, implement the smallest change to  |
|  | `team-agent-orchestration` | ecc | partial | read | Run team-based orchestration for agent squads: work items with owners and scope, agent Kanban state, branch is |
|  | `team-builder` | ecc | native | read | Interactive picker that discovers available agent personas via the claude agents command and agents/ markdown  |
|  | `terminal-opener` | ecc | native | read | Open an executable and its argument array in a visible terminal window through a reusable, shell-free launch p |
|  | `terminal-ops` | ecc | native | read | Evidence-first repo execution workflow for ECC. Use when the user wants a command run, a repo checked, a CI fa |
|  | `tinystruct-patterns` | ecc | native | read | Expert guidance for developing with the tinystruct Java framework. Use when working on the tinystruct codebase |
|  | `token-budget-advisor` | ecc | native | read | Offer a choice of response depth (25%/50%/75%/100%) with token estimates before answering, then answer at that |
|  | `ui-demo` | ecc | native | read | Record polished UI demo videos using Playwright. Use when the user asks to create a demo, walkthrough, screen  |
|  | `ui-to-vue` | ecc | native | read | Use when the user has UI screenshots or design exports that need batch conversion into Vue 3 components, espec |
|  | `uncloud` | ecc | native | read | Use when managing an Uncloud cluster — deploying services, configuring Caddy ingress, adding static proxy rout |
|  | `unified-memory` | ecc | native | read | Share durable, inspectable context and handoffs between Claude, Codex, Hermes, Cursor, OpenCode, and other age |
|  | `unified-notifications-ops` | ecc | native | read | Operate notifications as one ECC-native workflow across GitHub, Linear, desktop alerts, hooks, and connected c |
| * | `verification-loop` | ecc | native | read | Run a six-phase verification of a Claude Code session's work — build, type check, lint, tests with coverage, s |
|  | `video-editing` | ecc | native | read | AI-assisted video editing workflows for cutting, structuring, and augmenting real footage. Covers the full pip |
|  | `videodb` | ecc | native | read | Ingest, index, search, edit, and monitor video and audio with the VideoDB Python SDK — upload from files, URLs |
|  | `visa-doc-translate` | ecc | native | read | Translate visa document images (bank deposit, employment, income, and retirement certificates; HEIC, PNG, or J |
|  | `vite-patterns` | ecc | native | read | Vite build tool patterns including config, plugins, HMR, env variables, proxy setup, SSR, library mode, depend |
|  | `vue-patterns` | ecc | native | read | Vue.js 3 Composition API patterns, component architecture, reactivity best practices, Pinia state management,  |
|  | `windows-desktop-e2e` | ecc | native | read | E2E testing for Windows native desktop apps (WPF, WinForms, Win32/MFC, Qt) using pywinauto and Windows UI Auto |
|  | `workspace-surface-audit` | ecc | native | read | Audit the active repo, MCP servers, plugins, connectors, env surfaces, and harness setup, then recommend the h |
|  | `x-api` | ecc | native | read | X/Twitter API integration for posting tweets, threads, reading timelines, search, and analytics. Covers OAuth  |
|  | `brainstorming` | superpowers | native | read | You MUST use this before any creative work - creating features, building components, adding functionality, mod |
|  | `dispatching-parallel-agents` | superpowers | native | read | Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies |
|  | `executing-plans` | superpowers | native | read | Use when executing an implementation plan in the current session as the implementer yourself — your human part |
|  | `receiving-code-review` | superpowers | partial | read | Use when receiving code review feedback, before implementing suggestions, especially if feedback seems unclear |
|  | `requesting-code-review` | superpowers | native | read | Use when completing tasks, implementing major features, or before merging to verify work meets requirements |
| * | `systematic-debugging` | superpowers | native | read | Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes |
| * | `verification-before-completion` | superpowers | native | read | Use when about to claim work is complete, fixed, or passing, before committing or creating PRs - requires runn |
|  | `writing-plans` | superpowers | native | read | Use when you have a spec or requirements for a multi-step task, before touching code |
|  | `supabase` | supabase | native | read | Use when doing ANY task involving Supabase. Triggers: Supabase products (Database, Auth, Edge Functions, Realt |
| * | `supabase-postgres-best-practices` | supabase | native | read | Postgres best practices maintained by Supabase, for Postgres running anywhere. Load this skill BEFORE writing  |
| * | `next-bundle-optimizer` | nextjs | native | read | Audit and reduce Next.js browser initial-load work. Use for slow route startup, oversized client bundles, dupl |

## Agents

| id | 모델 | 도구 | 호환 |
| --- | --- | --- | --- |
| `a11y-architect` | sonnet | Read, Write, Edit, Grep, Glob | prompt-only |
| `agent-evaluator` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `architect` | opus | Read, Grep, Glob | prompt-only |
| `build-error-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `chief-of-staff` | sonnet | Read, Grep, Glob, Bash, Edit, Write | prompt-only |
| `code-architect` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `code-explorer` | sonnet | Read, Grep, Glob | prompt-only |
| `code-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `code-simplifier` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `comment-analyzer` | haiku | Read, Grep, Glob | prompt-only |
| `conversation-analyzer` | haiku | Read, Grep | prompt-only |
| `cpp-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `cpp-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `csharp-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `dart-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `database-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `django-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `django-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `doc-updater` | haiku | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `docs-lookup` | haiku | Read, Grep, mcp__context7__resolve-library-id, mcp__context7__query-docs | prompt-only |
| `e2e-runner` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `fastapi-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `flutter-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `fsharp-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `gan-evaluator` | sonnet | Read, Write, Bash, Grep, Glob, mcp__playwright__browser_navigate, mcp__playwright__browser_click, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_snapshot, mcp__playwright__browser_type, mcp__playwright__browser_fill_form, mcp__playwright__browser_resize, mcp__playwright__browser_press_key | prompt-only |
| `gan-generator` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `gan-planner` | sonnet | Read, Write, Grep, Glob | prompt-only |
| `go-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `go-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `harmonyos-app-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `harness-optimizer` | sonnet | Read, Grep, Glob, Bash, Edit | prompt-only |
| `healthcare-reviewer` | opus | Read, Grep, Glob | prompt-only |
| `homelab-architect` | sonnet | Read, Grep | prompt-only |
| `java-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `java-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `kotlin-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `kotlin-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `loop-operator` | sonnet | Read, Grep, Glob, Bash, Edit | prompt-only |
| `marketing-agent` | sonnet | Read, Grep, Glob, WebSearch, WebFetch | prompt-only |
| `mle-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `network-architect` | sonnet | Read, Grep | prompt-only |
| `network-config-reviewer` | sonnet | Read, Grep | prompt-only |
| `network-troubleshooter` | sonnet | Read, Bash, Grep | prompt-only |
| `opensource-forker` | haiku | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `opensource-packager` | haiku | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `opensource-sanitizer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `performance-optimizer` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `php-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `planner` | opus | Read, Grep, Glob | prompt-only |
| `pr-test-analyzer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `python-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `pytorch-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `rag-pipeline-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `react-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `react-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `refactor-cleaner` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `rust-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `rust-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `security-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `seo-specialist` | sonnet | Read, Grep, Glob, WebSearch, WebFetch | prompt-only |
| `silent-failure-hunter` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `spec-miner` | opus | Read, Grep, Glob, Bash, Write | prompt-only |
| `swift-build-resolver` | sonnet | Read, Write, Edit, Bash, Grep, Glob | prompt-only |
| `swift-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `tdd-guide` | sonnet | Read, Write, Edit, Bash, Grep | prompt-only |
| `type-design-analyzer` | sonnet | Read, Grep, Glob | prompt-only |
| `typescript-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |
| `vue-reviewer` | sonnet | Read, Grep, Glob, Bash | prompt-only |

## Commands

| id | 변환 |
| --- | --- |
| `aside` | workflow |
| `auto-update` | workflow |
| `build-fix` | workflow |
| `checkpoint` | workflow |
| `code-review` | workflow |
| `cost-report` | workflow |
| `cpp-build` | workflow |
| `cpp-review` | workflow |
| `cpp-test` | workflow |
| `ecc-guide` | workflow |
| `epic-claim` | workflow |
| `epic-decompose` | workflow |
| `epic-publish` | workflow |
| `epic-review` | workflow |
| `epic-sync` | workflow |
| `epic-unblock` | workflow |
| `epic-validate` | workflow |
| `evolve` | workflow |
| `fastapi-review` | workflow |
| `feature-dev` | workflow |
| `flutter-build` | workflow |
| `flutter-review` | workflow |
| `flutter-test` | workflow |
| `gan-build` | workflow |
| `gan-design` | workflow |
| `go-build` | workflow |
| `go-review` | workflow |
| `go-test` | workflow |
| `gradle-build` | workflow |
| `harness-audit` | workflow |
| `hookify-configure` | workflow |
| `hookify-help` | workflow |
| `hookify-list` | workflow |
| `hookify` | workflow |
| `instinct-export` | workflow |
| `instinct-import` | workflow |
| `instinct-status` | workflow |
| `jira` | workflow |
| `kotlin-build` | workflow |
| `kotlin-review` | workflow |
| `kotlin-test` | workflow |
| `learn-eval` | workflow |
| `learn` | workflow |
| `loop-start` | workflow |
| `loop-status` | workflow |
| `marketing-campaign` | workflow |
| `model-route` | workflow |
| `multi-backend` | workflow |
| `multi-execute` | workflow |
| `multi-frontend` | workflow |
| `multi-plan` | workflow |
| `multi-workflow` | workflow |
| `orch-add-feature` | workflow |
| `orch-build-mvp` | workflow |
| `orch-change-feature` | workflow |
| `orch-fix-defect` | workflow |
| `orch-refine-code` | workflow |
| `orch-review` | workflow |
| `plan-canvas` | workflow |
| `plan-prd` | workflow |
| `plan` | workflow |
| `pm2` | workflow |
| `pr` | workflow |
| `project-init` | workflow |
| `projects` | workflow |
| `promote` | workflow |
| `prp-commit` | workflow |
| `prp-implement` | workflow |
| `prp-plan` | workflow |
| `prp-pr` | workflow |
| `prp-prd` | workflow |
| `prune` | workflow |
| `python-review` | workflow |
| `quality-gate` | workflow |
| `react-build` | workflow |
| `react-review` | workflow |
| `react-test` | workflow |
| `refactor-clean` | workflow |
| `resume-session` | workflow |
| `review-pr` | workflow |
| `rust-build` | workflow |
| `rust-review` | workflow |
| `rust-test` | workflow |
| `santa-loop` | workflow |
| `save-session` | workflow |
| `security-scan` | workflow |
| `sessions` | workflow |
| `setup-pm` | workflow |
| `skill-create` | workflow |
| `skill-health` | workflow |
| `test-coverage` | workflow |
| `update-codemaps` | workflow |
| `update-docs` | workflow |
| `vue-review` | workflow |

## Rules

| id | 제목 |
| --- | --- |
| `common/agents` | Agent Orchestration |
| `common/code-review` | Code Review Standards |
| `common/coding-style` | Coding Style |
| `common/development-workflow` | Development Workflow |
| `common/git-workflow` | Git Workflow |
| `common/hooks` | Hooks System |
| `common/patterns` | Common Patterns |
| `common/performance` | Performance Optimization |
| `common/security` | Security Guidelines |
| `common/testing` | Testing Requirements |
| `typescript/coding-style` | TypeScript/JavaScript Coding Style |
| `typescript/hooks` | TypeScript/JavaScript Hooks |
| `typescript/patterns` | TypeScript/JavaScript Patterns |
| `typescript/security` | TypeScript/JavaScript Security |
| `typescript/testing` | TypeScript/JavaScript Testing |
