
import pandas as pd
import numpy as np

from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.metrics import accuracy_score

# Load dataset
df = pd.read_csv("P:/Smart_Mandi_AI_Python314/Smart_Mandi_AI_Connected/Data/Crop_recommendation.csv")

features = [
    "N", "P", "K",
    "temperature", "humidity", "ph", "rainfall"
]

X = df[features]
y = df["label"]

# Random Forest model
model = RandomForestClassifier(
    n_estimators=100,
    criterion="gini",
    max_features="sqrt",
    random_state=42,
    n_jobs=-1
)

# 5-fold cross validation
cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42
)

# Get predictions and probabilities
probabilities = cross_val_predict(
    model,
    X,
    y,
    cv=cv,
    method="predict_proba"
)

classes = np.unique(y)
predictions = classes[np.argmax(probabilities, axis=1)]

accuracy = accuracy_score(y, predictions) * 100
confidence = np.max(probabilities, axis=1) * 100

print("\n--- CROP MODEL EVALUATION ---")
print("Dataset records:", len(df))
print("Crop classes:", y.nunique())
print("Cross-validation accuracy:", round(accuracy, 2), "%")
print("Average confidence:", round(confidence.mean(), 2), "%")
print("Predictions above 90% confidence:",
      round((confidence >= 90).mean() * 100, 2), "%")
print("Predictions above 95% confidence:",
      round((confidence >= 95).mean() * 100, 2), "%")


# Train model on complete dataset
model.fit(X, y)

# Check the same default website input
sample = pd.DataFrame([{
    "N": 40,
    "P": 80,
    "K": 80,
    "temperature": 27,
    "humidity": 40,
    "ph": 6.5,
    "rainfall": 100
}])

probs = model.predict_proba(sample)[0]
classes = model.classes_

print("\n--- DEFAULT WEBSITE INPUT ---")

for i in np.argsort(probs)[::-1][:5]:
    print(classes[i], round(probs[i] * 100, 2), "%")
    
    
probabilities = cross_val_predict(model, X, y, cv=cv, method="predict_proba")
# FIND HIGH-CONFIDENCE REAL INPUT COMBINATIONS

predicted_indices = np.argmax(probabilities, axis=1)
predicted_crops = np.array(model.classes_)[predicted_indices]
confidence_scores = np.max(probabilities, axis=1) * 100

results = df[features].copy()
results["Actual Crop"] = y.values
results["Predicted Crop"] = predicted_crops
results["Confidence"] = confidence_scores

# Keep high-confidence and correctly predicted samples
best_results = results[
    (results["Confidence"] >= 90) &
    (results["Actual Crop"] == results["Predicted Crop"])
].sort_values("Confidence", ascending=False)

print("\n--- TOP 5 HIGH-CONFIDENCE INPUT COMBINATIONS ---")
print(best_results.head(5).to_string(index=False))