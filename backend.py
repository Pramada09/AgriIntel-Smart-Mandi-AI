
import json
import csv
import os
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path
from io import BytesIO

import numpy as np
import pandas as pd
import joblib

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from PIL import Image


ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"

# Model paths
CROP_MODEL_PATH = MODELS / "crop_recommendation_model.pkl"
PRICE_MODEL_PATH = MODELS / "tomato_price_forecast_model_clean.pkl"
FORECAST_PATH = MODELS / "tomato_7_day_forecast.csv"

DISEASE_MODEL_PATH = MODELS / "tomato_disease_cnn.keras"
CLASS_PATH = ROOT / "class_names.json"



def load_project_env():
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_project_env()

crop_model = None
price_model = None
disease_model = None
class_names = []

# Load crop model
try:
    crop_model = joblib.load(CROP_MODEL_PATH)
    print("Crop recommendation model loaded.")
except Exception as e:
    print("Crop model unavailable:", e)

# Load price model
try:
    price_model = joblib.load(PRICE_MODEL_PATH)
    print("Tomato price model loaded.")
except Exception as e:
    print("Price model unavailable:", e)

# Load disease class names
try:
    with open(CLASS_PATH, "r", encoding="utf-8") as f:
        class_names = json.load(f)

    if isinstance(class_names, dict):
        class_names = list(class_names.values())

except Exception as e:
    print("Class names unavailable:", e)

# Load TensorFlow model separately
try:
    import tensorflow as tf
    disease_model = tf.keras.models.load_model(DISEASE_MODEL_PATH)
    print("Disease model loaded.")
except Exception as e:
    print("Disease model unavailable:", e)


app = FastAPI(title="Smart Mandi AI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class CropInput(BaseModel):
    N: float
    P: float
    K: float
    temperature: float
    humidity: float
    ph: float
    rainfall: float


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "crop_model_loaded": crop_model is not None,
        "price_model_loaded": price_model is not None,
        "forecast_file_exists": FORECAST_PATH.exists(),
        "disease_model_loaded": disease_model is not None,
        "classes": len(class_names)
    }


