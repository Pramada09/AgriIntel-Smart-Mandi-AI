
import json
from pathlib import Path
from io import BytesIO

import torch
import torch.nn as nn
import numpy as np
from PIL import Image
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "models" / "torch_conversion" / "tomato_disease_cnn.pth"
CLASS_PATH = ROOT / "class_names.json"

class TomatoCNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1 = nn.Conv2d(3, 32, 3)
        self.pool1 = nn.MaxPool2d(2)
        self.conv2 = nn.Conv2d(32, 64, 3)
        self.pool2 = nn.MaxPool2d(2)
        self.conv3 = nn.Conv2d(64, 128, 3)
        self.pool3 = nn.MaxPool2d(2)
        self.flatten = nn.Flatten()
        self.fc1 = nn.Linear(86528, 128)
        self.fc2 = nn.Linear(128, 10)
        self.relu = nn.ReLU()

    def forward(self, x):
        x = x / 255.0
        x = self.pool1(self.relu(self.conv1(x)))
        x = self.pool2(self.relu(self.conv2(x)))
        x = self.pool3(self.relu(self.conv3(x)))
        x = x.permute(0, 2, 3, 1).contiguous()
        x = self.flatten(x)
        x = self.relu(self.fc1(x))
        return torch.softmax(self.fc2(x), dim=1)

with open(CLASS_PATH, encoding="utf-8") as f:
    class_names = json.load(f)

model = TomatoCNN()
model.load_state_dict(torch.load(
    MODEL_PATH, map_location="cpu", weights_only=True
))
model.eval()

app = FastAPI(title="AgriIntel Disease Prediction API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "disease_model_loaded": True,
        "classes": len(class_names)
    }

@app.post("/api/predict")
async def predict_disease(file: UploadFile = File(...)):
    try:
        image = Image.open(BytesIO(await file.read())).convert("RGB")
        image = image.resize((224, 224), Image.Resampling.BILINEAR)

        array = np.asarray(image, dtype=np.float32)
        tensor = torch.from_numpy(array).permute(2, 0, 1).unsqueeze(0)

        with torch.no_grad():
            predictions = model(tensor)[0]

        indices = torch.argsort(predictions, descending=True)[:3]

        top_predictions = [
            {
                "disease": class_names[i],
                "confidence": round(predictions[i].item() * 100, 2)
            }
            for i in indices.tolist()
        ]

        return {
            "success": True,
            "disease": top_predictions[0]["disease"],
            "confidence": top_predictions[0]["confidence"],
            "top_predictions": top_predictions,
            "recommendations": [
                "Verify the result with a local agriculture expert.",
                "Avoid applying pesticides without a confirmed diagnosis.",
                "Monitor the affected plant and nearby plants."
            ]
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
