"""Train or evaluate a lightweight per-pixel symbol detector."""

import argparse
from pathlib import Path
import torch
from torch import nn
from torch.utils.data import DataLoader, Dataset
import cv2 as cv
from .generate import labels


def network():
    layers = []
    channels = 1
    for dilation in [1, 2, 4, 8, 4, 2]:
        layers.extend(
            [
                nn.Conv2d(channels, 16, 3, padding=dilation, dilation=dilation),
                nn.BatchNorm2d(16),
                nn.ReLU(),
            ]
        )
        channels = 16
    return nn.Sequential(*layers, nn.Conv2d(16, len(labels), 1))


def tensor(image):
    return (
        1
        - torch.tensor(
            cv.resize(image, (304, 192), interpolation=cv.INTER_AREA),
            dtype=torch.float32,
        )
        / 255
    ).unsqueeze(0)


class Drawings(Dataset):
    def __init__(self, path):
        self.files = sorted(path.glob("*.jpg"))

    def __len__(self):
        return len(self.files)

    def __getitem__(self, i):
        path = self.files[i]
        mask = cv.imread(str(path.with_suffix(".png")), 0)
        return (
            tensor(cv.imread(str(path), 0)),
            torch.from_numpy(
                cv.resize(mask, (304, 192), interpolation=cv.INTER_NEAREST)
            ).long(),
        )


@torch.no_grad()
def evaluate(net, batches, device):
    net.eval()
    matrix = torch.zeros(len(labels), len(labels))
    for x, y in batches:
        pred = net(x.to(device)).argmax(1).cpu()
        matrix += torch.bincount(
            (y * len(labels) + pred).flatten(), minlength=len(labels) ** 2
        ).view_as(matrix)
    union = matrix.sum(0) + matrix.sum(1) - matrix.diag()
    print("Held-out IoU", dict(zip(labels, (matrix.diag() / union).tolist())))


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--data", default="data")
    cli.add_argument("--epochs", type=int, default=10)
    cli.add_argument("--weights", default="symbols.pth")
    cli.add_argument("--eval", action="store_true")
    args = cli.parse_args()
    torch.manual_seed(2026)
    torch.set_num_threads(4)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    train, test = [Drawings(Path(args.data) / p) for p in ("train", "test")]
    assert not set(p.stem for p in train.files) & set(p.stem for p in test.files)
    net = network().to(device)
    if args.eval:
        net.load_state_dict(
            torch.load(args.weights, map_location=device, weights_only=True)
        )
    else:
        opt = torch.optim.AdamW(net.parameters(), lr=0.003)
        loss = nn.CrossEntropyLoss(
            weight=torch.tensor([0.02] + [1.0] * 6, device=device)
        )
        for epoch in range(args.epochs):
            net.train()
            for x, y in DataLoader(train, 4, shuffle=True):
                opt.zero_grad()
                value = loss(net(x.to(device)), y.to(device))
                value.backward()
                opt.step()
            print(epoch + 1, float(value.detach()))
        torch.save(net.state_dict(), args.weights)
    evaluate(net, DataLoader(test, 4), device)


if __name__ == "__main__":
    main()
