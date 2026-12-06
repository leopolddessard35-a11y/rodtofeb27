# RoadToFeb27 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Local web app (Mac server + Safari on iPhone) that tracks an upper-body lean bulk until 2027-02-01.

**Architecture:** FastAPI + SQLModel/SQLite backend with pure-function services (volume, calorie engine, progression, consistency) and thin routers; React/Vite frontend compiled to `frontend/dist` and served by FastAPI on one port. iOS-inspired UI (grouped inset lists, large titles, translucent tab bar, SF system font, light/dark).

**Tech Stack:** Python ≥3.11, fastapi, uvicorn, sqlmodel, pydantic-settings, python-multipart, garminconnect, pyyaml, pytest, httpx · Node ≥20, React 18, react-router-dom, @tanstack/react-query, recharts, Vite, TypeScript.

**Spec:** `docs/specs/2026-12-06-roadtofeb27-design.md`

## Global Constraints

- Goal date `2027-02-01`; height 173 cm; `lower_body_rest = true`.
- Muscle groups exactly: `pecs`, `dos`, `epaules`, `bras`, `abdos`.
- Calorie rules: +150 if slope < +0.1 kg/wk over 10 d and intake ≥ target−100; −150 if slope > +0.4 kg/wk; cooldown 10 d; `insufficient_data` if < 5 weigh-ins in 10 d; Yazio insufficient if < 4 logged days of 7.
- Palier = trend rounded down to 0.5 kg held ≥ 14 d; consolidate if trend < palier − 0.5 (+100 kcal temporary).
- Week = Monday→Sunday; week "tenue" = ≥ 2 sessions of any kind.
- Effective set: non-warmup, reps > 0 (or duration > 0), RPE ≥ 6 when given; compensation `easy` = 0.5.
- Stagnation = 2 consecutive sessions not beating prior best Epley e1RM.
- All user-facing copy in French, encouraging, never red / never "streak broken".
- Data in `data/` (git-ignored): `roadtofeb27.sqlite`, `garth_tokens/`.

## Review Focus

1. Re-importing the same (or a larger, overlapping) Liftosaur export → no duplicate workouts; counts reported. (Task 2 test `test_reimport_is_idempotent`)
2. Liftosaur `Workout DateTime` is UTC → workout date must be the local date (configurable TZ, default `Europe/Paris`). (Task 2 test `test_utc_late_night_maps_to_local_date`)
3. Weights in `lb` → converted to kg. (Task 2 test `test_lb_converted_to_kg`)
4. Days with 0 kcal or no weigh-in → treated as missing, never as real values. (Task 4/5 tests)
5. Garmin tokens missing/expired → app still serves, status endpoint reports `needs_login`. (Task 4 test `test_status_without_tokens`)

---

### Task 1: Backend skeleton, DB, settings

**Files:** `backend/pyproject.toml`, `backend/app/{__init__,config,db,models,main}.py`, `backend/app/routers/settings.py`, `backend/tests/conftest.py`, `backend/tests/test_settings.py`

**Produces:** `get_settings() -> AppConfig` (data_dir, tz, goal_date); `engine`, `init_db()`, `get_session()`; SQLModel tables matching spec §7; `kv_get(session, key, default)`, `kv_set(session, key, value)`; `GET/PUT /api/settings` returning `{kcal_target, protein_target_g, start_weight_kg, key_lifts: list[str], lower_body_rest, onboarded}`; PUT with `kcal_target` inserts a `calorie_targets` row.

- [ ] Test: fresh DB → `GET /api/settings` → `onboarded == False`; PUT `{kcal_target: 2800, protein_target_g: 120}` → `onboarded == True` and one `calorie_targets` row.
- [ ] Implement; tests use temp `ROADTOFEB27_DATA_DIR`.
- [ ] Commit.

### Task 2: Muscle mapping + Liftosaur import

**Files:** `backend/app/services/{muscles,liftosaur_import}.py`, `backend/app/data/exercise_overrides.yaml`, `backend/app/routers/imports.py`, `backend/tests/fixtures/liftosaur_example.csv`, `backend/tests/test_liftosaur.py`, `backend/tests/test_muscles.py`

**Produces:** `map_muscles(target: list[str], synergist: list[str]) -> dict[str, float]` (max per group, target 1.0, synergist 0.5); `is_lower_body(target) -> bool`; `import_liftosaur_csv(session, content: bytes, filename) -> ImportResult{workouts_added, workouts_skipped, sets_added, lower_body_exercises: list[str], already_imported: bool}`; `POST /api/import/liftosaur` (multipart).

- [ ] Tests: `test_bench_maps_to_pecs` (Pectoralis Major target, Triceps+Deltoid synergist → pecs 1, bras .5, epaules .5); `test_reimport_is_idempotent`; `test_utc_late_night_maps_to_local_date` (`2026-12-05T23:30:00Z` → `2026-12-06` in Europe/Paris); `test_lb_converted_to_kg` (100 lb → 45.36); `test_skipped_sets_ignored`; `test_lower_body_flagged` (official example has Squat).
- [ ] Implement (csv stdlib; dedup_key = `liftosaur:<Workout DateTime>`).
- [ ] Commit.

### Task 3: Compensation sessions + weekly volume

