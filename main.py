"""FastAPI server for Penguin ML Studio."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Literal

import pandas as pd
import uvicorn
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from ml_engine import PenguinStudioEngine

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(
    title="Penguin ML Studio",
    description="Antarctic Research Lab interface for Palmer Penguins exploratory analysis and body mass prediction.",
    version="2.0.0",
)

# Initialize engine from bundled CSV at startup
engine_state: dict[str, PenguinStudioEngine] = {
    "active": PenguinStudioEngine.from_default_csv(),
}


def get_engine() -> PenguinStudioEngine:
    return engine_state["active"]


class PredictionRequest(BaseModel):
    species: str = Field(..., min_length=1, max_length=64)
    island: str = Field(..., min_length=1, max_length=64)
    sex: str = Field(..., min_length=1, max_length=32)
    bill_length_mm: float = Field(..., ge=10.0, le=100.0)
    bill_depth_mm: float = Field(..., ge=5.0, le=45.0)
    flipper_length_mm: float = Field(..., ge=100.0, le=300.0)


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(index_path)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    eng = get_engine()
    return {"status": "ok", "dataset": eng.dataset_name}


@app.get("/api/overview")
def api_overview() -> dict:
    return get_engine().get_overview()


@app.get("/api/explorer")
def api_explorer(
    state: Literal["raw", "cleaned", "compare"] = Query(default="raw"),
    species: str = Query(default="ALL"),
    island: str = Query(default="ALL"),
    sex: str = Query(default="ALL"),
    feature: str = Query(default="body_mass_g"),
    x_axis: str = Query(default="flipper_length_mm"),
    y_axis: str = Query(default="body_mass_g"),
) -> dict:
    return get_engine().get_explorer_data(
        state=state,
        species=species,
        island=island,
        sex=sex,
        feature=feature,
        x_axis=x_axis,
        y_axis=y_axis,
    )


@app.get("/api/preprocessing")
def api_preprocessing() -> dict:
    return get_engine().get_preprocessing_details()


@app.get("/api/prediction/schema")
def api_prediction_schema() -> dict:
    return get_engine().get_prediction_schema()


@app.post("/api/predict")
def api_predict(payload: PredictionRequest) -> dict:
    try:
        return get_engine().predict(
            species=payload.species,
            island=payload.island,
            sex=payload.sex,
            bill_length_mm=payload.bill_length_mm,
            bill_depth_mm=payload.bill_depth_mm,
            flipper_length_mm=payload.flipper_length_mm,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/performance")
def api_performance() -> dict:
    return get_engine().get_performance()


@app.post("/api/dataset/upload")
async def api_upload_dataset(file: UploadFile = File(...)) -> dict:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
        new_engine = PenguinStudioEngine.from_dataframe(df, dataset_name=file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV file: {exc}") from exc

    engine_state["active"] = new_engine
    return {
        "status": "loaded",
        "dataset_name": new_engine.dataset_name,
        "rows": int(len(new_engine.raw_df)),
        "metrics": new_engine.metrics,
    }


@app.post("/api/dataset/reset")
def api_reset_dataset() -> dict:
    default_engine = PenguinStudioEngine.from_default_csv()
    engine_state["active"] = default_engine
    return {
        "status": "reset",
        "dataset_name": default_engine.dataset_name,
        "rows": int(len(default_engine.raw_df)),
        "metrics": default_engine.metrics,
    }


@app.get("/api/export/cleaned.csv", response_class=PlainTextResponse)
def api_export_cleaned() -> PlainTextResponse:
    csv_text = get_engine().export_cleaned_csv()
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="penguins_cleaned.csv"'},
    )


@app.get("/api/export/predictions.csv", response_class=PlainTextResponse)
def api_export_predictions() -> PlainTextResponse:
    csv_text = get_engine().export_predictions_csv()
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="penguin_test_predictions.csv"'},
    )


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=False)
