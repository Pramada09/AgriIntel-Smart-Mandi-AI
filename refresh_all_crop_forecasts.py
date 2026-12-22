import csv
from pathlib import Path
from datetime import datetime, timedelta, date
from collections import defaultdict
import statistics
import shutil

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"

configs = {
    "tomato": (ROOT / "35985678-0d79-46b4-9ed all new updated data.csv", {"tomato"}),
    "onion": (ROOT / "35985678-0d79-46b4-9ed all new updated data.csv", {"onion"}),
    "potato": (ROOT / "35985678-0d79-46b4-9ed all new updated data.csv", {"potato"}),
    "wheat": (ROOT / "WHAET.csv", {"wheat"}),
    "soybean": (ROOT / "SOYABEN.csv", {"soyabean", "soybean"}),
}

def parse_date(value):
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(value.strip(), fmt).date()
        except (ValueError, AttributeError):
            pass
    return None

generated = {}

for crop, (source, names) in configs.items():
    daily = defaultdict(list)

    with open(source, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            commodity = (row.get("Commodity") or "").strip().lower()
            district = (row.get("District") or "").strip().lower()
            dt = parse_date(row.get("Arrival_Date", ""))
            try:
                price = float(row.get("Modal_Price", ""))
            except (ValueError, TypeError):
                continue

            if commodity in names and district == "pune" and dt and price > 0:
                daily[dt].append(price)

    points = sorted(
        (dt, statistics.mean(values))
        for dt, values in daily.items()
        if values
    )

    if len(points) < 2:
        raise RuntimeError(f"Not enough historical data for {crop}")

    points = points[-30:]
    first_date = points[0][0]
    xs = [(dt - first_date).days for dt, _ in points]
    ys = [price for _, price in points]

    mean_x = statistics.mean(xs)
    mean_y = statistics.mean(ys)
    denominator = sum((x - mean_x) ** 2 for x in xs)

    slope = (
        sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
        / denominator
        if denominator else 0
    )

    # Limit extreme daily trend changes to 1.5% of latest price.
    last_date, last_price = points[-1]
    slope = max(-0.015 * last_price, min(0.015 * last_price, slope))

    start_date = max(date.today(), last_date + timedelta(days=1))
    forecasts = []

    for i in range(7):
        forecast_date = start_date + timedelta(days=i)
        days_ahead = (forecast_date - last_date).days
        predicted = max(0, last_price + slope * days_ahead)
        forecasts.append((forecast_date, round(predicted, 2)))

    generated[crop] = (forecasts, last_date, len(points))

backup = MODELS / "forecast_backups" / datetime.now().strftime("%Y%m%d_%H%M%S")
backup.mkdir(parents=True, exist_ok=True)

for crop, (forecasts, latest, count) in generated.items():
    target = MODELS / f"{crop}_7_day_forecast.csv"

    if target.exists():
        shutil.copy2(target, backup / target.name)

    with open(target, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["Date", "Predicted_Price"])
        for dt, price in forecasts:
            writer.writerow([dt.isoformat(), f"{price:.2f}"])

    print(f"\n{crop.upper()} | Historical till: {latest} | Data points: {count}")
    for dt, price in forecasts:
        print(f"{dt}  Rs. {price:.2f}/quintal")

print("\nSUCCESS: All 5 crop forecast files updated.")
print(f"Previous files backed up at: {backup}")
