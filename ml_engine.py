"""Core data management, preprocessing comparison, and ML pipeline for Penguin ML Studio."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

NUMERIC_FEATURES = ["bill_length_mm", "bill_depth_mm", "flipper_length_mm"]
TARGET = "body_mass_g"
CATEGORICAL_FEATURES = ["species", "island", "sex"]
ALL_NUMERIC = NUMERIC_FEATURES + [TARGET]
REQUIRED_COLUMNS = ["species", "island", "bill_length_mm", "bill_depth_mm", "flipper_length_mm", "body_mass_g", "sex"]

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DATASET_CANDIDATES = [
    BASE_DIR / "penguins(2) (1).csv",
    BASE_DIR / "penguins(2).csv",
    BASE_DIR / "penguins.csv",
]

SPECIES_ORDER = ["Adelie", "Gentoo", "Chinstrap"]


def resolve_default_dataset_path() -> Path:
    """Locate the bundled Palmer Penguins CSV without modifying it."""
    for candidate in DEFAULT_DATASET_CANDIDATES:
        if candidate.exists():
            return candidate
    raise FileNotFoundError(
        "No penguins CSV found beside main.py (expected penguins(2) (1).csv, penguins(2).csv, or penguins.csv)."
    )


def _safe_float(val: Any) -> float | None:
    if val is None or pd.isna(val):
        return None
    f = float(val)
    return None if (np.isnan(f) or np.isinf(f)) else f


def _safe_round(val: Any, digits: int = 3) -> float | None:
    f = _safe_float(val)
    return None if f is None else round(f, digits)


def _normalize_raw_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Preserve raw observations and missing values while ensuring canonical column types."""
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset is missing required columns: {', '.join(missing)}")

    raw = df[REQUIRED_COLUMNS].copy()
    for col in ALL_NUMERIC:
        raw[col] = pd.to_numeric(raw[col], errors="coerce")
    for col in CATEGORICAL_FEATURES:
        # Preserve actual NaN/empty strings as missing rather than string 'nan'
        raw[col] = raw[col].where(raw[col].notna(), np.nan)
        mask = raw[col].notna()
        raw.loc[mask, col] = raw.loc[mask, col].astype(str).str.strip()
        raw.loc[raw[col] == "", col] = np.nan
    return raw


def _build_exploratory_cleaned(raw: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any], list[list[str]]]:
    """
    Create the human-readable cleaned dataset (dataset-level imputation in place)
    for Before/After EDA comparison without mutating `raw`.
    Returns (cleaned_df, imputation_details, imputed_cols_per_row).
    """
    cleaned = raw.copy()
    imputation_details: dict[str, Any] = {}
    imputed_cols: list[list[str]] = [[] for _ in range(len(raw))]

    for col in ALL_NUMERIC:
        na_mask = cleaned[col].isna()
        median_val = float(cleaned[col].median()) if cleaned[col].notna().any() else 0.0
        cleaned.loc[na_mask, col] = median_val
        for idx in np.where(na_mask)[0]:
            imputed_cols[idx].append(col)
        imputation_details[col] = {
            "strategy": "median",
            "fill_value": round(median_val, 3),
            "missing_count": int(na_mask.sum()),
        }

    for col in CATEGORICAL_FEATURES:
        na_mask = cleaned[col].isna()
        mode_series = cleaned[col].mode(dropna=True)
        fill_val = str(mode_series.iloc[0]) if not mode_series.empty else "Unknown"
        cleaned.loc[na_mask, col] = fill_val
        for idx in np.where(na_mask)[0]:
            imputed_cols[idx].append(col)
        imputation_details[col] = {
            "strategy": "mode",
            "fill_value": fill_val,
            "missing_count": int(na_mask.sum()),
        }

    return cleaned, imputation_details, imputed_cols


def _compute_legacy_baseline(raw: pd.DataFrame, cleaned: pd.DataFrame) -> dict[str, Any]:
    """
    Reproduce the original notebook/Streamlit pre-split preprocessing procedure
    solely for transparent scientific comparison and leakage auditing.
    """
    encoded = pd.get_dummies(cleaned, columns=CATEGORICAL_FEATURES, drop_first=True, dtype=int)
    X = encoded.drop(columns=[TARGET])
    y = encoded[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    legacy_model = LinearRegression()
    legacy_model.fit(X_train, y_train)
    pred = legacy_model.predict(X_test)
    return {
        "n_total": int(len(encoded)),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "n_features": int(X.shape[1]),
        "mae": round(float(mean_absolute_error(y_test, pred)), 2),
        "mse": round(float(mean_squared_error(y_test, pred)), 2),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, pred))), 2),
        "r2": round(float(r2_score(y_test, pred)), 3),
        "r2_exact": float(r2_score(y_test, pred)),
        "note": (
            "Original notebook & Streamlit baseline: filled missing values (including 2 missing body_mass_g targets) "
            "and ran get_dummies() on the full 344-row dataset before train_test_split."
        ),
    }


