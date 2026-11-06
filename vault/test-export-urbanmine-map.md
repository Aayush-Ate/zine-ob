---
id: "test-export-urbanmine-map"
title: "UrbanMine Backend Map (Test Export)"
date: "October 12, 2026"
updatedAt: "2026-10-12T10:30:00.000Z"
tags: ["Test", "Export"]
layoutType: "editorial"
links: []
vaultId: "vault-local"
archived: false
shared: false
noteType: "note"
---
# UrbanMine Backend Map (after restructure, Oct 2026)

`main.py` (230 lines) is routes only. Import map:

- `catalog.py` — MATERIAL_META, WORLD_PROMPTS, WORLD_IGNORE, WORLD_NONCON, COCO_TO_MATERIAL, FULL_QTY, CLIP_GATE. Change prices/prompts here.
- `vision.py` — yolo_infer, world_infer, visual_estimate, clip_check, detect_materials, downscale_for_ai, _last_debug. All AI lives here.
- `store.py` — load_db, save_db, seed_if_empty, DATA_FILE, UPLOAD_DIR.
- `scoring.py` — haversine_km, qty_for, match_score (40/25/20/15).
- `schemas.py` — ListingConfirm, ListingPatch, MatchRequest, BuyerRequest, RequestPatch.
- `main.py` — FastAPI app + 12 routes (/health, /analyze, /listings x4, /match, /requests x3, /impact, /materials) + /uploads mount.

Run: `cd backend && /opt/homebrew/anaconda3/bin/python -m uvicorn main:app --port 8000`
Debug a photo: `POST /api/analyze?debug=1` + `debug=true` → world_raw, coco_raw, clip_frame_p, rejected, fallback_used.
