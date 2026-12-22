
import h5py
import numpy as np
from pathlib import Path

# Original extracted weights
weights_path = Path("models/torch_conversion/model.weights.h5")

# Output file
output_path = Path("models/torch_conversion/cnn_weights.npz")

print("Reading original CNN weights...")

weights = {}

with h5py.File(weights_path, "r") as f:

    layers = {
        "conv1": "layers/conv2d/vars",
        "conv2": "layers/conv2d_1/vars",
        "conv3": "layers/conv2d_2/vars",
        "dense1": "layers/dense/vars",
        "dense2": "layers/dense_1/vars"
    }

    for name, path in layers.items():
        weights[name + "_kernel"] = f[path + "/0"][:]
        weights[name + "_bias"] = f[path + "/1"][:]

np.savez(output_path, **weights)

print("\nSUCCESS! All CNN weights exported.")

for name, array in weights.items():
    print(name, array.shape)

print("\nSaved at:", output_path)
