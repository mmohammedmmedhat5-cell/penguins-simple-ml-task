# Penguin ML Studio

Interactive scientific machine learning workbench for exploring the Palmer Penguins dataset (344 observations across Adelie, Gentoo, and Chinstrap) and predicting penguin body mass (`body_mass_g`) using scikit-learn Linear Regression.

## Architecture

- **Backend (`main.py`, `ml_engine.py`)**: FastAPI + scikit-learn `Pipeline` (`ColumnTransformer` with `SimpleImputer` and `OneHotEncoder(drop='first')` + `LinearRegression`).
- **Frontend (`static/`)**: Semantic HTML, CSS design tokens (`static/css/tokens.css`, `static/css/styles.css`), vanilla ES modules (`static/js/api.js`, `static/js/app.js`), and a bespoke offline SVG scientific charting engine (`static/js/charts.js`).
- **Offline-first**: Zero runtime CDN requests for scripts, charts, icons, or fonts.

## Run Locally

```bash
cd ProgDS
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

Or directly:

```bash
python3 main.py
```

Then open `http://127.0.0.1:8000` in your browser.

## Scientific & Preprocessing Notes

- **Raw vs. Cleaned EDA**: `Dataset Explorer` preserves the original 344×7 CSV state (`19` missing cells across `bill_length_mm`, `bill_depth_mm`, `flipper_length_mm`, `body_mass_g`, and `sex`) separately from the exploratory median/mode cleaned state (`0` missing cells, all 344 rows retained).
- **Leakage-Free Model Pipeline**: The original notebook/Streamlit script (`app (1).py`) imputed all columns (including 2 missing `body_mass_g` targets) and ran `pd.get_dummies()` before `train_test_split`, yielding `R² = 0.841`, `MAE = 249.06 g`, `RMSE = 313.75 g`. The active FastAPI pipeline excludes the 2 rows missing `body_mass_g` from supervised training/evaluation (`342` observations split 80/20 with `random_state=42` → `273` train, `69` test) and fits imputers and `OneHotEncoder` strictly on `X_train` (`R² = 0.876`, `MAE = 232.24 g`, `RMSE = 286.68 g`). Both metrics are computed live and displayed transparently in the Preprocessing and Model Performance views.