def _describe_numeric(df: pd.DataFrame, cols: list[str]) -> list[dict[str, Any]]:
    stats = []
    for col in cols:
        series = df[col]
        valid = series.dropna()
        n_total = len(series)
        n_missing = int(series.isna().sum())
        stats.append({
            "column": col,
            "count": int(len(valid)),
            "missing": n_missing,
            "missing_pct": round((n_missing / n_total) * 100, 2) if n_total else 0.0,
            "mean": _safe_round(valid.mean(), 2) if len(valid) else None,
            "std": _safe_round(valid.std(ddof=1), 2) if len(valid) > 1 else None,
            "min": _safe_round(valid.min(), 2) if len(valid) else None,
            "q25": _safe_round(valid.quantile(0.25), 2) if len(valid) else None,
            "median": _safe_round(valid.median(), 2) if len(valid) else None,
            "q75": _safe_round(valid.quantile(0.75), 2) if len(valid) else None,
            "max": _safe_round(valid.max(), 2) if len(valid) else None,
        })
    return stats


def _ordered_categories(values: list[str], preferred: list[str] | None = None) -> list[str]:
    if preferred:
        ordered = [v for v in preferred if v in values]
        rest = sorted(v for v in values if v not in ordered)
        return ordered + rest
    return sorted(values)


