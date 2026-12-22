
import numpy as np
import torch
import torch.nn as nn
from pathlib import Path

# Project paths
BASE = Path("models/torch_conversion")
WEIGHTS_FILE = BASE / "cnn_weights.npz"
OUTPUT_FILE = BASE / "tomato_disease_cnn.pth"

# Same architecture as original Keras CNN
class TomatoCNN(nn.Module):

    def __init__(self):
        super().__init__()

        self.conv1 = nn.Conv2d(3, 32, kernel_size=3)
        self.pool1 = nn.MaxPool2d(2)

        self.conv2 = nn.Conv2d(32, 64, kernel_size=3)
        self.pool2 = nn.MaxPool2d(2)

        self.conv3 = nn.Conv2d(64, 128, kernel_size=3)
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

        # Match Keras NHWC flatten order
        x = x.permute(0, 2, 3, 1).contiguous()
        x = self.flatten(x)

        x = self.relu(self.fc1(x))
        x = self.fc2(x)

        return torch.softmax(x, dim=1)


print("Creating PyTorch CNN...")

model = TomatoCNN()
model.eval()

print("Loading original Keras weights...")

weights = np.load(WEIGHTS_FILE, allow_pickle=False)

# Transfer convolution weights
with torch.no_grad():

    for layer, name in [
        (model.conv1, "conv1"),
        (model.conv2, "conv2"),
        (model.conv3, "conv3")
    ]:

        kernel = weights[name + "_kernel"]
        bias = weights[name + "_bias"]

        # Keras: H,W,In,Out
        # PyTorch: Out,In,H,W
        kernel = np.transpose(kernel, (3, 2, 0, 1)).copy()

        layer.weight.copy_(torch.from_numpy(kernel))
        layer.bias.copy_(torch.from_numpy(bias.copy()))

    # Dense weights: Keras In,Out -> PyTorch Out,In
    model.fc1.weight.copy_(
        torch.from_numpy(weights["dense1_kernel"].T.copy())
    )
    model.fc1.bias.copy_(
        torch.from_numpy(weights["dense1_bias"].copy())
    )

    model.fc2.weight.copy_(
        torch.from_numpy(weights["dense2_kernel"].T.copy())
    )
    model.fc2.bias.copy_(
        torch.from_numpy(weights["dense2_bias"].copy())
    )

# Save converted model
torch.save(model.state_dict(), OUTPUT_FILE)

print("\nSUCCESS! PyTorch model converted.")
print("Saved:", OUTPUT_FILE)

# Basic shape and output test
dummy_image = torch.zeros(1, 3, 224, 224)

with torch.no_grad():
    prediction = model(dummy_image)

print("Input shape:", dummy_image.shape)
print("Output shape:", prediction.shape)
print("Probability sum:", prediction.sum().item())
print("Conversion test completed!")