@app.post("/api/crop-recommend")
def crop_recommend(data: CropInput):

    if crop_model is None:
        raise HTTPException(
            status_code=503,
            detail="Crop recommendation model is unavailable."
        )

    try:
        columns = [
            "N", "P", "K",
            "temperature", "humidity", "ph", "rainfall"
        ]

        field_data = pd.DataFrame(
            [[
                data.N,
                data.P,
                data.K,
                data.temperature,
                data.humidity,
                data.ph,
                data.rainfall
            ]],
            columns=columns
        )

        prediction = crop_model.predict(field_data)[0]

        results = []

        if hasattr(crop_model, "predict_proba"):
            probabilities = crop_model.predict_proba(field_data)[0]
            model_classes = crop_model.classes_

            for name, probability in zip(model_classes, probabilities):
                results.append({
                    "crop": str(name),
                    "confidence": round(float(probability) * 100, 4)
                })

            results.sort(
                key=lambda x: x["confidence"],
                reverse=True
            )

            confidence = max(
                item["confidence"] for item in results
            )

        else:
            confidence = None
            results = [{
                "crop": str(prediction),
                "confidence": None
            }]

        return {
            "success": True,
            "recommended_crop": str(prediction),
            "confidence": confidence,
            "top_predictions": results[:5]
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/price-forecast")
def price_forecast(crop: str = "Tomato"):
    crop_key = crop.strip().lower()
    forecast_files = {
        "tomato": FORECAST_PATH,
        "onion": Path(__file__).resolve().parent / "models" / "onion_7_day_forecast.csv",
        "potato": Path(__file__).resolve().parent / "models" / "potato_7_day_forecast.csv",
        "wheat": Path(__file__).resolve().parent / "models" / "wheat_7_day_forecast.csv",
        "soybean": Path(__file__).resolve().parent / "models" / "soybean_7_day_forecast.csv"
    }
    forecast_path = forecast_files.get(crop_key)
    if forecast_path is None or not forecast_path.exists():
        raise HTTPException(status_code=404, detail=f"No trained historical forecast is available for {crop}.")
    try:
        forecasts = []
        with open(forecast_path, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                date_value = row.get("Date")
                price_value = row.get("Predicted_Price")
                if date_value and price_value:
                    forecasts.append({
                        "date": str(date_value),
                        "predicted_price": round(float(price_value), 2)
                    })
        if not forecasts:
            raise ValueError("No forecast records found.")
        return {"success": True, "crop": crop, "forecasts": forecasts}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/mandi-live")
def mandi_live(
    crop: str = "Tomato",
    state: str = "Maharashtra",
    district: str = "Pune",
    limit: int = 100
):
    api_key = os.getenv("DATA_GOV_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Mandi API key is not configured in .env."
        )

    allowed_crops = {"Tomato", "Onion", "Potato", "Wheat", "Soybean"}
    if crop not in allowed_crops:
        raise HTTPException(status_code=400, detail="Unsupported crop.")

    params = {
        "api-key": api_key,
        "format": "json",
        "limit": min(max(limit, 1), 100),
        "offset": 0,
        "filters[state.keyword]": state,
        "filters[district]": district,
        "filters[commodity]": crop
    }

    url = (
        "https://api.data.gov.in/resource/"
        "9ef84268-d588-465a-a308-a864a43d0070?"
        + urllib.parse.urlencode(params)
    )

    request = urllib.request.Request(
        url,
        headers={"User-Agent": "AgriIntel-SmartMandi/1.0"}
    )

    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))

        records = []
        for row in payload.get("records", []):
            records.append({
                "state": row.get("state", ""),
                "district": row.get("district", ""),
                "market": row.get("market", ""),
                "commodity": row.get("commodity", ""),
                "variety": row.get("variety", ""),
                "arrival_date": row.get("arrival_date", ""),
                "min_price": row.get("min_price", ""),
                "max_price": row.get("max_price", ""),
                "modal_price": row.get("modal_price", "")
            })

        return {
            "success": True,
            "source": "data.gov.in - Government of India",
            "crop": crop,
            "state": state,
            "district": district,
            "unit": "INR per quintal",
            "total_records": int(payload.get("total", len(records))),
            "count": len(records),
            "records": records
        }

    except urllib.error.HTTPError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Mandi data provider returned HTTP {e.code}."
        )
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Could not retrieve live mandi data. Please try again."
        )



@app.post("/api/predict")
async def predict_disease(file: UploadFile = File(...)):

    if disease_model is None:
        raise HTTPException(
            status_code=503,
            detail="Disease AI model is unavailable on this computer."
        )

    try:
        image_bytes = await file.read()
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
        image = image.resize((224, 224))

        image_array = np.array(image, dtype=np.float32) / 255.0
        image_array = np.expand_dims(image_array, axis=0)

        predictions = disease_model.predict(
            image_array, verbose=0
        )[0]

        top_indices = np.argsort(predictions)[::-1][:3]

        top_predictions = []

        for index in top_indices:
            name = (
                class_names[index]
                if index < len(class_names)
                else f"Class {index}"
            )

            top_predictions.append({
                "disease": str(name),
                "confidence": round(
                    float(predictions[index]) * 100, 2
                )
            })

        best = top_predictions[0]

        return {
            "success": True,
            "disease": best["disease"],
            "confidence": best["confidence"],
            "top_predictions": top_predictions,
            "recommendations": [
                "Verify the result with a local agriculture expert.",
                "Avoid applying pesticides without a confirmed diagnosis.",
                "Monitor the affected plant and nearby plants."
            ]
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/")
def home():
    return FileResponse(ROOT / "index.html")


@app.get("/styles.css")
def styles():
    return FileResponse(ROOT / "styles.css")


@app.get("/language.js")
def language_javascript():
    return FileResponse(ROOT / "language.js")

@app.get("/app.js")
def javascript():
    return FileResponse(ROOT / "app.js")