@dataclass
class PenguinStudioEngine:
    """Holds raw data, exploratory cleaned data, and the leakage-free fitted ML pipeline."""

    dataset_name: str
    raw_df: pd.DataFrame
    cleaned_df: pd.DataFrame
    exploratory_imputation: dict[str, Any]
    imputed_cols_per_row: list[list[str]]
    pipeline: Pipeline
    feature_names_out: list[str]
    train_df: pd.DataFrame
    test_df: pd.DataFrame
    y_train: pd.Series
    y_test: pd.Series
    y_pred_test: np.ndarray
    X_train_encoded: pd.DataFrame
    X_test_encoded: pd.DataFrame
    metrics: dict[str, Any]
    legacy_baseline: dict[str, Any]
    dropped_missing_target_rows: int
    train_imputation_stats: dict[str, Any]
    ohe_categories: dict[str, dict[str, Any]]

    @classmethod
    def from_dataframe(cls, df: pd.DataFrame, dataset_name: str = "penguins(2) (1).csv") -> "PenguinStudioEngine":
        raw = _normalize_raw_dataframe(df)
        cleaned, exp_imputation, imputed_cols = _build_exploratory_cleaned(raw)
        legacy = _compute_legacy_baseline(raw, cleaned)

        # Supervised modeling excludes observations missing the ground-truth target
        observed_mask = raw[TARGET].notna()
        dropped_target_count = int((~observed_mask).sum())
        supervised_df = raw.loc[observed_mask].copy()
        if len(supervised_df) < 10:
            raise ValueError("Dataset must have at least 10 observations with non-missing body_mass_g.")

        X = supervised_df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
        y = supervised_df[TARGET]
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        preprocessor = ColumnTransformer(
            transformers=[
                ("num", SimpleImputer(strategy="median"), NUMERIC_FEATURES),
                (
                    "cat",
                    Pipeline([
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("encoder", OneHotEncoder(drop="first", handle_unknown="ignore", sparse_output=False)),
                    ]),
                    CATEGORICAL_FEATURES,
                ),
            ],
            verbose_feature_names_out=False,
        )

        pipeline = Pipeline([
            ("preprocessor", preprocessor),
            ("regressor", LinearRegression()),
        ])
        pipeline.fit(X_train, y_train)

        y_pred_test = pipeline.predict(X_test)
        feature_names = [str(name) for name in pipeline.named_steps["preprocessor"].get_feature_names_out()]

        X_train_enc_arr = pipeline.named_steps["preprocessor"].transform(X_train)
        X_test_enc_arr = pipeline.named_steps["preprocessor"].transform(X_test)
        X_train_encoded = pd.DataFrame(X_train_enc_arr, columns=feature_names, index=X_train.index)
        X_test_encoded = pd.DataFrame(X_test_enc_arr, columns=feature_names, index=X_test.index)

        num_imp = pipeline.named_steps["preprocessor"].named_transformers_["num"]
        cat_pipe = pipeline.named_steps["preprocessor"].named_transformers_["cat"]
        cat_imp = cat_pipe.named_steps["imputer"]
        cat_ohe = cat_pipe.named_steps["encoder"]

        train_imputation_stats = {}
        for col, med in zip(NUMERIC_FEATURES, num_imp.statistics_):
            train_imputation_stats[col] = {
                "strategy": "median (fitted on X_train)",
                "fill_value": round(float(med), 3),
                "train_missing": int(X_train[col].isna().sum()),
                "test_missing": int(X_test[col].isna().sum()),
            }
        for col, mode_val in zip(CATEGORICAL_FEATURES, cat_imp.statistics_):
            train_imputation_stats[col] = {
                "strategy": "mode (fitted on X_train)",
                "fill_value": str(mode_val),
                "train_missing": int(X_train[col].isna().sum()),
                "test_missing": int(X_test[col].isna().sum()),
            }

        ohe_categories = {}
        for col, cats in zip(CATEGORICAL_FEATURES, cat_ohe.categories_):
            cats_list = [str(c) for c in cats]
            ohe_categories[col] = {
                "all_categories": cats_list,
                "reference_dropped": cats_list[0] if cats_list else None,
                "encoded_columns": [f"{col}_{c}" for c in cats_list[1:]],
            }

        mae = float(mean_absolute_error(y_test, y_pred_test))
        mse = float(mean_squared_error(y_test, y_pred_test))
        rmse = float(np.sqrt(mse))
        r2 = float(r2_score(y_test, y_pred_test))

        metrics = {
            "mae": round(mae, 2),
            "mse": round(mse, 2),
            "rmse": round(rmse, 2),
            "r2": round(r2, 3),
            "r2_exact": r2,
            "n_total_raw": int(len(raw)),
            "n_supervised": int(len(supervised_df)),
            "n_dropped_missing_target": dropped_target_count,
            "n_train": int(len(X_train)),
            "n_test": int(len(X_test)),
            "n_encoded_features": int(len(feature_names)),
        }

        return cls(
            dataset_name=dataset_name,
            raw_df=raw,
            cleaned_df=cleaned,
            exploratory_imputation=exp_imputation,
            imputed_cols_per_row=imputed_cols,
            pipeline=pipeline,
            feature_names_out=feature_names,
            train_df=X_train,
            test_df=X_test,
            y_train=y_train,
            y_test=y_test,
            y_pred_test=y_pred_test,
            X_train_encoded=X_train_encoded,
            X_test_encoded=X_test_encoded,
            metrics=metrics,
            legacy_baseline=legacy,
            dropped_missing_target_rows=dropped_target_count,
            train_imputation_stats=train_imputation_stats,
            ohe_categories=ohe_categories,
        )

    @classmethod
    def from_default_csv(cls) -> "PenguinStudioEngine":
        path = resolve_default_dataset_path()
        df = pd.read_csv(path)
        return cls.from_dataframe(df, dataset_name=path.name)

    def get_overview(self) -> dict[str, Any]:
        species_counts = self.raw_df["species"].value_counts(dropna=False).to_dict()
        species_summary = []
        for sp in _ordered_categories(list(species_counts.keys()), SPECIES_ORDER):
            sp_df = self.raw_df[self.raw_df["species"] == sp]
            mass = sp_df[TARGET].dropna()
            flipper = sp_df["flipper_length_mm"].dropna()
            bill_l = sp_df["bill_length_mm"].dropna()
            bill_d = sp_df["bill_depth_mm"].dropna()
            species_summary.append({
                "species": sp,
                "count": int(len(sp_df)),
                "pct": round((len(sp_df) / len(self.raw_df)) * 100, 1),
                "islands": sorted(sp_df["island"].dropna().unique().tolist()),
                "mass_mean": _safe_round(mass.mean(), 1),
                "mass_median": _safe_round(mass.median(), 1),
                "mass_min": _safe_round(mass.min(), 1),
                "mass_q25": _safe_round(mass.quantile(0.25), 1),
                "mass_q75": _safe_round(mass.quantile(0.75), 1),
                "mass_max": _safe_round(mass.max(), 1),
                "flipper_median": _safe_round(flipper.median(), 1),
                "bill_length_median": _safe_round(bill_l.median(), 1),
                "bill_depth_median": _safe_round(bill_d.median(), 1),
            })

        return {
            "dataset_name": self.dataset_name,
            "dataset_stats": {
                "total_rows": int(len(self.raw_df)),
                "supervised_rows": self.metrics["n_supervised"],
                "dropped_missing_target": self.dropped_missing_target_rows,
                "total_columns": int(self.raw_df.shape[1]),
                "input_features": len(NUMERIC_FEATURES) + len(CATEGORICAL_FEATURES),
                "encoded_features": self.metrics["n_encoded_features"],
                "species_count": int(self.raw_df["species"].nunique(dropna=True)),
                "island_count": int(self.raw_df["island"].nunique(dropna=True)),
                "raw_missing_cells": int(self.raw_df.isna().sum().sum()),
                "raw_rows_with_missing": int(self.raw_df.isna().any(axis=1).sum()),
                "duplicate_rows": int(self.raw_df.duplicated().sum()),
                "target": TARGET,
                "model_type": "Linear Regression (scikit-learn Pipeline)",
            },
            "metrics": self.metrics,
            "legacy_baseline": self.legacy_baseline,
            "species_summary": species_summary,
            "preview_scatter": [
                {
                    "actual": round(float(act), 1),
                    "predicted": round(float(pred), 1),
                    "species": str(sp),
                }
                for act, pred, sp in zip(self.y_test.values, self.y_pred_test, self.test_df["species"].values)
            ],
        }

    def _filter_indices(self, df: pd.DataFrame, species: str, island: str, sex: str) -> pd.Series:
        mask = pd.Series(True, index=df.index)
        if species and species != "ALL":
            mask &= df["species"] == species
        if island and island != "ALL":
            mask &= df["island"] == island
        if sex and sex != "ALL":
            if sex == "MISSING":
                mask &= df["sex"].isna()
            else:
                mask &= df["sex"] == sex
        return mask

    def _compute_histogram(
        self,
        raw_vals: pd.Series,
        clean_vals: pd.Series,
        raw_species: pd.Series,
        clean_species: pd.Series,
        bins: int = 16,
    ) -> dict[str, Any]:
        combined = pd.concat([raw_vals.dropna(), clean_vals.dropna()])
        if combined.empty:
            return {"edges": [], "raw_bins": [], "cleaned_bins": [], "min": None, "max": None}

        vmin = float(combined.min())
        vmax = float(combined.max())
        if vmin == vmax:
            vmin -= 1.0
            vmax += 1.0

        edges = np.linspace(vmin, vmax, bins + 1)
        species_list = _ordered_categories(
            list(set(raw_species.dropna().unique()).union(set(clean_species.dropna().unique()))),
            SPECIES_ORDER,
        )

        def bin_series(vals: pd.Series, sp_series: pd.Series) -> list[dict[str, Any]]:
            valid_mask = vals.notna()
            v = vals[valid_mask].values
            s = sp_series[valid_mask].astype(str).values
            out = []
            for i in range(bins):
                lo, hi = float(edges[i]), float(edges[i + 1])
                if i == bins - 1:
                    in_bin = (v >= lo) & (v <= hi)
                else:
                    in_bin = (v >= lo) & (v < hi)
                by_sp = {sp: int(np.sum(in_bin & (s == sp))) for sp in species_list}
                out.append({
                    "x0": round(lo, 2),
                    "x1": round(hi, 2),
                    "total": int(np.sum(in_bin)),
                    "by_species": by_sp,
                })
            return out

        return {
            "edges": [round(float(e), 2) for e in edges],
            "min": round(vmin, 2),
            "max": round(vmax, 2),
            "species_order": species_list,
            "raw_bins": bin_series(raw_vals, raw_species),
            "cleaned_bins": bin_series(clean_vals, clean_species),
        }

    def _box_stats_by_species(self, df: pd.DataFrame, feature: str) -> list[dict[str, Any]]:
        out = []
        species_list = _ordered_categories(df["species"].dropna().unique().tolist(), SPECIES_ORDER)
        for sp in species_list:
            vals = df.loc[df["species"] == sp, feature].dropna()
            if vals.empty:
                continue
            out.append({
                "species": sp,
                "count": int(len(vals)),
                "min": round(float(vals.min()), 2),
                "q1": round(float(vals.quantile(0.25)), 2),
                "median": round(float(vals.median()), 2),
                "q3": round(float(vals.quantile(0.75)), 2),
                "max": round(float(vals.max()), 2),
                "mean": round(float(vals.mean()), 2),
            })
        return out

    def get_explorer_data(
        self,
        state: str = "raw",
        species: str = "ALL",
        island: str = "ALL",
        sex: str = "ALL",
        feature: str = "body_mass_g",
        x_axis: str = "flipper_length_mm",
        y_axis: str = "body_mass_g",
    ) -> dict[str, Any]:
        if state not in {"raw", "cleaned", "compare"}:
            state = "raw"
        if feature not in ALL_NUMERIC:
            feature = TARGET
        if x_axis not in ALL_NUMERIC:
            x_axis = "flipper_length_mm"
        if y_axis not in ALL_NUMERIC:
            y_axis = TARGET

        raw_mask = self._filter_indices(self.raw_df, species, island, sex)
        clean_mask = self._filter_indices(self.cleaned_df, species, island, sex)

        raw_sub = self.raw_df.loc[raw_mask]
        clean_sub = self.cleaned_df.loc[clean_mask]
        active_sub = raw_sub if state == "raw" else clean_sub

        # Missing counts per column (across filtered slice AND full dataset context)
        missing_by_column = []
        for col in REQUIRED_COLUMNS:
            raw_miss = int(raw_sub[col].isna().sum())
            clean_miss = int(clean_sub[col].isna().sum())
            n_raw_sub = len(raw_sub)
            n_clean_sub = len(clean_sub)
            imp_info = self.exploratory_imputation[col]
            missing_by_column.append({
                "column": col,
                "dtype": "numeric" if col in ALL_NUMERIC else "categorical",
                "raw_missing": raw_miss,
                "raw_missing_pct": round((raw_miss / n_raw_sub) * 100, 2) if n_raw_sub else 0.0,
                "cleaned_missing": clean_miss,
                "cleaned_missing_pct": round((clean_miss / n_clean_sub) * 100, 2) if n_clean_sub else 0.0,
                "strategy": imp_info["strategy"],
                "fill_value": imp_info["fill_value"],
                "full_raw_missing": imp_info["missing_count"],
            })

        # Categorical breakdowns for raw vs cleaned
        categorical_distributions = {}
        for col in CATEGORICAL_FEATURES:
            raw_counts = raw_sub[col].fillna("Missing").value_counts().to_dict()
            clean_counts = clean_sub[col].fillna("Missing").value_counts().to_dict()
            preferred = SPECIES_ORDER if col == "species" else None
            all_cats = _ordered_categories(
                list(set(raw_counts.keys()).union(set(clean_counts.keys())) - {"Missing"}),
                preferred,
            )
            if "Missing" in raw_counts or "Missing" in clean_counts:
                all_cats.append("Missing")
            categorical_distributions[col] = [
                {
                    "category": cat,
                    "raw_count": int(raw_counts.get(cat, 0)),
                    "cleaned_count": int(clean_counts.get(cat, 0)),
                    "delta": int(clean_counts.get(cat, 0)) - int(raw_counts.get(cat, 0)),
                }
                for cat in all_cats
            ]

        histogram = self._compute_histogram(
            raw_sub[feature],
            clean_sub[feature],
            raw_sub["species"],
            clean_sub["species"],
            bins=16,
        )

        # Scatter points
        def extract_scatter(df_slice: pd.DataFrame, is_cleaned: bool) -> list[dict[str, Any]]:
            pts = []
            for idx, row in df_slice.iterrows():
                xv = _safe_float(row[x_axis])
                yv = _safe_float(row[y_axis])
                if xv is None or yv is None:
                    continue
                imp_list = self.imputed_cols_per_row[int(idx)] if is_cleaned else []
                pts.append({
                    "row_index": int(idx),
                    "x": round(xv, 2),
                    "y": round(yv, 2),
                    "species": str(row["species"]),
                    "island": str(row["island"]),
                    "sex": None if pd.isna(row["sex"]) else str(row["sex"]),
                    "bill_length_mm": _safe_round(row["bill_length_mm"], 2),
                    "bill_depth_mm": _safe_round(row["bill_depth_mm"], 2),
                    "flipper_length_mm": _safe_round(row["flipper_length_mm"], 1),
                    "body_mass_g": _safe_round(row["body_mass_g"], 1),
                    "imputed_fields": imp_list,
                    "has_imputed": len(imp_list) > 0,
                })
            return pts

        scatter_raw = extract_scatter(raw_sub, is_cleaned=False)
        scatter_cleaned = extract_scatter(clean_sub, is_cleaned=True)

        # Table records for active state
        records = []
        for idx, row in active_sub.iterrows():
            imp_list = self.imputed_cols_per_row[int(idx)]
            records.append({
                "row_index": int(idx),
                "species": None if pd.isna(row["species"]) else str(row["species"]),
                "island": None if pd.isna(row["island"]) else str(row["island"]),
                "bill_length_mm": _safe_round(row["bill_length_mm"], 2),
                "bill_depth_mm": _safe_round(row["bill_depth_mm"], 2),
                "flipper_length_mm": _safe_round(row["flipper_length_mm"], 1),
                "body_mass_g": _safe_round(row["body_mass_g"], 1),
                "sex": None if pd.isna(row["sex"]) else str(row["sex"]),
                "imputed_fields": imp_list if state != "raw" else [],
                "raw_missing_fields": imp_list,
            })

        def slice_meta(df_slice: pd.DataFrame) -> dict[str, Any]:
            n_rows = int(len(df_slice))
            n_cols = int(df_slice.shape[1])
            miss_cells = int(df_slice.isna().sum().sum())
            total_cells = n_rows * n_cols
            return {
                "rows": n_rows,
                "columns": n_cols,
                "missing_cells": miss_cells,
                "missing_pct": round((miss_cells / total_cells) * 100, 2) if total_cells else 0.0,
                "rows_with_missing": int(df_slice.isna().any(axis=1).sum()),
                "duplicate_rows": int(df_slice.duplicated().sum()),
                "species_count": int(df_slice["species"].nunique(dropna=True)),
            }

        raw_meta = slice_meta(raw_sub)
        cleaned_meta = slice_meta(clean_sub)

        return {
            "state": state,
            "filters": {
                "species": species,
                "island": island,
                "sex": sex,
                "feature": feature,
                "x_axis": x_axis,
                "y_axis": y_axis,
            },
            "filter_options": {
                "species": _ordered_categories(self.raw_df["species"].dropna().unique().tolist(), SPECIES_ORDER),
                "islands": sorted(self.raw_df["island"].dropna().unique().tolist()),
                "sexes": sorted(self.raw_df["sex"].dropna().unique().tolist()),
            },
            "state_meta": raw_meta if state == "raw" else cleaned_meta,
            "comparison_meta": {
                "raw": raw_meta,
                "cleaned": cleaned_meta,
                "cells_imputed_in_slice": raw_meta["missing_cells"] - cleaned_meta["missing_cells"],
                "rows_preserved": raw_meta["rows"] == cleaned_meta["rows"],
                "note": (
                    "Cleaning fills missing cells in place (median for numeric, mode for categorical); "
                    "no rows are dropped during exploratory cleaning."
                ),
            },
            "missing_by_column": missing_by_column,
            "numeric_summary": {
                "raw": _describe_numeric(raw_sub, ALL_NUMERIC),
                "cleaned": _describe_numeric(clean_sub, ALL_NUMERIC),
            },
            "categorical_distributions": categorical_distributions,
            "histogram": histogram,
            "box_stats": {
                "raw": self._box_stats_by_species(raw_sub, feature),
                "cleaned": self._box_stats_by_species(clean_sub, feature),
            },
            "scatter": {
                "raw": scatter_raw,
                "cleaned": scatter_cleaned,
                "active": scatter_raw if state == "raw" else scatter_cleaned,
            },
            "records": records,
        }

    def get_preprocessing_details(self) -> dict[str, Any]:
        # Sample encoded rows from X_train_encoded (paired with original X_train rows)
        sample_indices = self.X_train_encoded.index[:10]
        encoded_preview = []
        for idx in sample_indices:
            orig_row = self.train_df.loc[idx]
            enc_row = self.X_train_encoded.loc[idx]
            encoded_preview.append({
                "row_index": int(idx),
                "raw_input": {
                    "species": str(orig_row["species"]),
                    "island": str(orig_row["island"]),
                    "sex": None if pd.isna(orig_row["sex"]) else str(orig_row["sex"]),
                    "bill_length_mm": _safe_round(orig_row["bill_length_mm"], 2),
                    "bill_depth_mm": _safe_round(orig_row["bill_depth_mm"], 2),
                    "flipper_length_mm": _safe_round(orig_row["flipper_length_mm"], 1),
                },
                "encoded_features": {col: round(float(enc_row[col]), 2) for col in self.feature_names_out},
                "target_body_mass_g": round(float(self.y_train.loc[idx]), 1),
            })

        # Rows in raw that had missing values
        missing_rows = []
        for idx, imp_cols in enumerate(self.imputed_cols_per_row):
            if not imp_cols:
                continue
            r_raw = self.raw_df.iloc[idx]
            r_clean = self.cleaned_df.iloc[idx]
            missing_rows.append({
                "row_index": idx,
                "species": str(r_raw["species"]),
                "island": str(r_raw["island"]),
                "missing_columns": imp_cols,
                "excluded_from_supervised_training": bool(pd.isna(r_raw[TARGET])),
                "raw_values": {c: _safe_round(r_raw[c], 2) if c in ALL_NUMERIC else (None if pd.isna(r_raw[c]) else str(r_raw[c])) for c in REQUIRED_COLUMNS},
                "exploratory_cleaned_values": {c: _safe_round(r_clean[c], 2) if c in ALL_NUMERIC else str(r_clean[c]) for c in REQUIRED_COLUMNS},
            })

        return {
            "stages": [
                {
                    "id": "raw",
                    "order": 1,
                    "title": "Raw Dataset",
                    "shape": [int(self.raw_df.shape[0]), int(self.raw_df.shape[1])],
                    "missing_cells": int(self.raw_df.isna().sum().sum()),
                    "summary": "Unmodified CSV observations preserving all missing measurements and missing sex labels.",
                },
                {
                    "id": "cleaning",
                    "order": 2,
                    "title": "Missing-Value Handling",
                    "shape": [int(self.cleaned_df.shape[0]), int(self.cleaned_df.shape[1])],
                    "missing_cells": int(self.cleaned_df.isna().sum().sum()),
                    "summary": (
                        "Exploratory view fills 19 missing cells in place (median for numeric, mode for categorical). "
                        "In the ML training pipeline, imputers are fitted strictly on X_train after splitting."
                    ),
                },
                {
                    "id": "split",
                    "order": 3,
                    "title": "Train / Test Split",
                    "shape": [self.metrics["n_train"], self.metrics["n_test"]],
                    "missing_cells": 0,
                    "summary": (
                        f"Excludes {self.dropped_missing_target_rows} rows missing body_mass_g, then splits "
                        f"{self.metrics['n_supervised']} observations 80/20 (random_state=42) into "
                        f"{self.metrics['n_train']} training and {self.metrics['n_test']} held-out test penguins."
                    ),
                },
                {
                    "id": "encoding",
                    "order": 4,
                    "title": "Categorical One-Hot Encoding",
                    "shape": [self.metrics["n_train"], self.metrics["n_encoded_features"]],
                    "missing_cells": 0,
                    "summary": (
                        f"OneHotEncoder(drop='first') fitted on X_train transforms 3 categorical + 3 numeric columns "
                        f"into {self.metrics['n_encoded_features']} numeric model-ready features."
                    ),
                },
                {
                    "id": "training",
                    "order": 5,
                    "title": "Linear Regression Training",
                    "shape": [self.metrics["n_train"], self.metrics["n_encoded_features"]],
                    "missing_cells": 0,
                    "summary": (
                        f"Ordinary Least Squares LinearRegression fitted on the {self.metrics['n_train']}×"
                        f"{self.metrics['n_encoded_features']} training matrix; evaluated on {self.metrics['n_test']} test samples."
                    ),
                },
            ],
            "exploratory_imputation": self.exploratory_imputation,
            "train_imputation_stats": self.train_imputation_stats,
            "ohe_categories": self.ohe_categories,
            "feature_names_out": self.feature_names_out,
            "encoded_preview": encoded_preview,
            "missing_rows_detail": missing_rows,
            "leakage_audit": {
                "issue_identified": (
                    "The original notebook and Streamlit app imputed all columns (including body_mass_g) "
                    "and ran pd.get_dummies() on the entire 344-row dataset before train_test_split."
                ),
                "consequences": [
                    "Global medians/modes used test-set observations during training imputation (statistical leakage).",
                    "2 rows missing body_mass_g were imputed with the global median (4050 g), placing a synthetic target value into the test evaluation set.",
                    "Full-dataset sex mode was MALE (168 vs 165), whereas the training split mode is FEMALE.",
                ],
                "fix_applied": (
                    "Supervised training excludes the 2 rows without observed body_mass_g, splits 80/20 first, "
                    "and wraps SimpleImputer + OneHotEncoder inside a scikit-learn ColumnTransformer fitted strictly on X_train."
                ),
                "active_pipeline_metrics": self.metrics,
                "legacy_baseline_metrics": self.legacy_baseline,
            },
        }

    def get_prediction_schema(self) -> dict[str, Any]:
        bounds = {}
        for col in NUMERIC_FEATURES:
            s = self.raw_df[col].dropna()
            obs_min = float(s.min())
            obs_max = float(s.max())
            # Give sensible laboratory bounds slightly wider than observed min/max
            pad = round((obs_max - obs_min) * 0.15, 1)
            is_int_step = col == "flipper_length_mm"
            min_bound = float(int(np.floor(max(1.0, obs_min - pad)))) if is_int_step else round(max(1.0, obs_min - pad), 1)
            max_bound = float(int(np.ceil(obs_max + pad))) if is_int_step else round(obs_max + pad, 1)
            bounds[col] = {
                "observed_min": round(obs_min, 1),
                "observed_max": round(obs_max, 1),
                "min": min_bound,
                "max": max_bound,
                "median": round(float(s.median()), 0 if is_int_step else 1),
                "step": 1.0 if is_int_step else 0.1,
            }

        species_profiles = {}
        species_distributions = {}
        for sp in _ordered_categories(self.raw_df["species"].dropna().unique().tolist(), SPECIES_ORDER):
            sp_df = self.raw_df[self.raw_df["species"] == sp]
            mass = sp_df[TARGET].dropna()
            island_mode = sp_df["island"].mode(dropna=True)
            sex_mode = sp_df["sex"].mode(dropna=True)
            species_profiles[sp] = {
                "species": sp,
                "island": str(island_mode.iloc[0]) if not island_mode.empty else "Biscoe",
                "sex": str(sex_mode.iloc[0]) if not sex_mode.empty else "MALE",
                "bill_length_mm": round(float(sp_df["bill_length_mm"].median()), 1),
                "bill_depth_mm": round(float(sp_df["bill_depth_mm"].median()), 1),
                "flipper_length_mm": round(float(sp_df["flipper_length_mm"].median()), 0),
            }
            species_distributions[sp] = {
                "count": int(len(mass)),
                "min": round(float(mass.min()), 1),
                "q25": round(float(mass.quantile(0.25)), 1),
                "median": round(float(mass.median()), 1),
                "q75": round(float(mass.quantile(0.75)), 1),
                "max": round(float(mass.max()), 1),
                "mean": round(float(mass.mean()), 1),
                "values": sorted(round(float(v), 1) for v in mass.values),
            }

        return {
            "categorical_options": {
                "species": _ordered_categories(self.raw_df["species"].dropna().unique().tolist(), SPECIES_ORDER),
                "island": sorted(self.raw_df["island"].dropna().unique().tolist()),
                "sex": sorted(self.raw_df["sex"].dropna().unique().tolist()),
            },
            "numeric_bounds": bounds,
            "species_profiles": species_profiles,
            "species_distributions": species_distributions,
            "model_metrics": {
                "mae": self.metrics["mae"],
                "rmse": self.metrics["rmse"],
                "r2": self.metrics["r2"],
                "n_train": self.metrics["n_train"],
                "n_test": self.metrics["n_test"],
            },
        }

    def predict(
        self,
        species: str,
        island: str,
        sex: str,
        bill_length_mm: float,
        bill_depth_mm: float,
        flipper_length_mm: float,
    ) -> dict[str, Any]:
        schema = self.get_prediction_schema()
        opts = schema["categorical_options"]

        if species not in opts["species"]:
            raise ValueError(f"Unknown species '{species}'. Expected one of: {', '.join(opts['species'])}.")
        if island not in opts["island"]:
            raise ValueError(f"Unknown island '{island}'. Expected one of: {', '.join(opts['island'])}.")
        if sex not in opts["sex"]:
            raise ValueError(f"Unknown sex '{sex}'. Expected one of: {', '.join(opts['sex'])}.")

        sample_df = pd.DataFrame([{
            "bill_length_mm": float(bill_length_mm),
            "bill_depth_mm": float(bill_depth_mm),
            "flipper_length_mm": float(flipper_length_mm),
            "species": species,
            "island": island,
            "sex": sex,
        }])

        encoded_arr = self.pipeline.named_steps["preprocessor"].transform(sample_df)
        predicted_g = float(self.pipeline.predict(sample_df)[0])

        sp_dist = schema["species_distributions"][species]
        sp_vals = sp_dist["values"]
        percentile = round(float(np.mean(np.array(sp_vals) <= predicted_g) * 100), 1) if sp_vals else None

        # Also check whether inputs fall outside observed range for this species
        sp_raw = self.raw_df[self.raw_df["species"] == species]
        out_of_range_notes = []
        for col, val in [
            ("bill_length_mm", bill_length_mm),
            ("bill_depth_mm", bill_depth_mm),
            ("flipper_length_mm", flipper_length_mm),
        ]:
            c_min = float(sp_raw[col].min())
            c_max = float(sp_raw[col].max())
            if val < c_min or val > c_max:
                out_of_range_notes.append(
                    f"{col}={val} lies outside observed {species} range [{c_min:.1f}, {c_max:.1f}]; prediction extrapolates linearly."
                )

        if island not in sp_raw["island"].unique():
            obs_islands = ", ".join(sorted(sp_raw["island"].dropna().unique().tolist()))
            out_of_range_notes.append(
                f"In the Palmer Penguins dataset, {species} penguins were only observed on {obs_islands} (not {island})."
            )

        return {
            "predicted_mass_g": round(predicted_g, 1),
            "predicted_mass_kg": round(predicted_g / 1000.0, 3),
            "inputs": {
                "species": species,
                "island": island,
                "sex": sex,
                "bill_length_mm": round(float(bill_length_mm), 2),
                "bill_depth_mm": round(float(bill_depth_mm), 2),
                "flipper_length_mm": round(float(flipper_length_mm), 1),
            },
            "encoded_vector": {
                name: round(float(val), 4)
                for name, val in zip(self.feature_names_out, encoded_arr[0])
            },
            "species_distribution": {
                "species": species,
                "count": sp_dist["count"],
                "min": sp_dist["min"],
                "q25": sp_dist["q25"],
                "median": sp_dist["median"],
                "q75": sp_dist["q75"],
                "max": sp_dist["max"],
                "mean": sp_dist["mean"],
                "percentile_within_species": percentile,
            },
            "extrapolation_notes": out_of_range_notes,
            "model_context": {
                "model_type": "LinearRegression (leakage-free Pipeline)",
                "test_mae_g": self.metrics["mae"],
                "test_rmse_g": self.metrics["rmse"],
                "note": (
                    "Point estimate from Ordinary Least Squares Linear Regression. "
                    "Prediction intervals are not computed by this model; test MAE is "
                    f"{self.metrics['mae']} g."
                ),
            },
        }

    def get_performance(self) -> dict[str, Any]:
        residuals = self.y_test.values - self.y_pred_test
        test_records = []
        for idx, actual, pred, resid, (_, row) in zip(
            self.test_df.index,
            self.y_test.values,
            self.y_pred_test,
            residuals,
            self.test_df.iterrows(),
        ):
            test_records.append({
                "row_index": int(idx),
                "actual_g": round(float(actual), 1),
                "predicted_g": round(float(pred), 1),
                "residual_g": round(float(resid), 1),
                "abs_error_g": round(float(abs(resid)), 1),
                "species": str(row["species"]),
                "island": str(row["island"]),
                "sex": None if pd.isna(row["sex"]) else str(row["sex"]),
                "bill_length_mm": _safe_round(row["bill_length_mm"], 1),
                "bill_depth_mm": _safe_round(row["bill_depth_mm"], 1),
                "flipper_length_mm": _safe_round(row["flipper_length_mm"], 1),
            })

        # Residual histogram (12 bins symmetric/covering min..max)
        r_min = float(np.min(residuals))
        r_max = float(np.max(residuals))
        edges = np.linspace(r_min, r_max, 13)
        residual_bins = []
        for i in range(12):
            lo, hi = float(edges[i]), float(edges[i + 1])
            if i == 11:
                cnt = int(np.sum((residuals >= lo) & (residuals <= hi)))
            else:
                cnt = int(np.sum((residuals >= lo) & (residuals < hi)))
            residual_bins.append({"x0": round(lo, 1), "x1": round(hi, 1), "count": cnt})

        # Correlation matrix computed on training set encoded features + target (no test leakage)
        corr_df = self.X_train_encoded.copy()
        corr_df[TARGET] = self.y_train.values
        corr_mat = corr_df.corr(numeric_only=True)
        corr_cols = list(corr_mat.columns)
        corr_values = [
            [round(float(corr_mat.iloc[i, j]), 3) for j in range(len(corr_cols))]
            for i in range(len(corr_cols))
        ]

        # Numeric-only correlation on observed raw data for quick physical interpretation
        phys_corr = self.raw_df[ALL_NUMERIC].corr(numeric_only=True)
        phys_cols = list(phys_corr.columns)
        phys_values = [
            [round(float(phys_corr.iloc[i, j]), 3) for j in range(len(phys_cols))]
            for i in range(len(phys_cols))
        ]

        regressor = self.pipeline.named_steps["regressor"]
        coefficients = [
            {
                "feature": name,
                "coefficient": round(float(coef), 3),
                "abs_coefficient": round(abs(float(coef)), 3),
                "unit_note": (
                    "g per mm"
                    if name in NUMERIC_FEATURES
                    else f"g shift vs reference category"
                ),
            }
            for name, coef in zip(self.feature_names_out, regressor.coef_)
        ]

        # Per-species test error breakdown
        species_error = []
        test_df_res = pd.DataFrame(test_records)
        for sp in _ordered_categories(test_df_res["species"].unique().tolist(), SPECIES_ORDER):
            sub = test_df_res[test_df_res["species"] == sp]
            species_error.append({
                "species": sp,
                "count": int(len(sub)),
                "mae": round(float(sub["abs_error_g"].mean()), 2),
                "rmse": round(float(np.sqrt(np.mean(sub["residual_g"] ** 2))), 2),
                "mean_bias": round(float(sub["residual_g"].mean()), 2),
            })

        return {
            "metrics": self.metrics,
            "legacy_baseline": self.legacy_baseline,
            "intercept": round(float(regressor.intercept_), 3),
            "coefficients": coefficients,
            "test_predictions": test_records,
            "residual_histogram": residual_bins,
            "residual_summary": {
                "mean": round(float(np.mean(residuals)), 2),
                "std": round(float(np.std(residuals, ddof=1)), 2),
                "min": round(float(np.min(residuals)), 1),
                "max": round(float(np.max(residuals)), 1),
            },
            "species_error": species_error,
            "correlation_encoded_train": {
                "columns": corr_cols,
                "matrix": corr_values,
                "note": "Computed on the 273-row encoded training set (X_train + y_train) to avoid test-set leakage.",
            },
            "correlation_physical": {
                "columns": phys_cols,
                "matrix": phys_values,
                "note": "Pairwise Pearson correlation across observed physical measurements in the raw dataset.",
            },
        }

    def export_cleaned_csv(self) -> str:
        return self.cleaned_df.to_csv(index=False)

    def export_predictions_csv(self) -> str:
        df = pd.DataFrame({
            "row_index": self.test_df.index,
            "species": self.test_df["species"].values,
            "island": self.test_df["island"].values,
            "sex": self.test_df["sex"].values,
            "actual_body_mass_g": np.round(self.y_test.values, 2),
            "predicted_body_mass_g": np.round(self.y_pred_test, 2),
            "residual_g": np.round(self.y_test.values - self.y_pred_test, 2),
        })
        return df.to_csv(index=False)