**Files:** `backend/app/data/compensation_presets.yaml`, `backend/app/services/{compensation,volume}.py`, `backend/app/routers/workouts.py`, `backend/tests/test_compensation_volume.py`

**Produces:** `list_presets() -> list[Preset]`; `log_compensation(session, preset_id, date, adjustments: dict[str,int]|None) -> Workout`; `DELETE /api/workouts/{id}`; `weekly_volume(session, week_start) -> dict[str, float]`; `volume_history(session, weeks=8)`; `GET /api/compensation/presets`, `POST /api/compensation`, `GET /api/workouts`.

- [ ] Tests: Express preset (3 pompes hard, 2 gainage) → pecs 3, epaules 1.5, bras 1.5, abdos 2; easy halves; backdated date lands in right week; warmups excluded; RPE 5 excluded.
- [ ] Implement; dedup_key `compensation:<uuid>`.
- [ ] Commit.

### Task 4: Nutrition ingest + Garmin sync

**Files:** `backend/app/services/{yazio_import,garmin_sync}.py`, `backend/app/routers/{nutrition,garmin}.py`, `backend/scripts/{garmin_login,garmin_sync}.py`, `backend/tests/test_nutrition.py`, `backend/tests/test_garmin.py`

**Produces:** `ingest_nutrition(session, days, source)` (upsert; kcal 0/None → skip); `POST /api/nutrition/ingest`, `POST /api/nutrition/manual`, `GET /api/nutrition?days=28`; `GarminClientProtocol` with `get_daily(date) -> DailyData`; `sync_garmin(session, client, days=14) -> int`; `garmin_status() -> {"state": "ok"|"needs_login"|"error", "last_sync"}`; `POST /api/garmin/sync`; background hourly loop in `main.py` lifespan (skipped when no tokens).

- [ ] Tests: ingest twice updates; 0 kcal skipped; fake client sync upserts 14 rows; `test_status_without_tokens` → `needs_login` and `/api/dashboard` still 200.
- [ ] Implement real client adapter wrapping `garminconnect.Garmin` (login with `tokenstore`), each metric fetched defensively.
- [ ] Commit.

### Task 5: Calorie engine + paliers

**Files:** `backend/app/services/calorie_engine.py`, `backend/app/routers/recommendations.py`, `backend/tests/test_calorie_engine.py`

**Produces (pure):** `trend_series(weights: dict[date,float]) -> dict[date,float]` (7-day trailing mean of available weigh-ins); `slope_kg_per_week(trend, end, days=14) -> float|None`; `current_palier(trend, today) -> Palier|None {level_kg, since, days_held}`; `evaluate(today, weights, kcal_by_day, steps_by_day, target_kcal, last_applied_on) -> Recommendation {kind, delta_kcal, trend_kg_per_week, message, notes}`. Router: `GET /api/recommendation` (persists pending if new kind), `POST /api/recommendation/{id}/apply|dismiss`.

- [ ] Tests: flat weight + intake on target → increase +150; flat + under target → hold with tips; +0.6 kg/wk → decrease −150; 3 weigh-ins → insufficient_data; applied 5 d ago → hold (cooldown); trend 0.6 below palier → consolidate +100; steps +3500 → note present.
- [ ] Implement.
- [ ] Commit.

### Task 6: Progression, consistency, dashboard API

**Files:** `backend/app/services/{progression,consistency}.py`, `backend/app/routers/dashboard.py`, `backend/tests/test_progression_consistency.py`

**Produces:** `epley(w, reps)`; `key_lift_history(session, names) -> list[{exercise, sessions:[{date,e1rm,best_set}], stalled: bool}]` (pull-ups add bodyweight); `weeks_summary(session, start, today) -> {weeks:[{start, sessions, held}], held_count, total}`; `GET /api/dashboard` → `{days_left, goal_date, weeks, active_days_month, weight:{trend, slope, palier, points}, recommendation, volume_week, key_lifts, stall_alert, garmin, message_of_day}`.

- [ ] Tests: 2 non-improving sessions → stalled; improving → not; 2 sessions in week → held; days_left on 2026-12-06 = 57.
- [ ] Implement.
- [ ] Commit.

### Task 7: Frontend (iOS-style)

**Files:** `frontend/{package.json,vite.config.ts,tsconfig.json,index.html}`, `frontend/public/{manifest.webmanifest,icon.svg}`, `frontend/src/{main.tsx,App.tsx,api.ts,styles.css}`, `frontend/src/pages/{Today,Training,Nutrition,Settings,Onboarding}.tsx`, `frontend/src/components/*`.

- [ ] Large titles, grouped inset cards, floating translucent tab bar (4 tabs), sheet for compensation presets with undo toast, ring for weekly consistency, recharts trend chart (thick trend line, pale daily dots, palier reference line), drag-and-drop + file picker import.
- [ ] `npm run build` passes; Playwright screenshots at 390×844 and 1280×800 with seeded demo data look right.
- [ ] Commit.

### Task 8: Packaging

**Files:** `run.sh`, `macos/com.roadtofeb27.plist`, `macos/install_autostart.sh`, `shortcuts/yazio_shortcut.md`, `backend/scripts/seed_demo.py`, `README.md`.

- [ ] `./run.sh` from clean checkout builds and serves; `seed_demo.py` populates 6 weeks; full pytest green.
- [ ] Commit.
