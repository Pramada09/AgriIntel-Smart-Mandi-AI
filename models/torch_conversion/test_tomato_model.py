
import torch
import torch.nn as nn
import numpy as np
from PIL import Image
from pathlib import Path
import random

# Paths
DATASET = Path(r"C:\Users\pramadaa\Desktop\AgriIntel\data\disease\Tomato")
MODEL_PATH = Path("models/torch_conversion/tomato_disease_cnn.pth")

# Class order used during original model training
classes = [
  "Tomato___Bacterial_spot",
  "Tomato___Early_blight",
  "Tomato___Late_blight",
  "Tomato___Leaf_Mold",
  "Tomato___Septoria_leaf_spot",
  "Tomato___Spider_mites Two-spotted_spider_mite",
  "Tomato___Target_Spot",
  "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
  "Tomato___Tomato_mosaic_virus",
  "Tomato___healthy"
]

# Dataset folder name -> model class index
folder_mapping = {
    "Tomato_Bacterial_spot": 0,
    "Tomato_Early_blight": 1,
    "Tomato_Late_blight": 2,
    "Tomato_Leaf_Mold": 3,
    "Tomato_Septoria_leaf_spot": 4,
    "Tomato_Spider_mites_Two_spotted_spider_mite": 5,
    "Tomato__Target_Spot": 6,
    "Tomato__Tomato_YellowLeaf__Curl_Virus": 7,
    "Tomato__Tomato_mosaic_virus": 8,
    "Tomato_healthy": 9
}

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

print("Loading PyTorch model...")

model = TomatoCNN()
state = torch.load(MODEL_PATH, map_location="cpu", weights_only=True)
model.load_state_dict(state)
model.eval()

print("Model loaded successfully!")

random.seed(42)
total = 0
correct = 0

print("\n--- TOMATO DISEASE TEST ---")

for folder, expected_index in folder_mapping.items():

    folder_path = DATASET / folder

    if not folder_path.exists():
        print("Missing folder:", folder)
        continue

    images = [
        p for p in folder_path.iterdir()
        if p.suffix.lower() in [".jpg", ".jpeg", ".png"]
    ]

    if not images:
        print("No images:", folder)
        continue

    selected = random.sample(images, min(10, len(images)))
    class_correct = 0

    for image_path in selected:
        try:
            image = Image.open(image_path).convert("RGB")
            image = image.resize((224, 224), Image.Resampling.BILINEAR)

            array = np.asarray(image, dtype=np.float32)
            tensor = torch.from_numpy(array).permute(2, 0, 1).unsqueeze(0)

            with torch.no_grad():
                output = model(tensor)

            predicted = output.argmax(dim=1).item()

            total += 1
            if predicted == expected_index:
                correct += 1
                class_correct += 1

        except Exception as error:
            print("Image error:", image_path.name, error)

    print(
        f"{folder}: {class_correct}/{len(selected)} correct"
    )

print("\n--- FINAL RESULT ---")
print("Images tested:", total)
print("Correct predictions:", correct)

if total:
    print("Sample accuracy:", round(correct / total * 100, 2), "%")
else:
    print("No images could be tested.")
