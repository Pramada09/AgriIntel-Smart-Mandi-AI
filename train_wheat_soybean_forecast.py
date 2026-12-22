import pandas as pd
import numpy as np
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE / "models"
OUT.mkdir(exist_ok=True)

configs = [
    ("SOYABEN.csv", "APMC Shirur", "soybean_7_day_forecast.csv", "Soybean"),
    ("WHAET.csv", "APMC Baramati", "wheat_7_day_forecast.csv", "Wheat")
]

for filename, market, output, crop in configs:
    print(f"\n========== {crop.upper()} ==========")

    df = pd.read_csv(BASE / filename)
    df["Date"] = pd.to_datetime(df["Arrival_Date"], dayfirst=True, errors="coerce")
    df["Market_clean"] = df["Market"].astype(str).str.strip()

    df = df[
        (df["Market_clean"].str.casefold() == market.casefold()) &
        df["Date"].notna()
    ].copy()

    df["Modal_Price"] = pd.to_numeric(df["Modal_Price"], errors="coerce")
    df = df.dropna(subset=["Modal_Price"])

    # One daily median price per selected market
    daily = (
        df.groupby("Date")["Modal_Price"]
        .median()
        .sort_index()
    )

    if len(daily) < 12:
        raise ValueError(f"{crop}: Not enough market observations: {len(daily)}")

    print("Market:", market)
    print("Observations:", len(daily))
    print("Date range:", daily.index.min().date(), "to", daily.index.max().date())
    print("Latest observed price:", round(float(daily.iloc[-1]), 2))

    def fit_trend(series):
        x = (series.index - series.index[0]).days.to_numpy(dtype=float)
        y = series.to_numpy(dtype=float)
        slope, intercept = np.polyfit(x, y, 1)

        # Prevent unrealistic extrapolation from sparse mandi observations
        limit = max(float(np.median(y)) * 0.005, 1)
        slope = float(np.clip(slope, -limit, limit))
        return slope, intercept, series.index[0]

    # Chronological holdout validation
    split = max(8, int(len(daily) * 0.8))
    train, test = daily.iloc[:split], daily.iloc[split:]

    slope, intercept, origin = fit_trend(train)
    test_x = (test.index - origin).days.to_numpy(dtype=float)
    predictions = np.maximum(0, intercept + slope * test_x)

    mae = float(np.mean(np.abs(test.to_numpy() - predictions)))
    rmse = float(np.sqrt(np.mean((test.to_numpy() - predictions) ** 2)))

    print("Validation MAE:", round(mae, 2))
    print("Validation RMSE:", round(rmse, 2))

    # Final model using recent observations
    recent = daily.tail(30)
    slope, intercept, origin = fit_trend(recent)

    last_date = daily.index.max()
    start_date = max(last_date + pd.Timedelta(days=1), pd.Timestamp.now().normalize() + pd.Timedelta(days=1))
    future_dates = pd.date_range(start_date, periods=7)

    future_x = (future_dates - origin).days.to_numpy(dtype=float)
    future_prices = np.maximum(0, intercept + slope * future_x)

    result = pd.DataFrame({
        "Date": future_dates.strftime("%Y-%m-%d"),
        "Predicted_Price": np.round(future_prices, 2)
    })

    result.to_csv(OUT / output, index=False)

    print("\n7-DAY FORECAST:")
    print(result.to_string(index=False))
    print("SAVED:", OUT / output)

print("\nSUCCESS: Wheat and Soybean forecast files created.")

